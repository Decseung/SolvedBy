import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { UserRole } from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('내 카드', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const domain = `${randomUUID()}.example.com`;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterEach(async () => {
    await prisma?.user.deleteMany({ where: { email: { endsWith: domain } } });
    await app?.close();
  });

  const card = {
    displayName: '승',
    jobRole: 'SERVICE',
    headline: '반복되던 문의를 줄였어요',
    skills: ['고객 응대'],
    contactEmail: 'private@example.com',
  };
  const problemCase = {
    title: '토큰 재발급',
    problem: '상황',
    decision: '판단',
    result: '결과',
    myRole: '역할',
  };

  async function loginAs(role: UserRole = 'CANDIDATE') {
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@${domain}`,
        passwordHash: 'x',
        role,
        verifiedEmails: { create: { email: card.contactEmail } },
      },
    });
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: user.id, role });
    const send =
      (method: 'get' | 'put' | 'post' | 'delete') =>
      (path = '', body?: object) =>
        request(app.getHttpServer())
          [method](`/me/card${path}`)
          .set('Cookie', `access_token=${token}`)
          .send(body);
    return {
      get: send('get'),
      put: send('put'),
      post: send('post'),
      delete: send('delete'),
    };
  }
  const publicCard = (id: string) =>
    request(app.getHttpServer()).get(`/candidates/${id}`);

  it('로그인한 지원자만 쓸 수 있다', async () => {
    await request(app.getHttpServer()).get('/me/card').expect(401);
    const company = await loginAs('COMPANY');
    await company.get().expect(403);
    await company.put('', card).expect(403);
  });

  it('작성하고 공개하면 보이고, 비공개로 바꾸면 사라진다', async () => {
    const me = await loginAs();
    await me.get().expect(404);
    const { body: draft } = await me.put('', card).expect(200);
    expect(draft).toMatchObject({ ...card, isPublished: false });
    await me.post('/cases', problemCase).expect(201);
    await publicCard(draft.id).expect(404);

    await me.put('/publication', { isPublished: true }).expect(200);
    const opened = await publicCard(draft.id).expect(200);
    expect(opened.text).not.toContain(card.contactEmail);

    await me.put('/publication', { isPublished: false }).expect(200);
    await publicCard(draft.id).expect(404);
  });

  it('인증하지 않은 이메일로는 공개할 수 없고, 공개 중에 바꿀 수도 없다', async () => {
    const me = await loginAs();
    const other = { ...card, contactEmail: 'Someone@example.com' };
    await me.put('', other).expect(200);
    await me.post('/cases', problemCase).expect(201);
    await me.put('/publication', { isPublished: true }).expect(409);

    await me
      .put('', { ...card, contactEmail: 'PRIVATE@example.com' })
      .expect(200);
    await me.put('/publication', { isPublished: true }).expect(200);
    await me.put('', other).expect(409);
    const { body } = await me.get().expect(200);
    expect(body).toMatchObject({
      contactEmail: card.contactEmail,
      isPublished: true,
    });
    await me.put('', { ...card, headline: '다른 내용' }).expect(200);
  });

  it('다시 저장하면 카드가 늘지 않고 수정된다', async () => {
    const me = await loginAs();
    const first = await me.put('', card).expect(200);
    const second = await me.put('', { ...card, headline: '수정' }).expect(200);
    expect(second.body.id).toBe(first.body.id);
    expect(second.body.headline).toBe('수정');
  });

  it('잘 다루는 것은 대소문자와 상관없이 찾을 수 있다', async () => {
    const me = await loginAs();
    const skill = `Skill-${randomUUID()}`;
    const saved = await me.put('', { ...card, skills: [skill] }).expect(200);
    expect(saved.body.skills).toEqual([skill]);
    await me.post('/cases', problemCase).expect(201);
    await me.put('/publication', { isPublished: true }).expect(200);
    const found = await request(app.getHttpServer())
      .get(`/candidates?skill=${skill.toUpperCase()}`)
      .expect(200);
    expect(found.body.total).toBe(1);
  });

  it('남의 경험은 고치거나 지울 수 없다', async () => {
    const owner = await loginAs();
    await owner.put('', card).expect(200);
    const { body } = await owner.post('/cases', problemCase).expect(201);
    const path = `/cases/${body.cases[0].id}`;

    const other = await loginAs();
    await other.put('', card).expect(200);
    await other.put(path, { ...problemCase, title: '탈취' }).expect(404);
    await other.delete(path).expect(404);

    const after = await owner.get().expect(200);
    expect(after.body.cases[0].title).toBe(problemCase.title);
  });

  it('요청에 주인이나 공개 여부를 끼워 넣을 수 없다', async () => {
    const me = await loginAs();
    await me.put('', { ...card, userId: randomUUID() }).expect(400);
    await me.put('', { ...card, isPublished: true }).expect(400);
  });

  it('경험이 없으면 공개할 수 없고, 공개 중에는 마지막 경험을 지울 수 없다', async () => {
    const me = await loginAs();
    await me.put('', card).expect(200);
    await me.put('/publication', { isPublished: true }).expect(409);
    const { body } = await me.post('/cases', problemCase).expect(201);
    await me.put('/publication', { isPublished: true }).expect(200);
    await me.delete(`/cases/${body.cases[0].id}`).expect(409);
    expect((await me.get()).body.cases).toHaveLength(1);
  });

  it('공개와 마지막 경험 삭제가 동시에 와도 빈 카드가 공개되지 않는다', async () => {
    const me = await loginAs();
    await me.put('', card).expect(200);
    for (let i = 0; i < 5; i++) {
      await me.put('/publication', { isPublished: false }).expect(200);
      const { body } = await me.post('/cases', problemCase).expect(201);
      const results = await Promise.all([
        me.put('/publication', { isPublished: true }),
        me.delete(`/cases/${body.cases.at(-1).id}`),
      ]);
      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        200, 409,
      ]);
      const now = (await me.get()).body;
      expect(now.isPublished).toBe(now.cases.length > 0);
      if (now.cases.length > 0) {
        await me.put('/publication', { isPublished: false }).expect(200);
        await me.delete(`/cases/${now.cases[0].id}`).expect(200);
      }
    }
  });

  it('경험을 동시에 추가해도 10개를 넘지 않는다', async () => {
    const me = await loginAs();
    await me.put('', card).expect(200);
    const results = await Promise.all(
      Array.from({ length: 12 }, () => me.post('/cases', problemCase)),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(10);
    expect((await me.get()).body.cases).toHaveLength(10);
  });

  it('옛 직무 값으로는 저장할 수 없다', async () => {
    const me = await loginAs();
    await me.put('', { ...card, jobRole: 'FRONTEND' }).expect(400);
    await me.get().expect(404);
  });

  it('세부 직무는 큰 직무에 맞아야 하고, 빼고 저장하면 비워진다', async () => {
    const me = await loginAs();
    const first = await me.put('', card).expect(200);
    expect(first.body.jobDetail).toBeNull();
    const picked = await me.put('', { ...card, jobDetail: 'cs' }).expect(200);
    expect(picked.body.jobDetail).toBe('cs');

    await me.put('', { ...card, jobDetail: 'backend' }).expect(400);
    await me.put('', { ...card, jobDetail: '' }).expect(400);
    expect((await me.get()).body.jobDetail).toBe('cs');

    const moved = await me.put('', { ...card, jobRole: 'OTHER' }).expect(200);
    expect(moved.body.jobDetail).toBeNull();
    await me.put('', { ...card, jobDetail: null }).expect(200);
  });

  it('위험한 링크와 빈 내용은 거절하고, 링크는 다시 비울 수 있다', async () => {
    const me = await loginAs();
    await me.put('', card).expect(200);
    await me.put('', { ...card, headline: '   ' }).expect(400);
    await me
      .post('/cases', { ...problemCase, evidenceUrl: 'javascript:alert(1)' })
      .expect(400);
    const { body } = await me
      .post('/cases', { ...problemCase, evidenceUrl: 'https://github.com/a/b' })
      .expect(201);
    const cleared = await me
      .put(`/cases/${body.cases[0].id}`, problemCase)
      .expect(200);
    expect(cleared.body.cases[0].evidenceUrl).toBeNull();
  });
});
