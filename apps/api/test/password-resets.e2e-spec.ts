import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import * as argon2 from 'argon2';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import { PasswordResetsService } from '../src/auth/password-resets/password-resets.service.js';
import { type Mail, MailSender } from '../src/mail/mail-sender.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const OLD = 'old-password-1';
const NEW = 'new-password-2';

describe('비밀번호 재설정', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let sent: Mail[];
  let broken: boolean;
  let enabled: boolean;
  let domain: string;
  let email: string;

  beforeEach(async () => {
    domain = `${randomUUID()}.example.com`;
    email = `me@${domain}`;
    sent = [];
    broken = false;
    enabled = false; // 오퍼 메일을 저절로 보내지 않게 한다.
    vi.spyOn(ThrottlerGuard.prototype, 'canActivate').mockResolvedValue(true);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailSender)
      .useValue({
        get isEnabled() {
          return enabled;
        },
        send: (mail: Mail) => {
          if (broken) return Promise.reject(new Error(`거절: ${mail.to}`));
          sent.push(mail);
          return Promise.resolve();
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    enabled = true;
    prisma = app.get(PrismaService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await prisma?.user.deleteMany({ where: { email: { endsWith: domain } } });
    await app?.close();
  });

  const post = (path: string, body: object = {}, cookie = '') =>
    request(app.getHttpServer())
      .post(`/auth${path}`)
      .set('Cookie', cookie)
      .send(body);
  const join = async () =>
    prisma.user.create({
      data: {
        email,
        passwordHash: await argon2.hash(OLD),
        role: 'CANDIDATE',
      },
    });
  /** 뒤에서 보내는 메일까지 끝나기를 기다린다. */
  async function ask(to = email, status = 204) {
    const res = await post('/password-resets', { email: to }).expect(status);
    await app.get(PasswordResetsService).onModuleDestroy();
    return res;
  }
  const lastToken = () => /#([\w-]+)/.exec(sent.at(-1)!.text)![1];
  const confirm = (token: string, password = NEW) =>
    post('/password-resets/confirm', { token, password });
  const login = (password: string) => post('/login', { email, password });
  const age = (interval: string) =>
    prisma.$executeRaw`UPDATE "PasswordReset" SET "createdAt" = "createdAt" - ${interval}::interval WHERE "email" = ${email}`;
  const refreshCookie = (res: request.Response) =>
    (res.get('Set-Cookie') ?? [])
      .find((cookie) => cookie.startsWith('refresh_token='))!
      .split(';')[0];

  it('메일의 링크로 비밀번호를 바꾸면 새 비밀번호로만 로그인된다', async () => {
    const { id } = await join();
    await ask(` ${email.toUpperCase()} `);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(email);
    expect(sent[0].html).toContain(`/reset-password#${lastToken()}`);
    const row = await prisma.passwordReset.findFirstOrThrow({
      where: { userId: id },
    });
    expect(JSON.stringify(row)).not.toContain(lastToken());

    await confirm(lastToken()).expect(204);
    await login(OLD).expect(401);
    const { body } = await login(NEW).expect(200);
    expect(body.verifiedEmails).toEqual([email]);
  });

  it('없는 이메일에도 똑같이 답하고 메일은 보내지 않는다', async () => {
    await join();
    const known = await ask();
    const unknown = await ask(`none@${domain}`);
    expect(unknown.status).toBe(known.status);
    expect(unknown.body).toEqual(known.body);
    expect(sent).toHaveLength(1);
  });

  it('링크는 한 번만 쓸 수 있다. 동시에 눌러도 같다', async () => {
    await join();
    await ask();
    const results = await Promise.all(
      Array.from({ length: 4 }, (_, i) =>
        confirm(lastToken(), `new-password-${i}`),
      ),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      204, 410, 410, 410,
    ]);
    const winner = results.findIndex((r) => r.status === 204);
    await login(`new-password-${winner}`).expect(200);
  });

  it('시간이 지났거나 지어낸 링크는 쓸 수 없다', async () => {
    await join();
    await ask();
    await confirm('x'.repeat(43)).expect(410);
    await confirm('').expect(410);
    await confirm(lastToken(), 'short').expect(400);
    await prisma.passwordReset.updateMany({
      where: { email },
      data: { expiresAt: new Date() },
    });
    await confirm(lastToken()).expect(410);
    await login(OLD).expect(200);
  });

  it('바꾸면 다른 링크와 모든 기기의 로그인이 끊긴다', async () => {
    await join();
    const phone = refreshCookie(await login(OLD).expect(200));
    const laptop = refreshCookie(await login(OLD).expect(200));
    await ask();
    const first = lastToken();
    await age('61 seconds');
    await ask();
    await confirm(lastToken()).expect(204);
    await confirm(first).expect(410);
    await post('/refresh', {}, phone).expect(401);
    await post('/refresh', {}, laptop).expect(401);
  });

  it('바꾸는 순간 재발급된 로그인도 살아남지 않는다', async () => {
    const { id } = await join();
    for (let i = 0; i < 4; i++) {
      const cookies = await Promise.all(
        Array.from({ length: 4 }, async () =>
          refreshCookie(await login(i % 2 ? NEW : OLD).expect(200)),
        ),
      );
      await ask();
      await age('61 seconds');
      const [changed, ...refreshed] = await Promise.all([
        confirm(lastToken(), i % 2 ? OLD : NEW),
        ...cookies.map(async (cookie, n) => {
          // 비밀번호 해시가 끝나는 때와 겹치도록 조금씩 늦춘다.
          await new Promise((resolve) => setTimeout(resolve, n * 15));
          return post('/refresh', {}, cookie);
        }),
      ]);
      expect(changed.status).toBe(204);
      for (const { status } of refreshed)
        expect([204, 401, 409]).toContain(status);
      expect(
        await prisma.refreshToken.count({
          where: { userId: id, revokedAt: null },
        }),
      ).toBe(0);
    }
  });

  it('1분에 한 번, 하루 10번까지만 보낸다', async () => {
    await join();
    await Promise.all(Array.from({ length: 5 }, () => ask()));
    expect(sent).toHaveLength(1);
    for (let i = 0; i < 11; i++) {
      await age('61 seconds');
      await ask();
    }
    expect(sent).toHaveLength(10);
    await age('25 hours');
    await ask();
    expect(sent).toHaveLength(11);
  });

  it('보내지 못해도 똑같이 답하고, 기다리지 않고 다시 받을 수 있다', async () => {
    await join();
    broken = true;
    await ask();
    broken = false;
    await ask();
    expect(sent).toHaveLength(1);
    enabled = false;
    await ask(email, 503);
    await ask(`none@${domain}`, 503);
  });

  it('비밀번호가 없는 소셜 계정에는 로그인 방법을 알려준다', async () => {
    const { id } = await prisma.user.create({
      data: {
        email,
        role: 'CANDIDATE',
        oauthAccounts: {
          create: { provider: 'google', providerAccountId: domain },
        },
      },
    });
    await ask();
    expect(sent[0].subject).toBe('구글 계정으로 로그인해 주세요');
    expect(sent[0].text + sent[0].html).not.toContain('reset-password');
    const user = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(user.passwordHash).toBeNull();
  });

  it('링크를 받은 뒤 로그인 이메일이 바뀌었으면 쓸 수 없다', async () => {
    const { id } = await join();
    await ask();
    await prisma.user.update({
      where: { id },
      data: { email: `changed@${domain}` },
    });
    await confirm(lastToken()).expect(410);
  });
});
