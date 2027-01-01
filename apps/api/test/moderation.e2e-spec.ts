import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { UserRole } from '../src/generated/prisma/enums.js';
import { type Mail, MailSender } from '../src/mail/mail-sender.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const password = 'long-password-1';

describe('카드·오퍼 내리기와 계정 정지', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let domain: string;
  let sent: Mail[];
  let passwordHash: string;

  beforeAll(async () => {
    passwordHash = await argon2.hash(password);
  });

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

  const cookiesOf = (res: request.Response) =>
    ((res.headers['set-cookie'] ?? []) as unknown as string[]).map(
      (cookie) => cookie.split(';')[0],
    );
  const login = (email: string) =>
    request(app.getHttpServer()).post('/auth/login').send({ email, password });

  /** 인증한 이메일이 있는 회원을 만들고 실제로 로그인한다. */
  async function member(role: UserRole, isAdmin = false) {
    const email = `${randomUUID()}@${domain}`;
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role,
        isAdmin,
        verifiedEmails: { create: { email } },
        ...(role === 'CANDIDATE'
          ? {
              candidate: {
                create: {
                  displayName: '하늘',
                  jobRole: 'SERVICE',
                  headline: '동아리 첫 전시를 열었어요',
                  skills: [],
                  contactEmail: email,
                  isPublished: true,
                  cases: {
                    create: {
                      title: '전시',
                      problem: '상황',
                      decision: '한 일',
                      result: '결과',
                      myRole: '맡은 일',
                    },
                  },
                },
              },
            }
          : {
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
            }),
      },
      include: { candidate: true, company: true },
    });
    const cookies = cookiesOf(await login(email).expect(200));
    return {
      id: user.id,
      email,
      cardId: user.candidate?.id ?? '',
      companyId: user.company?.id ?? '',
      cookies,
      call: (
        method: 'get' | 'put' | 'post' | 'delete',
        path: string,
        body?: object,
      ) =>
        request(app.getHttpServer())
          [method](path)
          .set('Cookie', cookies)
          .send(body),
    };
  }
  type Member = Awaited<ReturnType<typeof member>>;

  const offer = async (company: Member, candidate: Member) =>
    (
      await prisma.offer.create({
        data: {
          companyId: company.companyId,
          candidateId: candidate.cardId,
          position: '매장 담당',
          message: '입금하면 채용해 드려요.',
          workplace: '계좌 1234',
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      })
    ).id;
  const moderated = async (admin: Member, kind: string, id: string) =>
    (
      await admin
        .call('get', `/admin/moderation?kind=${kind}&pageSize=50`)
        .expect(200)
    ).body.items.find((item: { id: string }) => item.id === id);
  const publicCard = (id: string) =>
    request(app.getHttpServer()).get(`/candidates/${id}`);
  const reason = '다른 사람의 글이에요.';

  it('내린 카드는 어디에도 보이지 않고, 풀어 줄 때까지 공개할 수 없다', async () => {
    const [admin, owner, company] = await Promise.all([
      member('CANDIDATE', true),
      member('CANDIDATE'),
      member('COMPANY'),
    ]);
    const path = `/admin/cards/${owner.cardId}/removal`;
    await company
      .call('put', `/me/company/saved-cards/${owner.cardId}`)
      .expect(204);
    expect((await publicCard(owner.cardId).expect(200)).text).not.toMatch(
      /removed|userId/,
    );

    await admin.call('put', path, { reason: ` ${reason} ` }).expect(204);
    await admin.call('put', path, { reason }).expect(409);
    await publicCard(owner.cardId).expect(404);
    const saved = await company.call('get', '/me/company/saved-cards');
    expect(saved.body.total).toBe(0);
    const mine = await owner.call('get', '/me/card').expect(200);
    expect(mine.body).toMatchObject({
      isPublished: false,
      removedReason: reason,
    });
    const publish = () =>
      owner.call('put', '/me/card/publication', { isPublished: true });
    await publish().expect(409);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: owner.email });
    expect(sent[0].text).toContain(reason);

    const item = await moderated(admin, 'CARD', owner.cardId);
    expect(item).toMatchObject({
      reason,
      card: { displayName: '하늘', cases: [{ title: '전시' }] },
    });
    expect(JSON.stringify(item)).not.toContain(owner.email);

    await admin.call('delete', path).expect(204);
    await admin.call('delete', path).expect(409);
    await publicCard(owner.cardId).expect(404);
    await publish().expect(200);
    await publicCard(owner.cardId).expect(200);
    expect(await moderated(admin, 'CARD', owner.cardId)).toBeUndefined();
  });

  it('내린 오퍼는 읽거나 수락할 수 없고, 열렸던 연락처도 가린다', async () => {
    const [admin, accepted, waiting, company] = await Promise.all([
      member('CANDIDATE', true),
      member('CANDIDATE'),
      member('CANDIDATE'),
      member('COMPANY'),
    ]);
    const first = await offer(company, accepted);
    const second = await offer(company, waiting);
    const respond = (who: Member, id: string, accept: boolean) =>
      who.call('put', `/offers/${id}/response`, { accept });
    await respond(accepted, first, true).expect(200);
    const sentOffers = async (group: string) =>
      (await company.call('get', `/offers/sent?group=${group}`).expect(200))
        .body;
    expect((await sentOffers('ACCEPTED')).items[0].contactEmail).toBe(
      accepted.email,
    );

    for (const id of [first, second]) {
      await admin
        .call('put', `/admin/offers/${id}/removal`, { reason })
        .expect(204);
    }
    const received = await waiting.call('get', '/offers/received').expect(200);
    expect(received.body.items[0]).toMatchObject({
      status: 'REMOVED',
      position: null,
      message: null,
    });
    expect(received.text).not.toMatch(/입금|계좌|매장|다른 사람의 글/);
    for (const accept of [true, false]) {
      const res = await respond(waiting, second, accept).expect(409);
      expect(res.body.message).toBe('운영자가 내린 오퍼입니다.');
    }
    await waiting
      .call('put', `/offers/${second}/report`, { reason: 'OFFENSIVE' })
      .expect(404);

    const closed = await sentOffers('CLOSED');
    expect(closed.counts).toEqual({ ACCEPTED: 0, WAITING: 0, CLOSED: 2 });
    for (const item of closed.items) {
      expect(item).toMatchObject({
        status: 'REMOVED',
        contactEmail: null,
        removedReason: reason,
      });
    }
    const states = await company.call(
      'get',
      `/me/company/card-states?ids=${accepted.cardId}`,
    );
    expect(states.body[0].offer).toMatchObject({
      status: 'REMOVED',
      contactEmail: null,
    });

    expect((await moderated(admin, 'OFFER', first)).offer.companyName).toBe(
      '바다 커피',
    );
    for (const id of [first, second]) {
      await admin.call('delete', `/admin/offers/${id}/removal`).expect(204);
    }
    expect((await sentOffers('ACCEPTED')).items[0].contactEmail).toBe(
      accepted.email,
    );
    await respond(waiting, second, true).expect(200);
  });

  it('정지하면 바로 로그아웃되고, 풀 때까지 로그인할 수 없다', async () => {
    const [admin, owner] = await Promise.all([
      member('CANDIDATE', true),
      member('CANDIDATE'),
    ]);
    await admin
      .call('put', `/admin/cards/${owner.cardId}/suspension`, { reason })
      .expect(204);

    // 아직 유효한 출입증으로도 아무것도 할 수 없다.
    await owner.call('get', '/auth/me').expect(401);
    await owner.call('get', '/me/card').expect(401);
    await owner.call('post', '/auth/refresh').expect(401);
    const res = await login(owner.email).expect(403);
    expect(res.body.message).toContain(reason);
    expect(cookiesOf(res)).toEqual([]);
    // 비밀번호를 모르는 사람에게는 정지된 계정인지 알려주지 않는다.
    const wrong = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: owner.email, password: 'wrong-password-1' })
      .expect(401);
    expect(wrong.text).not.toContain('정지');
    await publicCard(owner.cardId).expect(404);
    expect(sent.map(({ subject }) => subject)).toEqual([
      '계정 이용이 정지됐어요',
    ]);

    const account = await moderated(admin, 'ACCOUNT', owner.id);
    expect(account).toMatchObject({
      reason,
      account: { email: owner.email, role: 'CANDIDATE', name: '하늘' },
    });
    expect(JSON.stringify(account)).not.toMatch(/passwordHash/);

    const path = `/admin/accounts/${owner.id}/suspension`;
    await admin.call('delete', path).expect(204);
    await admin.call('delete', path).expect(409);
    await login(owner.email).expect(200);
    // 함께 내린 카드는 그대로 내려가 있다.
    expect(await moderated(admin, 'CARD', owner.cardId)).toBeDefined();
  });

  it('신고에서 기업을 정지하면 오퍼를 내리고 기업 확인도 취소한다', async () => {
    const [admin, candidate, other, company] = await Promise.all([
      member('CANDIDATE', true),
      member('CANDIDATE'),
      member('CANDIDATE'),
      member('COMPANY'),
    ]);
    const offerId = await offer(company, candidate);
    const otherOffer = await offer(company, other);
    await candidate
      .call('put', `/offers/${offerId}/report`, { reason: 'FAKE_COMPANY' })
      .expect(200);
    const report = await prisma.offerReport.findUniqueOrThrow({
      where: { offerId },
    });
    const review = (body: object) =>
      admin.call('put', `/admin/offer-reports/${report.id}/review`, {
        status: 'RESOLVED',
        reportedAt: report.reportedAt.toISOString(),
        ...body,
      });
    await review({ action: 'SUSPEND' }).expect(400);
    await review({ action: 'DELETE', reason }).expect(400);
    await review({ action: 'SUSPEND', reason }).expect(204);

    await company.call('get', '/auth/me').expect(401);
    const received = await candidate.call('get', '/offers/received');
    expect(received.body.items[0]).toMatchObject({
      status: 'REMOVED',
      report: { status: 'RESOLVED' },
    });
    await other
      .call('put', `/offers/${otherOffer}/response`, { accept: true })
      .expect(409);
    expect(sent.map(({ to, subject }) => [to, subject])).toEqual([
      [company.email, '계정 이용이 정지됐어요'],
    ]);
    const list = await admin.call(
      'get',
      '/admin/offer-reports?status=RESOLVED&pageSize=50',
    );
    expect(
      list.body.items.find((item: { id: string }) => item.id === report.id),
    ).toMatchObject({
      offer: { isRemoved: true },
      company: { isSuspended: true, verificationStatus: 'REJECTED' },
    });

    // 정지하는 순간 들어온 신청은 승인되지 않는다.
    const waiting = await prisma.companyVerification.update({
      where: { companyId: company.companyId },
      data: { status: 'PENDING' },
    });
    const approve = () =>
      admin.call('put', `/admin/company-verifications/${waiting.id}/review`, {
        approve: true,
        submittedAt: waiting.submittedAt.toISOString(),
      });
    await approve().expect(409);
    await admin
      .call('delete', `/admin/accounts/${company.id}/suspension`)
      .expect(204);
    await approve().expect(204);
  });

  it('신고에서 오퍼만 내리면 기업은 그대로 쓸 수 있다', async () => {
    const [admin, candidate, company] = await Promise.all([
      member('CANDIDATE', true),
      member('CANDIDATE'),
      member('COMPANY'),
    ]);
    const offerId = await offer(company, candidate);
    await candidate
      .call('put', `/offers/${offerId}/report`, { reason: 'OFFENSIVE' })
      .expect(200);
    const { id, reportedAt } = await prisma.offerReport.findUniqueOrThrow({
      where: { offerId },
    });
    await admin
      .call('put', `/admin/offer-reports/${id}/review`, {
        status: 'RESOLVED',
        action: 'REMOVE_OFFER',
        reason,
        reportedAt: reportedAt.toISOString(),
      })
      .expect(204);
    const me = await company.call('get', '/auth/me').expect(200);
    expect(me.body.company.verification.status).toBe('APPROVED');
    expect(sent.map(({ subject }) => subject)).toEqual([
      '보낸 오퍼를 내렸어요',
    ]);
  });

  it('정지와 공개가 동시에 와도 정지된 계정의 카드는 공개되지 않는다', async () => {
    const admin = await member('CANDIDATE', true);
    const owners = await Promise.all(
      Array.from({ length: 5 }, () => member('CANDIDATE')),
    );
    await Promise.all(
      owners.flatMap((owner) => [
        owner.call('put', '/me/card/publication', { isPublished: true }),
        admin.call('put', `/admin/accounts/${owner.id}/suspension`, { reason }),
        owner.call('put', '/me/card/publication', { isPublished: true }),
      ]),
    );
    const cards = await prisma.candidate.findMany({
      where: { userId: { in: owners.map(({ id }) => id) } },
      select: { isPublished: true, user: { select: { suspendedAt: true } } },
    });
    expect(cards).toHaveLength(5);
    for (const card of cards) {
      expect(card.isPublished).toBe(false);
      expect(card.user.suspendedAt).not.toBeNull();
    }
  });

  it('운영자만 조치할 수 있고, 운영자 계정은 정지할 수 없다', async () => {
    const [admin, owner, company] = await Promise.all([
      member('CANDIDATE', true),
      member('CANDIDATE'),
      member('COMPANY'),
    ]);
    const offerId = await offer(company, owner);
    const paths = [
      `/admin/cards/${owner.cardId}/removal`,
      `/admin/cards/${owner.cardId}/suspension`,
      `/admin/offers/${offerId}/removal`,
      `/admin/accounts/${owner.id}/suspension`,
    ];
    for (const path of paths) {
      await company.call('put', path, { reason }).expect(403);
      await request(app.getHttpServer()).put(path).send({ reason }).expect(401);
      await admin.call('put', path, { reason: ' ' }).expect(400);
      const missing = path.replace(/[0-9a-f-]{36}/, randomUUID());
      await admin.call('put', missing, { reason }).expect(404);
    }
    await owner.call('get', '/admin/moderation').expect(403);
    await owner.call('delete', paths[0]).expect(403);
    await admin
      .call('put', `/admin/accounts/${admin.id}/suspension`, { reason })
      .expect(409);
    // 정지하지 못하면 카드도 내리지 않는다.
    await admin
      .call('put', `/admin/cards/${admin.cardId}/suspension`, { reason })
      .expect(409);
    await publicCard(admin.cardId).expect(200);
    expect(sent).toEqual([]);
  });
});
