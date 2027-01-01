import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import { ExpiredRecordsService } from '../src/auth/expired-records.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('회원가입과 로그인', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const domain = `${randomUUID()}.example.com`;
  const password = 'correct-horse-battery';

  // 요청 횟수 제한이 테스트끼리 섞이지 않게 테스트마다 앱을 새로 켠다.
  async function start() {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  }

  beforeEach(start);

  afterEach(async () => {
    await prisma?.user.deleteMany({ where: { email: { endsWith: domain } } });
    await app?.close();
  });

  const post = (path: string, body: object = {}, cookie: string[] = []) =>
    request(app.getHttpServer()).post(path).set('Cookie', cookie).send(body);
  const me = (cookie: string[] = []) =>
    request(app.getHttpServer()).get('/auth/me').set('Cookie', cookie);
  const cookies = (res: request.Response) =>
    ((res.headers['set-cookie'] ?? []) as unknown as string[]).map(
      (c) => c.split(';')[0],
    );
  const candidate = {
    email: `a@${domain}`,
    password,
    role: 'CANDIDATE',
    isOver14: true,
    agreesToTerms: true,
  };

  it('가입하면 바로 로그인되고, 비밀번호는 해시로만 저장된다', async () => {
    const res = await post('/auth/signup', candidate).expect(201);
    expect(res.text).not.toContain('passwordHash');
    const { body } = await me(cookies(res)).expect(200);
    expect(body).toMatchObject({ email: candidate.email, role: 'CANDIDATE' });

    const saved = await prisma.user.findUniqueOrThrow({
      where: { email: candidate.email },
      include: { refreshTokens: true },
    });
    expect(saved.passwordHash).toMatch(/^\$argon2id\$/);
    const refresh = cookies(res)[1].split('=')[1];
    expect(saved.refreshTokens[0].tokenHash).not.toBe(refresh);
  });

  it('토큰 쿠키는 자바스크립트로 읽을 수 없다', async () => {
    const res = await post('/auth/signup', candidate).expect(201);
    const raw = res.headers['set-cookie'] as unknown as string[];
    expect(raw).toHaveLength(2);
    for (const cookie of raw) {
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
    }
    expect(raw[1]).toContain('Path=/auth');
  });

  it('기업은 회사 이름이 있어야 가입된다', async () => {
    const company = {
      email: `c@${domain}`,
      password,
      role: 'COMPANY',
      isOver14: true,
      agreesToTerms: true,
    };
    await post('/auth/signup', company).expect(400);
    await post('/auth/signup', { ...company, companyName: '  ' }).expect(400);
    const { body } = await post('/auth/signup', {
      ...company,
      companyName: '테스트 회사',
    }).expect(201);
    expect(body.company.name).toBe('테스트 회사');
  });

  it('대소문자만 다른 이메일을 동시에 가입해도 하나만 성공한다', async () => {
    const results = await Promise.all([
      post('/auth/signup', candidate),
      post('/auth/signup', { ...candidate, email: `A@${domain}` }),
    ]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);
  });

  it('짧은 비밀번호와 없는 역할은 거절한다', async () => {
    await post('/auth/signup', { ...candidate, password: 'short' }).expect(400);
    await post('/auth/signup', { ...candidate, role: 'ADMIN' }).expect(400);
  });

  it('틀린 비밀번호와 없는 이메일은 같은 응답을 준다', async () => {
    await post('/auth/signup', candidate).expect(201);
    await post('/auth/login', { email: candidate.email, password }).expect(200);
    const wrong = await post('/auth/login', {
      email: candidate.email,
      password: 'wrong-password',
    }).expect(401);
    const missing = await post('/auth/login', {
      email: `none@${domain}`,
      password,
    }).expect(401);
    expect(wrong.body).toEqual(missing.body);
  });

  it('로그인하지 않았거나 토큰이 위조되면 401이다', async () => {
    await me().expect(401);
    await me(['access_token=fake.token.value']).expect(401);
  });

  it('동시에 재발급해도 하나만 성공하고 로그인은 유지된다', async () => {
    const old = cookies(await post('/auth/signup', candidate).expect(201));
    const results = await Promise.all(
      Array.from({ length: 5 }, () => post('/auth/refresh', {}, old)),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      204, 409, 409, 409, 409,
    ]);
    const winner = cookies(results.find((r) => r.status === 204)!);
    await me(winner).expect(200);
    await post('/auth/refresh', {}, winner).expect(204);
  });

  it('이미 쓴 토큰이 나중에 다시 오면 그 로그인을 모두 끊는다', async () => {
    const old = cookies(await post('/auth/signup', candidate).expect(201));
    const next = cookies(await post('/auth/refresh', {}, old).expect(204));
    await prisma.refreshToken.updateMany({
      where: { user: { email: candidate.email }, revokedAt: { not: null } },
      data: { revokedAt: new Date(Date.now() - 60_000) },
    });
    await post('/auth/refresh', {}, old).expect(401);
    const { status } = await post('/auth/refresh', {}, next);
    expect(status).not.toBe(204);
  });

  it('로그아웃한 토큰으로는 재발급할 수 없다', async () => {
    const session = cookies(await post('/auth/signup', candidate).expect(201));
    await post('/auth/logout', {}, session).expect(204);
    const { status } = await post('/auth/refresh', {}, session);
    expect(status).not.toBe(204);
  });

  it('로그인을 1분에 10번 넘게 시도하면 막는다', async () => {
    const attempt = { email: `none@${domain}`, password };
    for (let i = 0; i < 10; i++) {
      await post('/auth/login', attempt).expect(401);
    }
    await post('/auth/login', attempt).expect(429);
  });

  const loginFrom = (ip: string) =>
    post('/auth/login', { email: `none@${domain}`, password }).set(
      'X-Forwarded-For',
      ip,
    );

  it('믿는 프록시를 거치면 로그인 횟수를 IP별로 센다', async () => {
    for (let i = 0; i < 10; i++) {
      await loginFrom('203.0.113.1').expect(401);
    }
    await loginFrom('203.0.113.1').expect(429);
    await loginFrom('203.0.113.2').expect(401);
  });

  it('믿지 않는 주소에서 온 X-Forwarded-For는 무시한다', async () => {
    // 앱을 켤 때 읽는 값이라 이 테스트만 앱을 다시 켠다.
    await app.close();
    vi.stubEnv('TRUST_PROXY', '10.0.0.1');
    await start();
    vi.unstubAllEnvs();
    for (let i = 0; i < 10; i++) {
      await loginFrom(`203.0.113.${i}`).expect(401);
    }
    await loginFrom('203.0.113.99').expect(429);
  });

  it('만 14세 이상이라고 확인하지 않으면 가입할 수 없다', async () => {
    const { isOver14: _, ...unconfirmed } = candidate;
    for (const body of [unconfirmed, { ...candidate, isOver14: false }]) {
      const res = await post('/auth/signup', body).expect(400);
      expect(res.body.message).toContain('만 14세 이상만 가입할 수 있습니다.');
    }
    expect(await prisma.user.count({ where: { email: candidate.email } })).toBe(
      0,
    );
  });

  it('이용약관에 동의해야 가입되고, 동의한 시각을 남긴다', async () => {
    const { agreesToTerms: _, ...undecided } = candidate;
    for (const body of [undecided, { ...candidate, agreesToTerms: false }]) {
      const res = await post('/auth/signup', body).expect(400);
      expect(res.body.message).toContain(
        '이용약관에 동의해야 가입할 수 있습니다.',
      );
    }
    const before = Date.now();
    await post('/auth/signup', candidate).expect(201);
    const { termsAgreedAt } = await prisma.user.findUniqueOrThrow({
      where: { email: candidate.email },
    });
    expect(termsAgreedAt!.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('지난 로그인 기록과 인증 기록만 지운다', async () => {
    const res = await post('/auth/signup', candidate).expect(201);
    const userId = res.body.id as string;
    const hour = 3_600_000;
    const at = (hours: number) => new Date(Date.now() + hours * hour);
    const token = (tokenHash: string, expiresAt: Date) =>
      prisma.refreshToken.create({
        data: { userId, familyId: userId, tokenHash, expiresAt },
      });
    await token(`old-${userId}`, at(-1));
    for (const [name, hours] of [
      ['old', -25],
      ['new', -23],
    ] as const) {
      const record = { userId, email: candidate.email, createdAt: at(hours) };
      const expiresAt = at(hours);
      await prisma.emailCode.create({
        data: { ...record, expiresAt, codeHash: name },
      });
      await prisma.passwordReset.create({
        data: { ...record, expiresAt, tokenHash: `${name}-${userId}` },
      });
    }
    await app.get(ExpiredRecordsService, { strict: false }).removeAll();
    const where = { userId };
    const codes = await prisma.emailCode.findMany({ where });
    const resets = await prisma.passwordReset.findMany({ where });
    const tokens = await prisma.refreshToken.findMany({ where });
    expect(codes.map((c) => c.codeHash)).toEqual(['new']);
    expect(resets.map((r) => r.tokenHash)).toEqual([`new-${userId}`]);
    // 방금 가입하며 만든 로그인은 남는다.
    expect(tokens).toHaveLength(1);
    expect(tokens[0].tokenHash).not.toContain('old');
  });
});
