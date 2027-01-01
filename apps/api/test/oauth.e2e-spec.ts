import { createHash, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import {
  OAUTH_PROVIDERS,
  type OAuthProviders,
  oauthProviders,
} from '../src/auth/oauth/oauth-providers.js';
import { safeNext } from '../src/auth/oauth/safe-next.js';
import { OAuthProvider } from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

// AppModule을 읽는 순간 환경 변수를 확인하므로 그보다 먼저 넣는다. 진짜 .env 값은 쓰이지 않는다.
vi.hoisted(() => {
  process.env.WEB_ORIGIN = 'http://web.test';
  for (const name of ['GOOGLE', 'KAKAO', 'GITHUB']) {
    process.env[`${name}_CLIENT_ID`] = `${name}-id`;
    process.env[`${name}_CLIENT_SECRET`] = `${name}-secret`;
  }
});

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('base64url');

describe('소셜 로그인', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fake: Server;
  let fakeUrl: string;
  let run: string;
  let email: string;

  // 가짜 provider가 돌려줄 응답. 테스트마다 바꾼다.
  let challenge: string;
  let tokenCalls: number;
  let tokenReply: () => { status?: number; body: unknown };
  let profiles: unknown[];

  beforeAll(async () => {
    fake = createServer((req, res) => {
      const reply = (status: number, body: unknown) =>
        res
          .writeHead(status, { 'Content-Type': 'application/json' })
          .end(typeof body === 'string' ? body : JSON.stringify(body));
      const url = new URL(req.url!, 'http://fake');
      if (url.pathname === '/token') {
        let raw = '';
        req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
        req.on('end', () => {
          tokenCalls++;
          const form = new URLSearchParams(raw);
          const valid =
            form.get('code') === 'the-code' &&
            form.get('client_secret')?.endsWith('-secret') &&
            form.get('redirect_uri')?.startsWith('http://web.test/auth/') &&
            sha256(form.get('code_verifier') ?? '') === challenge;
          if (!valid) return reply(400, { error: 'invalid_grant' });
          const { status = 200, body } = tokenReply();
          reply(status, body);
        });
        return;
      }
      if (req.headers.authorization !== 'Bearer the-access-token') {
        return reply(401, {});
      }
      reply(200, profiles[Number(url.pathname.split('/')[2])]);
    });
    await new Promise<void>((done) => fake.listen(0, '127.0.0.1', done));
    fakeUrl = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  });

  afterAll(() => void fake.close());

  beforeEach(async () => {
    run = randomUUID();
    email = `me@${run}.example.com`;
    tokenCalls = 0;
    tokenReply = () => ({
      body: { access_token: 'the-access-token', token_type: 'bearer' },
    });
    // 주소만 가짜로 바꾸고 응답을 읽는 코드는 진짜를 쓴다.
    const providers = Object.fromEntries(
      Object.entries(oauthProviders).map(([name, provider]) => [
        name,
        {
          ...provider,
          tokenUrl: `${fakeUrl}/token`,
          profileUrls: provider.profileUrls.map(
            (_, i) => `${fakeUrl}/profile/${i}`,
          ),
        },
      ]),
    ) as OAuthProviders;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(OAUTH_PROVIDERS)
      .useValue(providers)
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    google();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    await prisma?.user.deleteMany({
      where: {
        OR: [
          { email: { endsWith: `${run}.example.com` } },
          {
            oauthAccounts: { some: { providerAccountId: { endsWith: run } } },
          },
        ],
      },
    });
    await app?.close();
  });

  const google = (over: object = {}) =>
    (profiles = [
      { sub: `g-${run}`, email, email_verified: true, name: '구글', ...over },
    ]);

  const get = (path: string, cookie: string[] = []) =>
    request(app.getHttpServer()).get(path).set('Cookie', cookie);
  const signup = (cookie: string[], body: object = { role: 'CANDIDATE' }) =>
    request(app.getHttpServer())
      .post('/auth/oauth/signup')
      .set('Cookie', cookie)
      .send({ isOver14: true, agreesToTerms: true, ...body });
  const rawCookies = (res: request.Response) =>
    (res.headers['set-cookie'] ?? []) as unknown as string[];
  /** 지우라는 쿠키를 뺀, 브라우저에 남을 쿠키 */
  const kept = (res: request.Response) =>
    rawCookies(res)
      .map((cookie) => cookie.split(';')[0])
      .filter((cookie) => !cookie.endsWith('='));
  const location = (res: request.Response) =>
    new URL(res.headers.location as string);
  const pathOf = (res: request.Response) => {
    const url = location(res);
    expect(url.origin).toBe('http://web.test');
    return url.pathname + url.search;
  };

  async function start(provider = 'google', next?: string) {
    const query = next ? `?next=${encodeURIComponent(next)}` : '';
    const res = await get(`/auth/oauth/${provider}${query}`).expect(302);
    const url = location(res);
    challenge = url.searchParams.get('code_challenge') ?? '';
    return {
      res,
      url,
      cookie: kept(res),
      state: url.searchParams.get('state'),
    };
  }

  const callback = (
    provider: string,
    cookie: string[],
    query: Record<string, string | null>,
  ) =>
    get(
      `/auth/oauth/${provider}/callback?${new URLSearchParams(
        Object.entries(query).filter(
          (q): q is [string, string] => q[1] !== null,
        ),
      )}`,
      cookie,
    ).expect(302);

  async function comeBack(provider = 'google', next?: string) {
    const { cookie, state } = await start(provider, next);
    return callback(provider, cookie, { code: 'the-code', state });
  }

  it.each(Object.values(OAuthProvider))(
    'state와 PKCE를 담아 보낸다: %s',
    async (provider) => {
      const { res, url } = await start(provider);
      expect(url.origin + url.pathname).toBe(
        oauthProviders[provider].authorizeUrl,
      );
      expect(url.protocol).toBe('https:');
      expect(Object.fromEntries(url.searchParams)).toMatchObject({
        response_type: 'code',
        code_challenge_method: 'S256',
        redirect_uri: `http://web.test/auth/oauth/${provider}/callback`,
      });
      expect(url.searchParams.get('state')).toMatch(/^[\w-]{43}$/);
      expect(url.searchParams.get('code_challenge')).toMatch(/^[\w-]{43}$/);
      expect(res.headers.location).not.toContain('secret');
      const [cookie] = rawCookies(res);
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).toContain('Path=/auth/oauth;');
      expect(res.headers['cache-control']).toBe('no-store');
    },
  );

  it('정지된 계정은 소셜로도 로그인할 수 없다', async () => {
    const { body } = await signup(kept(await comeBack())).expect(201);
    await prisma.user.update({
      where: { id: body.id },
      data: { suspendedAt: new Date(), suspendReason: '이유' },
    });
    const res = await comeBack();
    expect(pathOf(res)).toBe('/login?error=suspended');
    expect(kept(res)).toEqual([]);
  });

  it('지원자로 처음 가입하고, 다음에는 바로 로그인된다', async () => {
    const first = await comeBack('google', '/offers?page=2');
    expect(pathOf(first)).toBe('/signup/social?next=%2Foffers%3Fpage%3D2');
    expect(first.headers['cache-control']).toBe('no-store');
    expect(await prisma.user.count({ where: { email } })).toBe(0);

    const waiting = kept(first);
    const info = await get('/auth/oauth/pending', waiting).expect(200);
    expect(info.body).toEqual({ provider: 'google', email });
    expect(info.headers['cache-control']).toBe('no-store');

    const joined = await signup(waiting).expect(201);
    expect(joined.body).toMatchObject({
      email,
      role: 'CANDIDATE',
      verifiedEmails: [email], // 구글이 확인한 주소라 다시 묻지 않는다.
    });
    expect(joined.text).not.toContain('passwordHash');
    expect(joined.headers['cache-control']).toBe('no-store');
    expect(rawCookies(joined)[0]).toMatch(/^oauth_pending=;.*Expires=Thu, 01/);
    await get('/auth/me', kept(joined)).expect(200);

    // 이메일이 바뀌어도 고유 번호로 같은 사람을 찾는다.
    google({ email: `changed@${run}.example.com` });
    const again = await comeBack('google', '/offers');
    expect(pathOf(again)).toBe('/login?next=%2Foffers');
    const me = await get('/auth/me', kept(again)).expect(200);
    expect(me.body.id).toBe(joined.body.id);
    expect(me.body.email).toBe(email);
  });

  describe('로그인한 회원에게 연결', () => {
    /** 비밀번호로 가입한 회원을 로그인시킨다. */
    async function member(name = 'member') {
      const res = await request(app.getHttpServer())
        .post('/auth/signup')
        .send({
          email: `${name}@${run}.example.com`,
          password: 'correct-horse-battery',
          role: 'CANDIDATE',
          isOver14: true,
          agreesToTerms: true,
        })
        .expect(201);
      return { id: res.body.id as string, cookie: kept(res) };
    }
    const startLink = async (cookie: string[], provider = 'google') => {
      const res = await request(app.getHttpServer())
        .post(`/auth/account/links/${provider}`)
        .set('Cookie', cookie)
        .expect(200);
      const url = new URL(res.body.url as string);
      challenge = url.searchParams.get('code_challenge') ?? '';
      return { flow: kept(res), state: url.searchParams.get('state') };
    };
    async function link(cookie: string[], provider = 'google') {
      const { flow, state } = await startLink(cookie, provider);
      return callback(provider, [...cookie, ...flow], {
        code: 'the-code',
        state,
      });
    }
    const links = async (cookie: string[]) =>
      (
        (await get('/auth/account', cookie).expect(200)).body.providers as {
          provider: string;
          isLinked: boolean;
        }[]
      )
        .filter((p) => p.isLinked)
        .map((p) => p.provider);
    const unlink = (cookie: string[], provider = 'google') =>
      request(app.getHttpServer())
        .delete(`/auth/account/links/${provider}`)
        .set('Cookie', cookie);

    it('연결하면 같은 이메일이어도 소셜 로그인으로 들어온다', async () => {
      const { id, cookie } = await member('me');
      expect(pathOf(await comeBack())).toBe('/login?error=email_exists');

      const done = await link(cookie);
      expect(pathOf(done)).toBe('/me/account?linked=google');
      expect(rawCookies(done).join()).not.toContain('access_token');
      expect(await links(cookie)).toEqual(['google']);
      // 다시 연결해도 그대로다.
      expect(pathOf(await link(cookie))).toBe('/me/account?linked=google');

      const login = await comeBack();
      const me = await get('/auth/me', kept(login)).expect(200);
      expect(me.body.id).toBe(id);
      expect(me.body.verifiedEmails).toEqual([email]);
    });

    it('로그인하지 않으면 시작할 수 없고, 주소로는 시작되지 않는다', async () => {
      await request(app.getHttpServer())
        .post('/auth/account/links/google')
        .expect(401);
      const { cookie } = await member();
      await get('/auth/account/links/google', cookie).expect(404);
    });

    it('다녀오는 동안 로그아웃했거나 사람이 바뀌었으면 연결하지 않는다', async () => {
      const victim = await member('victim');
      const other = await member('other');
      const { flow, state } = await startLink(victim.cookie);
      const query = { code: 'the-code', state };
      for (const cookie of [[], other.cookie]) {
        const res = await callback('google', [...cookie, ...flow], query);
        expect(pathOf(res)).toBe('/me/account?error=oauth_failed');
      }
      await request(app.getHttpServer())
        .post('/auth/logout')
        .set('Cookie', victim.cookie)
        .expect(204);
      const res = await callback('google', [...victim.cookie, ...flow], query);
      expect(pathOf(res)).toBe('/me/account?error=oauth_failed');
      expect(tokenCalls).toBe(0);
      expect(
        await prisma.oAuthAccount.count({
          where: { providerAccountId: { endsWith: run } },
        }),
      ).toBe(0);
    });

    it('state가 다르거나 취소하면 연결하지 않는다', async () => {
      const { cookie } = await member();
      const { flow } = await startLink(cookie);
      const all = [...cookie, ...flow];
      expect(
        pathOf(await callback('google', all, { code: 'the-code', state: 'x' })),
      ).toBe('/me/account?error=oauth_failed');
      expect(
        pathOf(await callback('google', all, { error: 'access_denied' })),
      ).toBe('/me/account?error=oauth_cancelled');
      expect(await links(cookie)).toEqual([]);
    });

    it('다른 회원이 쓰는 소셜 계정은 연결할 수 없다', async () => {
      const first = await member('first');
      const second = await member('second');
      await link(first.cookie);
      expect(pathOf(await link(second.cookie))).toBe(
        '/me/account?error=link_taken',
      );
      expect(await links(second.cookie)).toEqual([]);

      google({ sub: `another-${run}` });
      expect(pathOf(await link(first.cookie))).toBe(
        '/me/account?error=link_exists',
      );
    });

    it('연결을 끊으면 그 계정으로 로그인할 수 없다', async () => {
      const { cookie } = await member();
      await link(cookie);
      await unlink(cookie).expect(204);
      await unlink(cookie).expect(404);
      expect(pathOf(await comeBack())).toBe('/signup/social');
    });

    it('하나 남은 로그인 방법은 끊을 수 없다. 동시에 끊어도 같다', async () => {
      const cookie = kept(await signup(kept(await comeBack())));
      await unlink(cookie).expect(409);
      profiles = [{ id: `k-${run}` }];
      expect(pathOf(await link(cookie, 'kakao'))).toBe(
        '/me/account?linked=kakao',
      );
      const results = await Promise.all([
        unlink(cookie, 'google'),
        unlink(cookie, 'kakao'),
      ]);
      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        204, 409,
      ]);
      expect(await links(cookie)).toHaveLength(1);
    });
  });

  it('기업은 회사 이름이 있어야 가입된다', async () => {
    const waiting = kept(await comeBack());
    await signup(waiting, { role: 'COMPANY' }).expect(400);
    await signup(waiting, { role: 'COMPANY', companyName: ' ' }).expect(400);
    await signup(waiting, { role: 'CANDIDATE', email: 'x@x.com' }).expect(400);
    const { body } = await signup(waiting, {
      role: 'COMPANY',
      companyName: '테스트 회사',
    }).expect(201);
    expect(body.company.name).toBe('테스트 회사');
  });

  it('취소하면 next를 지킨 채 로그인 화면으로 돌아간다', async () => {
    const { cookie, state } = await start('kakao', '/offers');
    const res = await callback('kakao', cookie, {
      error: 'access_denied',
      state,
    });
    expect(pathOf(res)).toBe('/login?error=oauth_cancelled&next=%2Foffers');
    expect(kept(res)).toEqual([]);
    expect(tokenCalls).toBe(0);

    const withoutState = await callback('kakao', cookie, {
      error: 'access_denied',
    });
    expect(pathOf(withoutState)).toContain('error=oauth_cancelled');
  });

  it('state가 다르거나 없거나, 쿠키가 없으면 provider에 묻지도 않고 거절한다', async () => {
    const { cookie, state } = await start('google', '/offers');
    const code = 'the-code';
    for (const bad of ['x', `${state}x`, '', null]) {
      const res = await callback('google', cookie, { code, state: bad });
      expect(pathOf(res)).toBe('/login?error=oauth_failed&next=%2Foffers');
      expect(rawCookies(res)[0]).toMatch(/^oauth_flow=;/);
    }
    const array = await get(
      `/auth/oauth/google/callback?code=${code}&state=${state}&state=${state}`,
      cookie,
    ).expect(302);
    expect(pathOf(array)).toContain('oauth_failed');
    const noCookie = await callback('google', [], { code, state });
    expect(pathOf(noCookie)).toBe('/login?error=oauth_failed');
    expect(tokenCalls).toBe(0);
  });

  it('한 번 쓴 state 쿠키는 지워져서 다시 쓸 수 없다', async () => {
    const { cookie, state } = await start();
    const query = { code: 'the-code', state };
    const first = await callback('google', cookie, query);
    const flow = rawCookies(first).find((c) => c.startsWith('oauth_flow='));
    expect(flow).toMatch(/^oauth_flow=; Path=\/auth\/oauth; Expires=Thu, 01/);
    const again = await callback('google', kept(first), query);
    expect(pathOf(again)).toBe('/login?error=oauth_failed');
  });

  it('다른 provider의 콜백에는 쓸 수 없다', async () => {
    const { cookie, state } = await start('google');
    const res = await callback('kakao', cookie, { code: 'the-code', state });
    expect(pathOf(res)).toBe('/login?error=oauth_failed');
    expect(tokenCalls).toBe(0);
  });

  it('이메일이 이미 가입돼 있으면 합치지 않고 알린다', async () => {
    const owner = await prisma.user.create({
      data: { email, passwordHash: 'x', role: 'CANDIDATE' },
    });
    google({ email: email.toUpperCase() });
    const res = await comeBack('google', '/offers');
    expect(pathOf(res)).toBe('/login?error=email_exists&next=%2Foffers');
    expect(kept(res)).toEqual([]);
    expect(
      await prisma.oAuthAccount.count({ where: { userId: owner.id } }),
    ).toBe(0);
  });

  it('가입을 고르는 사이에 이메일이 가입되면 409다', async () => {
    const waiting = kept(await comeBack());
    await prisma.user.create({
      data: { email, passwordHash: 'x', role: 'CANDIDATE' },
    });
    const { body } = await signup(waiting).expect(409);
    expect(body.message).toBe('이미 가입된 이메일입니다.');
  });

  it.each([
    ['google', () => [{ sub: `x-${run}`, email, email_verified: false }]],
    ['google', () => [{ sub: `x-${run}`, email, email_verified: 'true' }]],
    ['google', () => [{ sub: `x-${run}`, email: 'no', email_verified: true }]],
    ['kakao', () => [{ id: `x-${run}` }]],
    ...[
      { is_email_valid: true, is_email_verified: false },
      { is_email_valid: false, is_email_verified: true },
      {},
    ].map((flags) => [
      'kakao',
      () => [{ id: `x-${run}`, kakao_account: { email, ...flags } }],
    ]),
    [
      'github',
      () => [
        { id: `x-${run}`, email },
        [
          { email, primary: true, verified: false },
          { email: `b@${run}.example.com`, primary: false, verified: true },
        ],
      ],
    ],
  ] as [string, () => unknown[]][])(
    '확인되지 않은 이메일은 저장하지 않고 가입된다: %s (%#)',
    async (provider, reply) => {
      profiles = reply();
      const waiting = kept(await comeBack(provider));
      const info = await get('/auth/oauth/pending', waiting).expect(200);
      expect(info.body).toEqual({ provider, email: null });
      const { body } = await signup(waiting).expect(201);
      expect(body.email).toBeNull();
      expect(body.verifiedEmails).toEqual([]);
    },
  );

  it.each([
    [
      'kakao',
      () => [
        {
          id: 1234567890,
          kakao_account: {
            email,
            is_email_valid: true,
            is_email_verified: true,
          },
        },
      ],
    ],
    [
      'github',
      () => [
        { id: 1234567, email: null },
        [
          { email: `b@${run}.example.com`, primary: false, verified: true },
          { email, primary: true, verified: true },
        ],
      ],
    ],
  ] as [string, () => unknown[]][])(
    '확인된 이메일을 읽는다: %s',
    async (provider, reply) => {
      profiles = reply();
      const waiting = kept(await comeBack(provider));
      const info = await get('/auth/oauth/pending', waiting).expect(200);
      expect(info.body).toEqual({ provider, email });
    },
  );

  it('provider의 이상한 응답은 실패로 끝나고 내용은 로그에 남지 않는다', async () => {
    const logs: unknown[] = [];
    const keep = (...args: unknown[]) => void logs.push(args);
    app.useLogger({ log: keep, warn: keep, error: keep });
    const replies: { status?: number; body: unknown }[] = [
      { status: 500, body: { access_token: 'the-access-token' } },
      { body: { error: 'bad_verification_code' } },
      { body: 'LEAK not json' },
      { body: 'null' },
      { body: { access_token: 'LEAK\nLEAK', token_type: 'bearer' } },
      { body: { access_token: 'LEAK', token_type: 'bearer' } },
      { body: { access_token: 'LEAK', token_type: 'mac' } },
    ];
    for (const reply of replies) {
      tokenReply = () => reply;
      const res = await comeBack('google', '/offers');
      expect(pathOf(res)).toBe('/login?error=oauth_failed&next=%2Foffers');
    }
    const text = JSON.stringify(logs);
    expect(text.match(/로그인 실패/g)).toHaveLength(replies.length);
    expect(text).not.toMatch(/LEAK|the-code|the-access-token|-secret/);
  });

  it.each([{ sub: undefined }, { sub: '' }, { sub: 1.5 }, { sub: {} }])(
    '고유 번호가 없으면 실패한다: %j',
    async (over) => {
      google(over);
      expect(pathOf(await comeBack())).toBe('/login?error=oauth_failed');
    },
  );

  it('10분이 지나면 로그인도 가입도 이어 갈 수 없다', async () => {
    const waiting = kept(await comeBack());
    const { cookie, state } = await start('google', '/offers');
    vi.useFakeTimers({
      toFake: ['Date'],
      now: Date.now() + 10 * 60_000 + 1000,
    });
    await get('/auth/oauth/pending', waiting).expect(401);
    await signup(waiting).expect(401);
    const late = await callback('google', cookie, { code: 'the-code', state });
    expect(pathOf(late)).toBe('/login?error=oauth_failed');
    expect(tokenCalls).toBe(1);
  });

  it('설정이 없으면 그 provider만 꺼진다', async () => {
    const config = app.get(ConfigService);
    const real = config.get.bind(config) as (key: string) => unknown;
    vi.spyOn(config, 'get').mockImplementation((key: string) =>
      key === 'GITHUB_CLIENT_SECRET' ? '' : real(key),
    );
    const off = await get('/auth/oauth/github?next=/offers').expect(302);
    expect(pathOf(off)).toBe('/login?error=oauth_unavailable&next=%2Foffers');
    expect(kept(off)).toEqual([]);
    expect((await start('google')).url.hostname).toBe('accounts.google.com');
  });

  it('없는 provider와 횟수 초과도 로그인 화면으로 보낸다', async () => {
    const unknown = await get('/auth/oauth/naver?next=/offers').expect(302);
    expect(pathOf(unknown)).toBe('/login?error=oauth_failed&next=%2Foffers');
    for (let i = 0; i < 9; i++) await start();
    const blocked = await get('/auth/oauth/google').expect(302);
    expect(pathOf(blocked)).toBe('/login?error=oauth_failed');
    expect(blocked.headers['cache-control']).toBe('no-store');
  });

  it('콜백과 가입도 1분에 10번까지다', async () => {
    const { cookie, state } = await start();
    for (let i = 0; i < 10; i++) await callback('google', [], {});
    const res = await callback('google', cookie, { code: 'the-code', state });
    expect(pathOf(res)).toBe('/login?error=oauth_failed');
    expect(tokenCalls).toBe(0);

    for (let i = 0; i < 10; i++) await signup([]).expect(401);
    const limited = await signup([]).expect(429);
    expect(limited.headers['cache-control']).toBe('no-store');
  });

  it('로그인 토큰과 소셜 로그인용 토큰은 서로 바꿔 쓸 수 없다', async () => {
    const { cookie: flow } = await start();
    const pending = kept(await comeBack());
    const value = (cookie: string[]) => cookie[0].split('=')[1];

    for (const token of [value(flow), value(pending)]) {
      await get('/auth/me', [`access_token=${token}`]).expect(401);
      await expect(
        app.get(JwtService, { strict: false }).verifyAsync(token),
      ).rejects.toThrow('invalid signature');
    }
    const access = kept(await signup(pending).expect(201))[0].split('=')[1];
    await get('/auth/me', [`access_token=${access}`]).expect(200);
    for (const token of [access, value(flow)]) {
      await get('/auth/oauth/pending', [`oauth_pending=${token}`]).expect(401);
    }
  });

  it('동시에 여러 번 가입해도 계정은 하나다', async () => {
    // 이메일이 없으면 이메일의 unique 제약이 막아 주지 못한다.
    google({ email_verified: false });
    const waiting = kept(await comeBack());
    const results = await Promise.all(
      Array.from({ length: 5 }, () => signup(waiting)),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409, 409, 409, 409,
    ]);
    expect(
      await prisma.user.count({
        where: {
          oauthAccounts: { some: { providerAccountId: `g-${run}` } },
        },
      }),
    ).toBe(1);
  });

  it('비밀번호가 없는 계정의 비밀번호 로그인은 없는 이메일과 똑같다', async () => {
    await signup(kept(await comeBack())).expect(201);
    const login = (address: string) =>
      request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: address, password: 'correct-horse-battery' })
        .expect(401);
    const social = await login(email);
    const missing = await login(`none@${run}.example.com`);
    expect(social.body).toEqual(missing.body);
  });

  it('production에서는 쿠키에 Secure를 붙인다', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await app.close();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService({ ...process.env }))
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    vi.unstubAllEnvs();
    expect(rawCookies((await start()).res)[0]).toContain('Secure');
  });
});

describe('safeNext', () => {
  it.each([
    ['/offers?page=2#top', '/offers?page=2#top'],
    ['/a/../b', '/b'],
  ])('같은 사이트의 경로는 받는다: %j', (next, expected) => {
    expect(safeNext(next)).toBe(expected);
  });

  it.each([
    '',
    'offers',
    'https://evil.test',
    'javascript:alert(1)',
    '//evil.test',
    '/\\evil.test',
    '\\\\evil.test',
    '/\t/evil.test',
    '/\n/evil.test',
    '/\r\\evil.test',
    '\t//evil.test',
    ' //evil.test',
    '/x/..//evil.test',
    '/.//evil.test',
    '/%2e//evil.test',
    `/${'a'.repeat(1000)}`,
    ['/a', '/b'],
    undefined,
  ])('밖으로 나갈 수 있는 값은 버린다: %j', (next) => {
    expect(safeNext(next)).toBeNull();
  });
});
