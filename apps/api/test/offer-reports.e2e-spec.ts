import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { UserRole } from '../src/generated/prisma/enums.js';
import { type Mail, MailSender } from '../src/mail/mail-sender.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('오퍼 신고', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let domain: string;
  let sent: Mail[];

  beforeEach(async () => {
    domain = `${randomUUID()}.example.com`;
    sent = [];
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailSender)
      .useValue({
        isEnabled: true,
        send: (mail: Mail) => {
          if (mail.to.endsWith(domain)) sent.push(mail);
          return Promise.resolve();
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterEach(async () => {
    await prisma?.user.deleteMany({ where: { email: { endsWith: domain } } });
    await app?.close();
  });

  async function client(id: string, role: UserRole) {
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: id, role });
    return (method: 'get' | 'put', path: string, body?: object) =>
      request(app.getHttpServer())
        [method](path)
        .set('Cookie', `access_token=${token}`)
        .send(body);
  }

  async function newCandidate(isAdmin = false) {
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@${domain}`,
        role: 'CANDIDATE',
        isAdmin,
        candidate: {
          create: {
            displayName: '신고한지원자',
            jobRole: 'SERVICE',
            headline: '동아리 첫 전시를 열었어요',
            skills: [],
            contactEmail: `secret@${domain}`,
            isPublished: true,
          },
        },
      },
      include: { candidate: true },
    });
    return {
      call: await client(user.id, 'CANDIDATE'),
      cardId: user.candidate!.id,
    };
  }

  async function newCompany() {
    const email = `hr@${domain}`;
    const user = await prisma.user.create({
      data: {
        email,
        role: 'COMPANY',
        company: {
          create: {
            name: '바다 커피',
            intro: '커피를 볶아요.',
            verification: {
              create: {
                businessNumber: '0000000000',
                officialName: '바다커피',
                workEmail: email,
                isTaxChecked: true,
                status: 'APPROVED',
              },
            },
          },
        },
      },
      include: { company: true },
    });
    return {
      id: user.company!.id,
      call: await client(user.id, 'COMPANY'),
    };
  }

  /** 승인된 기업이 지원자에게 오퍼를 보낸 상태 */
  async function setup() {
    const [company, candidate, admin] = await Promise.all([
      newCompany(),
      newCandidate(),
      newCandidate(true),
    ]);
    const offerId = await offerFrom(company.id, candidate.cardId);
    return { company, candidate, admin: admin.call, offerId };
  }
  async function offerFrom(companyId: string, candidateId: string) {
    const { id } = await prisma.offer.create({
      data: {
        companyId,
        candidateId,
        position: '매장 담당',
        message: '입금하면 채용해 드려요.',
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    return id;
  }
  type Call = Awaited<ReturnType<typeof client>>;
  const report = (call: Call, offerId: string, body: object) =>
    call('put', `/offers/${offerId}/report`, body);
  async function find(admin: Call, offerId: string) {
    const { id, status } = await prisma.offerReport.findUniqueOrThrow({
      where: { offerId },
    });
    const { body } = await admin(
      'get',
      `/admin/offer-reports?status=${status}&pageSize=50`,
    ).expect(200);
    return body.items.find((item: { id: string }) => item.id === id);
  }
  const review = (
    admin: Call,
    item: { id: string; reportedAt: string },
    body: object,
  ) =>
    admin('put', `/admin/offer-reports/${item.id}/review`, {
      reportedAt: item.reportedAt,
      ...body,
    });
  const received = async (call: Call) =>
    (await call('get', '/offers/received').expect(200)).body.items[0];

  it('신고를 보고 기업 확인을 취소하면 수락할 수 없게 된다', async () => {
    const { company, candidate, admin, offerId } = await setup();
    expect((await received(candidate.call)).report).toBeNull();
    const { body } = await report(candidate.call, offerId, {
      reason: 'ASKS_MONEY_OR_ID',
      detail: ' 교육비를 먼저 내라고 해요. ',
    }).expect(200);
    expect(body).toEqual({ status: 'OPEN' });

    const item = await find(admin, offerId);
    expect(item).toMatchObject({
      reason: 'ASKS_MONEY_OR_ID',
      detail: '교육비를 먼저 내라고 해요.',
      offer: { position: '매장 담당', message: '입금하면 채용해 드려요.' },
      company: {
        name: '바다 커피',
        verificationStatus: 'APPROVED',
        reportCount: 1,
      },
    });
    await review(admin, item, {
      status: 'RESOLVED',
      action: 'REVOKE',
      reason: '돈을 요구하는 오퍼는 보낼 수 없어요.',
    }).expect(204);

    const offer = await received(candidate.call);
    expect(offer.report).toEqual({ status: 'RESOLVED' });
    expect(offer.company.isVerified).toBe(false);
    const respond = (accept: boolean) =>
      candidate.call('put', `/offers/${offerId}/response`, { accept });
    await respond(true).expect(409);
    const { body: mine } = await company.call('get', '/offers/sent');
    expect(mine.items[0]).toMatchObject({
      status: 'PENDING',
      contactEmail: null,
    });
    const me = await company.call('get', '/auth/me').expect(200);
    expect(me.body.company.verification).toEqual({
      status: 'REJECTED',
      rejectReason: '돈을 요구하는 오퍼는 보낼 수 없어요.',
    });
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain('돈을 요구하는 오퍼는');

    // 다시 신청해서 기다리는 동안에도 수락은 막히고, 거절은 할 수 있다.
    await prisma.companyVerification.update({
      where: { companyId: company.id },
      data: { status: 'PENDING' },
    });
    await respond(true).expect(409);
    await respond(false).expect(200);
  });

  it('기업은 신고된 사실을, 운영자는 누가 신고했는지를 볼 수 없다', async () => {
    const { company, candidate, admin, offerId } = await setup();
    await report(candidate.call, offerId, { reason: 'OFFENSIVE' }).expect(200);
    const mine = await company.call('get', '/offers/sent').expect(200);
    expect(mine.text).not.toMatch(/report|OFFENSIVE/);
    expect(JSON.stringify(await find(admin, offerId))).not.toMatch(
      new RegExp(`신고한지원자|secret@|${candidate.cardId}`),
    );
  });

  it('처리 중에는 한 번만, 끝난 뒤에는 다시 신고할 수 있다', async () => {
    const { company, candidate, admin, offerId } = await setup();
    const results = await Promise.all(
      [1, 2, 3].map(() =>
        report(candidate.call, offerId, { reason: 'FAKE_COMPANY' }),
      ),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 409, 409,
    ]);

    const first = await find(admin, offerId);
    await review(admin, first, {
      status: 'DISMISSED',
      action: 'REVOKE',
      reason: '이유',
    }).expect(400);
    await review(admin, first, { status: 'DISMISSED' }).expect(204);
    await review(admin, first, { status: 'RESOLVED' }).expect(409);
    expect((await received(candidate.call)).report.status).toBe('DISMISSED');
    expect((await find(admin, offerId)).company).toMatchObject({
      verificationStatus: 'APPROVED',
      reportCount: 0,
    });
    expect(sent).toEqual([]);

    await report(candidate.call, offerId, {
      reason: 'OTHER',
      detail: '면접 뒤에 말이 바뀌었어요.',
    }).expect(200);
    // 예전 신고를 보고 누른 처리는 새 신고에 적용되지 않는다.
    await review(admin, first, { status: 'DISMISSED' }).expect(409);
    const list = await admin(
      'get',
      '/admin/company-verifications?status=APPROVED&pageSize=50',
    ).expect(200);
    const { id } = await prisma.companyVerification.findUniqueOrThrow({
      where: { companyId: company.id },
    });
    const shown = list.body.items.find((i: { id: string }) => i.id === id);
    expect(shown.reportCount).toBe(1);
    expect(shown.companyId).toBeUndefined();
  });

  it('이미 확인이 취소된 기업이면 다시 알리지 않고 신고만 닫는다', async () => {
    const { company, candidate, admin, offerId } = await setup();
    const other = await newCandidate();
    const otherOffer = await offerFrom(company.id, other.cardId);
    await report(candidate.call, offerId, { reason: 'OFFENSIVE' }).expect(200);
    await report(other.call, otherOffer, { reason: 'OFFENSIVE' }).expect(200);
    const first = await find(admin, offerId);
    expect(first.company.reportCount).toBe(2);
    const body = { status: 'RESOLVED', action: 'REVOKE', reason: '첫 이유' };
    await review(admin, first, body).expect(204);
    const second = await find(admin, otherOffer);
    expect(second.company.verificationStatus).toBe('REJECTED');
    await review(admin, second, {
      ...body,
      reason: '다른 이유',
    }).expect(204);
    expect(sent).toHaveLength(1);
    const { rejectReason } = await prisma.companyVerification.findUniqueOrThrow(
      { where: { companyId: company.id } },
    );
    expect(rejectReason).toBe('첫 이유');
  });

  it('내가 받은 오퍼만 신고하고, 운영자만 처리할 수 있다', async () => {
    const { company, candidate, admin, offerId } = await setup();
    const other = await newCandidate();
    const body = { reason: 'FALSE_TERMS' };
    await report(other.call, offerId, body).expect(404);
    await report(company.call, offerId, body).expect(403);
    await request(app.getHttpServer())
      .put(`/offers/${offerId}/report`)
      .send(body)
      .expect(401);
    await report(candidate.call, offerId, body).expect(200);
    const item = await find(admin, offerId);
    for (const call of [company.call, candidate.call]) {
      await call('get', '/admin/offer-reports').expect(403);
      await review(call, item, { status: 'DISMISSED' }).expect(403);
    }
    await review(
      admin,
      { ...item, id: randomUUID() },
      {
        status: 'DISMISSED',
      },
    ).expect(404);
    await review(admin, item, { status: 'OPEN' }).expect(400);
    await review(admin, item, {
      status: 'RESOLVED',
      action: 'REVOKE',
      reason: ' ',
    }).expect(400);
  });

  it.each([
    {},
    { reason: 'BORING' },
    { reason: 'OTHER' },
    { reason: 'OTHER', detail: ' ' },
    { reason: 'OFFENSIVE', detail: 'a'.repeat(501) },
    { reason: 'OFFENSIVE', status: 'RESOLVED' },
  ])('틀린 신고는 받지 않는다: %o', async (body) => {
    const { candidate, offerId } = await setup();
    await report(candidate.call, offerId, body).expect(400);
    expect(await prisma.offerReport.count({ where: { offerId } })).toBe(0);
  });
});
