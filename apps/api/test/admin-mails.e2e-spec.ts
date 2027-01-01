import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { Prisma } from '../src/generated/prisma/client.js';
import { adminMail } from '../src/mail/admin-mail.template.js';
import { AdminMailsService } from '../src/mail/admin-mails.service.js';
import { type Mail, MailSender } from '../src/mail/mail-sender.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const MINUTE = 60_000;
// 함께 도는 다른 테스트의 신고가 새 일로 잡히지 않게 먼 미래에서 시험한다.
const START = Date.UTC(2100, 0, 1);
const at = (minutes: number) => new Date(START + minutes * MINUTE);

describe('운영자 알림 메일', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let mails: AdminMailsService;
  let domain: string;
  let sent: Mail[];
  let fails: boolean;

  beforeEach(async () => {
    domain = `${randomUUID()}.example.com`;
    sent = [];
    fails = false;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailSender)
      .useValue({
        isEnabled: false, // 저절로 보내지 않고 테스트에서 직접 부른다.
        send: async (mail: Mail) => {
          if (!mail.to.endsWith(domain)) return;
          // 두 곳에서 동시에 보내려는 상황이 겹치게 잠깐 기다린다.
          await new Promise((resolve) => setTimeout(resolve, 50));
          if (fails) throw new Error('메일 서버가 꺼졌다');
          sent.push(mail);
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    mails = app.get(AdminMailsService);
  });

  afterEach(async () => {
    await prisma?.user.deleteMany({ where: { email: { endsWith: domain } } });
    await app?.close();
  });

  async function newAdmin(data: Partial<Prisma.UserCreateInput> = {}) {
    const email = `admin-${randomUUID()}@${domain}`;
    await prisma.user.create({
      data: {
        email,
        role: 'CANDIDATE',
        isAdmin: true,
        adminMailedUntil: at(-120),
        verifiedEmails: { create: { email } },
        ...data,
      },
    });
    return email;
  }

  /** 기업이 확인을 신청하고, 오퍼와 카드가 신고된 상태 중 고른 것만 만든다. */
  async function arrive(
    kind: 'verification' | 'offerReport' | 'cardReport',
    time: Date,
  ) {
    const company = await prisma.user.create({
      data: {
        email: `${randomUUID()}@${domain}`,
        role: 'COMPANY',
        company: {
          create: {
            name: '비밀회사',
            ...(kind === 'verification' && {
              verification: {
                create: {
                  businessNumber: '0000000000',
                  officialName: '비밀회사',
                  workEmail: `hr@${domain}`,
                  isTaxChecked: true,
                  submittedAt: time,
                },
              },
            }),
          },
        },
      },
      include: { company: true },
    });
    if (kind === 'verification') return;
    const owner = await prisma.user.create({
      data: {
        email: `${randomUUID()}@${domain}`,
        role: 'CANDIDATE',
        candidate: {
          create: {
            displayName: '하늘',
            jobRole: 'SERVICE',
            headline: '첫 전시를 열었어요',
            skills: [],
            contactEmail: `me@${domain}`,
          },
        },
      },
      include: { candidate: true },
    });
    const ids = {
      companyId: company.company!.id,
      candidateId: owner.candidate!.id,
    };
    if (kind === 'cardReport') {
      await prisma.cardReport.create({
        data: { ...ids, reason: 'SPAM', detail: '비밀', reportedAt: time },
      });
    } else {
      await prisma.offer.create({
        data: {
          ...ids,
          position: '매장 담당',
          message: '비밀',
          expiresAt: time,
          report: {
            create: { reason: 'OFFENSIVE', detail: '비밀', reportedAt: time },
          },
        },
      });
    }
  }

  it.each([
    ['verification', '기업 확인', '/admin/companies'],
    ['offerReport', '오퍼 신고', '/admin/reports'],
    ['cardReport', '카드 신고', '/admin/reports'],
  ] as const)('새로 들어온 %s를 알린다', async (kind, label, path) => {
    const email = await newAdmin();
    await arrive(kind, at(0));
    await mails.sendDue(at(2));
    expect(sent.map(({ to }) => to)).toEqual([email]);
    expect(sent[0].subject).toContain('새로 확인할 일이 있어요');
    expect(sent[0].text).toMatch(new RegExp(`${label} \\d+건`));
    expect(sent[0].text).toContain(path);
    expect(sent[0].text + sent[0].html).not.toContain('비밀');
  });

  it('새로운 일이 없거나 이미 처리했으면 보내지 않는다', async () => {
    await newAdmin();
    await mails.sendDue(at(2));
    await arrive('cardReport', at(0));
    await prisma.cardReport.updateMany({
      where: { company: { user: { email: { endsWith: domain } } } },
      data: { status: 'DISMISSED' },
    });
    await mails.sendDue(at(2));
    expect(sent).toEqual([]);
  });

  it('몰려도 한 시간에 한 통만 보내고, 그사이 들어온 일은 다음에 알린다', async () => {
    await newAdmin();
    await arrive('cardReport', at(0));
    await arrive('cardReport', at(0));
    // 들어온 지 1분이 지나야 센다.
    await mails.sendDue(at(0.5));
    expect(sent).toHaveLength(0);
    await mails.sendDue(at(2));
    expect(sent).toHaveLength(1);

    await arrive('offerReport', at(1.5));
    await mails.sendDue(at(30));
    expect(sent).toHaveLength(1);
    await mails.sendDue(at(62));
    expect(sent).toHaveLength(2);
    // 처리하지 않고 두어도 새로운 일이 없으면 다시 보내지 않는다.
    await mails.sendDue(at(300));
    expect(sent).toHaveLength(2);
  });

  it('동시에 확인해도 한 통만 보낸다', async () => {
    await newAdmin();
    await arrive('verification', at(0));
    await Promise.all([1, 2, 3].map(() => mails.sendDue(at(2))));
    expect(sent).toHaveLength(1);
  });

  it('보내지 못하면 다음 차례에 다시 보낸다', async () => {
    await newAdmin();
    await arrive('verification', at(0));
    fails = true;
    await mails.sendDue(at(2));
    fails = false;
    await mails.sendDue(at(3));
    expect(sent).toHaveLength(1);
  });

  it('인증한 이메일이 있는 운영자에게만 보낸다', async () => {
    const email = await newAdmin();
    await newAdmin({ verifiedEmails: undefined });
    await newAdmin({ isAdmin: false });
    await newAdmin({ suspendedAt: at(-1) });
    await arrive('verification', at(0));
    await mails.sendDue(at(2));
    expect(sent.map(({ to }) => to)).toEqual([email]);
  });

  it('기다리는 것만 적고 그 화면으로 바로 연결한다', () => {
    const origin = 'https://solvedby.example';
    const card = adminMail(
      { verifications: 0, offerReports: 0, cardReports: 2 },
      origin,
    );
    expect(card.text).toBe(
      `새로 확인할 일이 있어요 (2건 기다리는 중)\n\n카드 신고 2건\n\n신고 처리하기: ${origin}/admin/reports?kind=card`,
    );
    const all = adminMail(
      { verifications: 1, offerReports: 1, cardReports: 1 },
      origin,
    );
    expect(all.text).toContain('기업 확인 1건\n오퍼 신고 1건\n카드 신고 1건');
    expect(all.text).toContain(`기업 확인 처리하기: ${origin}/admin/companies`);
    expect(all.text).toMatch(/\/admin\/reports$/);
  });
});
