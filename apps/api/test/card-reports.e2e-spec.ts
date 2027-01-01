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

describe('카드 신고', () => {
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

  async function member(role: UserRole, isAdmin = false) {
    const email = `${randomUUID()}@${domain}`;
    const user = await prisma.user.create({
      data: {
        email,
        role,
        isAdmin,
        verifiedEmails: { create: { email } },
        ...(role === 'COMPANY'
          ? { company: { create: { name: '신고한회사' } } }
          : {
              candidate: {
                create: {
                  displayName: '하늘',
                  jobRole: 'SERVICE',
                  headline: '동아리 첫 전시를 열었어요',
                  skills: ['기획'],
                  contactEmail: `secret-${email}`,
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
            }),
      },
      include: { candidate: true, company: true },
    });
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: user.id, role });
    return {
      id: user.id,
      cardId: user.candidate?.id ?? '',
      companyId: user.company?.id ?? '',
      call: (method: 'get' | 'put', path: string, body?: object) =>
        request(app.getHttpServer())
          [method](path)
          .set('Cookie', `access_token=${token}`)
          .send(body),
    };
  }
  type Member = Awaited<ReturnType<typeof member>>;

  async function setup() {
    const [company, owner, admin] = await Promise.all([
      member('COMPANY'),
      member('CANDIDATE'),
      member('CANDIDATE', true),
    ]);
    return { company, owner, admin };
  }
  const report = (from: Member, cardId: string, body: object) =>
    from.call('put', `/candidates/${cardId}/report`, body);
  async function find(admin: Member, from: Member, cardId: string) {
    const { id, status } = await prisma.cardReport.findUniqueOrThrow({
      where: {
        companyId_candidateId: {
          companyId: from.companyId,
          candidateId: cardId,
        },
      },
    });
    const { body } = await admin
      .call('get', `/admin/card-reports?status=${status}&pageSize=50`)
      .expect(200);
    return body.items.find((item: { id: string }) => item.id === id);
  }
  const review = (
    from: Member,
    item: { id: string; reportedAt: string },
    body: object,
  ) =>
    from.call('put', `/admin/card-reports/${item.id}/review`, {
      reportedAt: item.reportedAt,
      ...body,
    });
  const stateOf = async (from: Member, cardId: string) =>
    (
      await from
        .call('get', `/me/company/card-states?ids=${cardId}`)
        .expect(200)
    ).body[0];
  const publicCard = (id: string) =>
    request(app.getHttpServer()).get(`/candidates/${id}`);
  const reason = '다른 사람의 글을 옮겼어요.';

  it('신고를 보고 카드를 내리면 이유만 주인에게 알린다', async () => {
    const { company, owner, admin } = await setup();
    const { body } = await report(company, owner.cardId, {
      reason: 'COPIED',
      detail: ' 다른 블로그와 똑같아요. ',
    }).expect(200);
    expect(body).toEqual({ status: 'OPEN' });
    expect(await stateOf(company, owner.cardId)).toEqual({
      candidateId: owner.cardId,
      isSaved: false,
      offer: null,
      report: { status: 'OPEN' },
    });
    // 신고만으로는 카드가 내려가지 않는다.
    await publicCard(owner.cardId).expect(200);

    const item = await find(admin, company, owner.cardId);
    expect(item).toMatchObject({
      reason: 'COPIED',
      detail: '다른 블로그와 똑같아요.',
      card: {
        displayName: '하늘',
        skills: ['기획'],
        cases: [{ title: '전시', result: '결과' }],
        isPublished: true,
        isRemoved: false,
        isSuspended: false,
        reportCount: 1,
      },
    });
    await review(admin, item, {
      status: 'RESOLVED',
      action: 'REMOVE_CARD',
      reason,
    }).expect(204);

    await publicCard(owner.cardId).expect(404);
    const mine = await owner.call('get', '/me/card').expect(200);
    expect(mine.body.removedReason).toBe(reason);
    expect(sent.map(({ subject }) => subject)).toEqual([
      expect.stringContaining('카드를 내렸어요'),
    ]);
    expect(sent[0].text).toContain(reason);
    for (const text of [mine.text, sent[0].text]) {
      expect(text).not.toMatch(/신고한회사|블로그|COPIED/);
    }
    expect((await stateOf(company, owner.cardId)).report).toEqual({
      status: 'RESOLVED',
    });
  });

  it('운영자에게 누가 신고했는지와 연락처를, 다른 기업에 신고된 사실을 주지 않는다', async () => {
    const { company, owner, admin } = await setup();
    const other = await member('COMPANY');
    await report(company, owner.cardId, { reason: 'SPAM' }).expect(200);
    const text = JSON.stringify(await find(admin, company, owner.cardId));
    expect(text).not.toMatch(/신고한회사|secret-/);
    expect(text).not.toContain(company.companyId);
    expect(await stateOf(other, owner.cardId)).toBeUndefined();
    const shown = await publicCard(owner.cardId).expect(200);
    expect(shown.text).not.toMatch(/report|SPAM/);
    const mine = await owner.call('get', '/me/card').expect(200);
    expect(mine.text).not.toMatch(/report|SPAM/);
  });

  it('여러 기업이 신고한 카드의 주인을 정지하고, 남은 신고는 그대로 닫는다', async () => {
    const { company, owner, admin } = await setup();
    const other = await member('COMPANY');
    await report(company, owner.cardId, { reason: 'OFFENSIVE' }).expect(200);
    await report(other, owner.cardId, { reason: 'OFFENSIVE' }).expect(200);
    const first = await find(admin, company, owner.cardId);
    expect(first.card.reportCount).toBe(2);
    await review(admin, first, {
      status: 'RESOLVED',
      action: 'SUSPEND',
      reason,
    }).expect(204);
    await owner.call('get', '/me/card').expect(401);

    const second = await find(admin, other, owner.cardId);
    expect(second).toMatchObject({
      status: 'OPEN',
      card: { isRemoved: true, isSuspended: true, isPublished: false },
    });
    await review(admin, second, { status: 'RESOLVED' }).expect(204);
    // 카드와 계정을 함께 조치해도 메일은 한 통만 보낸다.
    expect(sent).toHaveLength(1);
  });

  it('처리 중에는 한 번만, 끝난 뒤에는 다시 신고할 수 있다', async () => {
    const { company, owner, admin } = await setup();
    const results = await Promise.all(
      [1, 2, 3].map(() =>
        report(company, owner.cardId, { reason: 'FALSE_EXPERIENCE' }),
      ),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 409, 409,
    ]);
    const first = await find(admin, company, owner.cardId);
    await review(admin, first, {
      status: 'DISMISSED',
      action: 'REMOVE_CARD',
      reason,
    }).expect(400);
    await review(admin, first, { status: 'DISMISSED' }).expect(204);
    await review(admin, first, { status: 'RESOLVED' }).expect(409);
    expect((await find(admin, company, owner.cardId)).card.reportCount).toBe(0);
    await publicCard(owner.cardId).expect(200);
    expect(sent).toEqual([]);

    await report(company, owner.cardId, {
      reason: 'OTHER',
      detail: '새로 올린 글이 이상해요.',
    }).expect(200);
    // 예전 신고를 보고 누른 처리는 새 신고에 적용되지 않는다.
    await review(admin, first, {
      status: 'RESOLVED',
      action: 'REMOVE_CARD',
      reason,
    }).expect(409);
    await publicCard(owner.cardId).expect(200);
  });

  it('기업만 공개된 카드를 신고하고, 운영자만 처리할 수 있다', async () => {
    const { company, owner, admin } = await setup();
    const body = { reason: 'SPAM' };
    await report(owner, admin.cardId, body).expect(403);
    await request(app.getHttpServer())
      .put(`/candidates/${owner.cardId}/report`)
      .send(body)
      .expect(401);
    await report(company, randomUUID(), body).expect(404);
    await prisma.candidate.update({
      where: { id: owner.cardId },
      data: { isPublished: false },
    });
    await report(company, owner.cardId, body).expect(404);
    await prisma.candidate.update({
      where: { id: owner.cardId },
      data: { isPublished: true },
    });
    await report(company, owner.cardId, body).expect(200);

    const item = await find(admin, company, owner.cardId);
    for (const from of [company, owner]) {
      await from.call('get', '/admin/card-reports').expect(403);
      await review(from, item, { status: 'DISMISSED' }).expect(403);
    }
    await review(
      admin,
      { ...item, id: randomUUID() },
      { status: 'DISMISSED' },
    ).expect(404);
    for (const wrong of [
      { status: 'OPEN' },
      { status: 'RESOLVED', action: 'REVOKE', reason },
      { status: 'RESOLVED', action: 'REMOVE_CARD' },
      { status: 'RESOLVED', action: 'REMOVE_CARD', reason: ' ' },
    ]) {
      await review(admin, item, wrong).expect(400);
    }
  });

  it('운영자의 카드라서 정지하지 못하면 신고도 처리되지 않는다', async () => {
    const { company, admin } = await setup();
    await report(company, admin.cardId, { reason: 'SPAM' }).expect(200);
    const item = await find(admin, company, admin.cardId);
    await review(admin, item, {
      status: 'RESOLVED',
      action: 'SUSPEND',
      reason,
    }).expect(409);
    expect((await find(admin, company, admin.cardId)).status).toBe('OPEN');
    await publicCard(admin.cardId).expect(200);
  });

  it.each([
    {},
    { reason: 'FAKE_COMPANY' },
    { reason: 'OTHER' },
    { reason: 'OTHER', detail: ' ' },
    { reason: 'SPAM', detail: 'a'.repeat(501) },
    { reason: 'SPAM', status: 'RESOLVED' },
  ])('틀린 신고는 받지 않는다: %o', async (body) => {
    const { company, owner } = await setup();
    await report(company, owner.cardId, body).expect(400);
    expect(
      await prisma.cardReport.count({ where: { candidateId: owner.cardId } }),
    ).toBe(0);
  });
});
