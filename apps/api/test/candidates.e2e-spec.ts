import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('지원자 카드 API', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  // 이 테스트가 만든 데이터만 찾고 지우기 위한 고유 기술 이름
  const skill = `test-${randomUUID()}`;
  let publicId: string;
  let privateId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const base = {
      displayName: '테스트',
      headline: '문제를 해결했어요',
      skills: [skill],
      skillKeys: [skill],
      contactEmail: 'secret@example.com',
    };
    const account = (name: string) => ({
      email: `${name}@${skill}.example.com`,
      passwordHash: 'unused',
      role: 'CANDIDATE' as const,
    });
    const opened = await prisma.candidate.create({
      data: {
        ...base,
        user: { create: account('open') },
        jobRole: 'BACKEND',
        isPublished: true,
        cases: {
          create: {
            title: '사례',
            problem: '문제',
            decision: '판단',
            result: '결과',
            myRole: '역할',
          },
        },
      },
    });
    const hidden = await prisma.candidate.create({
      data: {
        ...base,
        user: { create: account('hidden') },
        jobRole: 'BACKEND',
      },
    });
    publicId = opened.id;
    privateId = hidden.id;
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({
      where: { email: { endsWith: `@${skill}.example.com` } },
    });
    await app?.close();
  });

  const get = (path: string) => request(app.getHttpServer()).get(path);

  it('공개한 카드만 목록에 나온다', async () => {
    const { body } = await get(`/candidates?skill=${skill}`).expect(200);
    expect(body.total).toBe(1);
    expect(body.items[0].result).toBe('결과');
    expect(body.items.map((c: { id: string }) => c.id)).toEqual([publicId]);
  });

  it('직무로 거를 수 있다', async () => {
    const hit = await get(`/candidates?skill=${skill}&jobRole=BACKEND`);
    const miss = await get(`/candidates?skill=${skill}&jobRole=FRONTEND`);
    expect(hit.body.total).toBe(1);
    expect(miss.body.total).toBe(0);
  });

  it('상세에 해결 사례가 나온다', async () => {
    const { body } = await get(`/candidates/${publicId}`).expect(200);
    expect(body.cases).toHaveLength(1);
    expect(body.cases[0].problem).toBe('문제');
  });

  it('목록과 상세 어디에도 연락처가 없다', async () => {
    const list = await get(`/candidates?skill=${skill}`).expect(200);
    const detail = await get(`/candidates/${publicId}`).expect(200);
    expect(list.text + detail.text).not.toContain('secret@example.com');
    expect(list.text + detail.text).not.toContain('contactEmail');
  });

  it('비공개이거나 없는 카드는 똑같이 404다', async () => {
    await get(`/candidates/${privateId}`).expect(404);
    await get(`/candidates/${randomUUID()}`).expect(404);
  });

  it.each([
    '/candidates/abc',
    '/candidates?page=0',
    '/candidates?pageSize=999',
    '/candidates?jobRole=CHEF',
    '/candidates?unknown=1',
  ])('잘못된 요청은 400이다: %s', async (path) => {
    await get(path).expect(400);
  });
});
