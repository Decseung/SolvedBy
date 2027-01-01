import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const OLD = 'old-password-1';
const NEW = 'new-password-2';

describe('계정 설정', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let domain: string;

  beforeEach(async () => {
    domain = `${randomUUID()}.example.com`;
    vi.spyOn(ThrottlerGuard.prototype, 'canActivate').mockResolvedValue(true);
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await prisma?.user.deleteMany({ where: { email: { endsWith: domain } } });
    await app?.close();
  });

  const call = (
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    cookie: string[] = [],
    body?: object,
  ) =>
    request(app.getHttpServer())[method](path).set('Cookie', cookie).send(body);
  const cookies = (res: request.Response) =>
    (res.get('Set-Cookie') ?? []).map((cookie) => cookie.split(';')[0]);
  const join = async (name = 'me', role = 'CANDIDATE') =>
    cookies(
      await call('post', '/auth/signup', [], {
        email: `${name}@${domain}`,
        password: OLD,
        role,
        isOver14: true,
        agreesToTerms: true,
        ...(role === 'COMPANY' && { companyName: '회사' }),
      }).expect(201),
    );
  const login = (password: string, name = 'me') =>
    call('post', '/auth/login', [], { email: `${name}@${domain}`, password });
  const change = (
    cookie: string[],
    currentPassword: string,
    newPassword = NEW,
  ) =>
    call('put', '/auth/account/password', cookie, {
      currentPassword,
      newPassword,
    });

  it('내 로그인 방법을 보여주고 해시는 보여주지 않는다', async () => {
    await call('get', '/auth/account').expect(401);
    const { body } = await call('get', '/auth/account', await join());
    expect(body).toMatchObject({ email: `me@${domain}`, hasPassword: true });
    expect(body.providers).toHaveLength(3);
    expect(JSON.stringify(body)).not.toContain('argon2');
  });

  it('비밀번호를 바꾸면 이 기기만 로그인이 남는다', async () => {
    const here = await join();
    const phone = cookies(await login(OLD).expect(200));
    await prisma.passwordReset.create({
      data: {
        user: { connect: { email: `me@${domain}` } },
        email: `me@${domain}`,
        tokenHash: randomUUID(),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await change(here, OLD).expect(204);
    await call('post', '/auth/refresh', phone).expect(401);
    await call('post', '/auth/refresh', here).expect(204);
    await login(OLD).expect(401);
    await login(NEW).expect(200);
    expect(
      await prisma.passwordReset.count({
        where: { email: `me@${domain}` },
      }),
    ).toBe(0);
  });

  it('지금 비밀번호가 틀리거나 새 비밀번호가 같거나 짧으면 바꾸지 않는다', async () => {
    const here = await join();
    await change(here, 'wrong-password').expect(400);
    await change(here, OLD, OLD).expect(400);
    await change(here, OLD, 'short').expect(400);
    await login(OLD).expect(200);
  });

  it('동시에 바꿔도 하나만 반영된다', async () => {
    const here = await join();
    const results = await Promise.all(
      ['a', 'b', 'c'].map((x) => change(here, OLD, `new-password-${x}`)),
    );
    // 늦게 온 요청은 이미 바뀐 비밀번호와 비교해 400이 될 수도 있다.
    expect(results.filter((r) => r.status === 204)).toHaveLength(1);
  });

  it('탈퇴하면 카드와 오퍼까지 지워지고 같은 이메일로 다시 가입할 수 있다', async () => {
    const me = await join();
    const company = await join('company', 'COMPANY');
    const email = `me@${domain}`;
    const card = await prisma.candidate.create({
      data: {
        user: { connect: { email } },
        displayName: '하늘',
        jobRole: 'SERVICE',
        headline: '해본 일',
        skills: [],
        contactEmail: email,
        isPublished: true,
        offers: {
          create: {
            company: {
              create: {
                name: '다른 회사',
                user: {
                  create: { email: `other@${domain}`, role: 'COMPANY' },
                },
              },
            },
            position: '직무',
            message: '제안',
            expiresAt: new Date(Date.now() + 60_000),
          },
        },
      },
    });
    await call('delete', '/auth/account', me, {}).expect(400);
    await call('delete', '/auth/account', me, { password: 'wrong' }).expect(
      400,
    );
    const gone = await call('delete', '/auth/account', me, { password: OLD });
    expect(gone.status).toBe(204);
    expect(cookies(gone)).toEqual(['access_token=', 'refresh_token=']);

    expect(await prisma.candidate.count({ where: { id: card.id } })).toBe(0);
    expect(await prisma.offer.count({ where: { candidateId: card.id } })).toBe(
      0,
    );
    await call('get', `/candidates/${card.id}`).expect(404);
    await call('get', '/auth/me', me).expect(401);
    await call('post', '/auth/refresh', me).expect(401);
    await call('get', '/auth/me', company).expect(200);
    await login(OLD).expect(401);
    await join();
  });

  it('비밀번호가 없는 소셜 계정은 바로 탈퇴하고, 비밀번호는 바꿀 수 없다', async () => {
    const me = await join();
    await prisma.user.update({
      where: { email: `me@${domain}` },
      data: { passwordHash: null },
    });
    await change(me, OLD).expect(409);
    await call('delete', '/auth/account', me, {}).expect(204);
  });
});
