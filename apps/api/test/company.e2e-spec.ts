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

describe('내 회사', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const domain = `${randomUUID()}.example.com`;
  const info = {
    name: '바다 커피',
    intro: '바다 근처에서 커피를 볶아요.',
    location: '부산 영도구',
    website: 'https://example.com/about',
  };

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

  async function join(role: UserRole = 'COMPANY') {
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@${domain}`,
        passwordHash: 'x',
        role,
        ...(role === 'COMPANY' && { company: { create: { name: '처음' } } }),
      },
    });
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: user.id, role });
    return (method: 'get' | 'put', path: string, body?: object) =>
      request(app.getHttpServer())
        [method](path)
        .set('Cookie', `access_token=${token}`)
        .send(body);
  }

  it('저장하면 내 정보에 나오고, 비운 항목은 지워진다', async () => {
    const me = await join();
    const before = await me('get', '/auth/me').expect(200);
    expect(before.body.company).toMatchObject({ name: '처음', intro: null });

    const saved = await me('put', '/me/company', info).expect(200);
    expect(saved.body).toMatchObject(info);
    expect(saved.body).not.toHaveProperty('userId');
    const after = await me('get', '/auth/me').expect(200);
    expect(after.body.company).toEqual(saved.body);

    const { name, intro } = info;
    const cleared = await me('put', '/me/company', { name, intro });
    expect(cleared.body).toMatchObject({ location: null, website: null });
  });

  it('기업만 쓸 수 있고 다른 회사에는 영향이 없다', async () => {
    const me = await join();
    const other = await join();
    const candidate = await join('CANDIDATE');
    await request(app.getHttpServer())
      .put('/me/company')
      .send(info)
      .expect(401);
    await candidate('put', '/me/company', info).expect(403);
    await me('put', '/me/company', info).expect(200);
    const { body } = await other('get', '/auth/me').expect(200);
    expect(body.company.name).toBe('처음');
  });

  it.each([
    { name: ' ' },
    { intro: '짧아요' },
    { intro: '가'.repeat(301) },
    { website: 'javascript:alert(1)' },
    { website: 'example.com' },
    { userId: randomUUID() },
  ])('틀린 값은 저장하지 않는다: %o', async (wrong) => {
    const me = await join();
    await me('put', '/me/company', { ...info, ...wrong }).expect(400);
  });
});
