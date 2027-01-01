import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { OfferMailType, UserRole } from '../src/generated/prisma/enums.js';
import { type Mail, MailSender } from '../src/mail/mail-sender.js';
import { OfferMailsService } from '../src/mail/offer-mails.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

describe('오퍼 알림 메일', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let mails: OfferMailsService;
  let sent: Mail[];
  let fail: (mail: Mail) => Error | null;
  let domain: string;

  beforeEach(async () => {
    domain = `${randomUUID()}.example.com`;
    sent = [];
    fail = () => null;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailSender)
      .useValue({
        isEnabled: false, // 저절로 보내지 않고 테스트에서 직접 부른다.
        send: (mail: Mail) => {
          // 함께 도는 다른 테스트의 메일은 세지 않는다.
          if (!mail.to.endsWith(domain)) return Promise.resolve();
          const error = fail(mail);
          if (error) return Promise.reject(error);
          sent.push(mail);
          return Promise.resolve();
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    mails = app.get(OfferMailsService);
  });

  afterEach(async () => {
    await prisma?.user.deleteMany({
      where: {
        OR: [
          { email: { endsWith: domain } },
          { company: { name: { endsWith: domain } } },
        ],
      },
    });
    await app?.close();
  });

  const at = (ms: number) => new Date(Date.now() + ms);
  async function sendAll(now = at(1000)) {
    while ((await mails.sendDue(now)) > 0);
  }

  async function client(id: string, role: UserRole) {
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: id, role });
    return (method: 'post' | 'put', path: string, body: object) =>
      request(app.getHttpServer())
        [method](path)
        .set('Cookie', `access_token=${token}`)
        .send(body);
  }

  /** 기업이 지원자에게 오퍼를 보낸 상태를 만든다. */
  async function newOffer({
    companyName = '바다 커피',
    position = '매장 운영 담당',
  } = {}) {
    const company = await prisma.user.create({
      data: {
        email: `company@${domain}`,
        role: 'COMPANY',
        company: {
          create: {
            name: companyName,
            intro: '커피를 볶아요.',
            verification: {
              create: {
                businessNumber: '0000000000',
                officialName: companyName,
                workEmail: `company@${domain}`,
                isTaxChecked: true,
                status: 'APPROVED',
              },
            },
          },
        },
        verifiedEmails: { create: { email: `company@${domain}` } },
      },
    });
    const candidate = await prisma.user.create({
      data: {
        email: `login@${domain}`,
        role: 'CANDIDATE',
        verifiedEmails: { create: { email: `contact@${domain}` } },
        candidate: {
          create: {
            displayName: '하늘',
            jobRole: 'SERVICE',
            headline: '첫 전시를 열었어요',
            skills: [],
            contactEmail: `contact@${domain}`,
            isPublished: true,
          },
        },
      },
      include: { candidate: true },
    });
    const post = await client(company.id, 'COMPANY');
    const { body } = await post('post', '/offers', {
      candidateId: candidate.candidate!.id,
      position,
      message: '비밀스러운 제안 내용이에요.',
      employmentType: 'PART_TIME',
      workplace: '부산 영도구',
      salaryPeriod: 'HOUR',
      salaryMin: 12_000,
      firstTasks: '문의 메일에 답하고 자주 묻는 질문을 정리해요.',
      onboarding: '첫 달은 옆자리 선배가 하루에 한 번 함께 봐요.',
      nextSteps: '30분쯤 온라인으로 이야기하고 결정해요.',
    }).expect(201);
    const put = await client(candidate.id, 'CANDIDATE');
    const offerId = body.id as string;
    return {
      offerId,
      answer: (accept: boolean) =>
        put('put', `/offers/${offerId}/response`, { accept }),
      mail: (type: OfferMailType) =>
        prisma.offerMail.findUniqueOrThrow({
          where: { offerId_type: { offerId, type } },
        }),
    };
  }

  it('오퍼가 오면 카드에 적은 이메일로 한 번만 알린다', async () => {
    const { mail } = await newOffer();
    await sendAll();
    await sendAll();
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(`contact@${domain}`);
    expect(sent[0].subject).toBe('바다 커피에서 오퍼가 왔어요');
    expect(sent[0].text).toContain('매장 운영 담당');
    expect(sent[0].text).toContain('/offers');
    expect(sent[0].text + sent[0].html).not.toContain('비밀스러운');
    expect((await mail('RECEIVED')).status).toBe('SENT');
  });

  it('답이 없으면 기한 3일 전에 한 번 더 알린다', async () => {
    await newOffer();
    await sendAll(at(11 * DAY - MINUTE));
    expect(sent).toHaveLength(1);
    await sendAll(at(11 * DAY + MINUTE));
    expect(sent.map((m) => m.subject)[1]).toBe(
      '바다 커피의 오퍼, 답할 날이 3일 남았어요',
    );
  });

  it('이미 답했으면 다시 알리지 않는다', async () => {
    const { answer, mail } = await newOffer();
    await sendAll();
    await answer(false).expect(200);
    await sendAll(at(12 * DAY));
    expect(sent.map((m) => m.to)).toEqual([
      `contact@${domain}`,
      `company@${domain}`,
    ]);
    expect((await mail('REMINDER')).status).toBe('SKIPPED');
  });

  it('기한이 지난 오퍼는 알리지 않는다', async () => {
    const { mail } = await newOffer();
    await sendAll(at(15 * DAY));
    expect(sent).toHaveLength(0);
    expect((await mail('RECEIVED')).status).toBe('SKIPPED');
  });

  it('기업 확인이 취소되면 답해 달라고 알리지 않는다', async () => {
    const { mail } = await newOffer();
    await sendAll();
    await prisma.companyVerification.updateMany({
      where: { workEmail: `company@${domain}` },
      data: { status: 'REJECTED' },
    });
    await sendAll(at(12 * DAY));
    expect(sent).toHaveLength(1);
    expect((await mail('REMINDER')).status).toBe('SKIPPED');
  });

  it.each(['오퍼를 내리면', '지원자를 정지하면'])(
    '%s 답해 달라고 알리지 않는다',
    async (action) => {
      const { mail } = await newOffer();
      await sendAll();
      if (action === '오퍼를 내리면') {
        await prisma.offer.updateMany({
          where: { company: { user: { email: `company@${domain}` } } },
          data: { removedAt: new Date() },
        });
      } else {
        await prisma.user.update({
          where: { email: `login@${domain}` },
          data: { suspendedAt: new Date() },
        });
      }
      await sendAll(at(12 * DAY));
      expect(sent).toHaveLength(1);
      expect((await mail('REMINDER')).status).toBe('SKIPPED');
    },
  );

  it.each([
    [true, '하늘님이 오퍼를 수락했어요'],
    [false, '하늘님이 오퍼를 거절했어요'],
  ])('답하면 기업에 알린다: 수락 %s', async (accept, subject) => {
    const { answer } = await newOffer();
    await sendAll();
    await answer(accept).expect(200);
    await answer(accept).expect(409);
    await sendAll();
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ to: `company@${domain}`, subject });
    // 연락처는 로그인해야 볼 수 있다.
    expect(sent[1].text + sent[1].html).not.toContain('contact@');
  });

  it('인증되지 않은 주소로는 보내지 않는다', async () => {
    const { answer, mail } = await newOffer();
    await prisma.verifiedEmail.deleteMany({
      where: { email: { endsWith: domain } },
    });
    await sendAll();
    expect((await mail('RECEIVED')).status).toBe('SKIPPED');
    await answer(true).expect(200);
    await sendAll();
    expect((await mail('ANSWERED')).status).toBe('SKIPPED');
    expect(sent).toHaveLength(0);
  });

  it('실패하면 기다렸다가 다시 보낸다', async () => {
    const { mail } = await newOffer();
    fail = () =>
      Object.assign(new Error(`거절: contact@${domain}`), {
        code: 'ECONNECTION',
        responseCode: 421,
      });
    await sendAll();
    expect(await mail('RECEIVED')).toMatchObject({
      status: 'PENDING',
      attempts: 1,
      lastError: 'ECONNECTION 421', // 주소는 남기지 않는다.
    });
    fail = () => null;
    await sendAll(at(30_000));
    expect(sent).toHaveLength(0);
    await sendAll(at(2 * MINUTE));
    expect(sent).toHaveLength(1);
    expect(await mail('RECEIVED')).toMatchObject({
      status: 'SENT',
      attempts: 2,
      lastError: null,
    });
  });

  it('다섯 번 실패하면 그만 보낸다', async () => {
    const { mail } = await newOffer();
    let tries = 0;
    fail = () => {
      tries++;
      return new Error('실패');
    };
    for (let i = 0; i < 7; i++) await sendAll(at(i * 180 * MINUTE + 1000));
    expect(tries).toBe(5);
    expect((await mail('RECEIVED')).status).toBe('FAILED');
  });

  it('동시에 처리해도 한 통만 보낸다', async () => {
    await newOffer();
    await Promise.all(Array.from({ length: 5 }, () => sendAll()));
    expect(sent).toHaveLength(1);
  });

  it('보내다가 서버가 꺼졌으면 나중에 다시 보낸다', async () => {
    const { offerId } = await newOffer();
    // 고른 직후에 꺼진 상태: 시도 횟수만 늘고 아직 PENDING이다.
    await prisma.offerMail.updateMany({
      where: { offerId, type: 'RECEIVED' },
      data: { attempts: 1, sendAt: at(10 * MINUTE) },
    });
    await sendAll();
    expect(sent).toHaveLength(0);
    await sendAll(at(11 * MINUTE));
    expect(sent).toHaveLength(1);
  });

  it('한 통에서 오류가 나도 나머지는 보낸다', async () => {
    const { answer, mail } = await newOffer();
    await answer(true).expect(200);
    await prisma.offerMail.updateMany({
      where: { id: (await mail('RECEIVED')).id },
      data: { sendAt: new Date(0) },
    });
    // 지원자에게 가는 메일을 읽을 때만 오류를 낸다.
    const brokenId = (await mail('RECEIVED')).id;
    const original = prisma.offerMail.findUnique.bind(
      prisma.offerMail,
    ) as unknown as (args: { where: { id: string } }) => unknown;
    const read = vi.spyOn(prisma.offerMail, 'findUnique');
    read.mockImplementation(((args: { where: { id: string } }) => {
      if (args.where.id === brokenId) throw new Error('오퍼가 지워짐');
      return original(args);
    }) as never);
    await sendAll();
    read.mockRestore();
    expect(sent.map((m) => m.to)).toEqual([`company@${domain}`]);
    // 오류가 난 메일은 나중에 다시 시도한다.
    expect(await mail('RECEIVED')).toMatchObject({
      status: 'PENDING',
      attempts: 1,
    });
  });

  it('사용자가 쓴 글이 HTML로 해석되지 않는다', async () => {
    await newOffer({
      companyName: '<img src=x>',
      position: '<a href="http://evil.test">눌러요</a>',
    });
    await sendAll();
    expect(sent[0].html).not.toContain('<img');
    expect(sent[0].html).not.toContain('evil.test">');
    expect(sent[0].html).toContain('&lt;img src=x&gt;');
  });
});
