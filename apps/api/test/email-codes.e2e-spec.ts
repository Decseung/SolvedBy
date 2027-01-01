import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { UserRole } from '../src/generated/prisma/enums.js';
import { type Mail, MailSender } from '../src/mail/mail-sender.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('이메일 인증번호', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let sent: Mail[];
  let broken: boolean;
  let enabled: boolean;
  let domain: string;

  beforeEach(async () => {
    domain = `${randomUUID()}.example.com`;
    sent = [];
    broken = false;
    enabled = true;
    // IP별 횟수 제한은 다른 테스트에서 본다. 여기서는 DB로 세는 제한만 본다.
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
    enabled = false; // 오퍼 메일을 저절로 보내지 않게 한다.
    await app.init();
    enabled = true;
    prisma = app.get(PrismaService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await prisma?.user.deleteMany({
      where: {
        OR: [
          { email: { endsWith: domain } },
          { company: { name: { endsWith: domain } } },
        ],
      },
    });
    await app?.close();
  });

  async function join(
    role: UserRole = 'CANDIDATE',
    email: string | null = `${randomUUID()}@${domain}`,
  ) {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: 'x',
        role,
        ...(role === 'COMPANY' && {
          company: { create: { name: `회사 ${domain}` } },
        }),
      },
    });
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: user.id, role });
    const post = (path: string, body: object) =>
      request(app.getHttpServer())
        .post(`/auth/email-codes${path}`)
        .set('Cookie', `access_token=${token}`)
        .send(body);
    return {
      id: user.id,
      send: (to: string) => post('', { email: to }),
      verify: (to: string, code: string) =>
        post('/verify', { email: to, code }),
      /** 마지막으로 번호를 받은 지 1분이 지난 것으로 만든다. */
      skipWait: () =>
        prisma.$executeRaw`UPDATE "EmailCode" SET "createdAt" = "createdAt" - interval '61 seconds' WHERE "userId" = ${user.id}::uuid`,
    };
  }
  const lastCode = () => /[0-9]{6}/.exec(sent.at(-1)!.text)![0];
  const wrong = (code: string) => (code === '000000' ? '000001' : '000000');
  const isVerified = async (userId: string, email: string) =>
    (await prisma.verifiedEmail.count({ where: { userId, email } })) === 1;

  it('로그인해야 쓸 수 있다', async () => {
    const http = request(app.getHttpServer());
    await http
      .post('/auth/email-codes')
      .send({ email: `a@${domain}` })
      .expect(401);
    expect(sent).toHaveLength(0);
  });

  it('받은 번호를 넣으면 그 주소가 인증된다', async () => {
    const me = await join();
    await me.send(` Hi@${domain.toUpperCase()} `).expect(204);
    expect(sent[0].to).toBe(`hi@${domain}`);
    expect(sent[0].subject).toContain(lastCode());
    expect(sent[0].html).toContain(lastCode());
    const row = await prisma.emailCode.findFirstOrThrow({
      where: { userId: me.id },
    });
    expect(JSON.stringify(row)).not.toContain(lastCode());

    const { body } = await me.verify(`HI@${domain}`, lastCode()).expect(200);
    expect(body.verifiedEmails).toEqual([`hi@${domain}`]);
    expect(JSON.stringify(body)).not.toContain('passwordHash');
  });

  it('번호를 받은 주소와 회원이 모두 맞아야 한다', async () => {
    const me = await join();
    const other = await join();
    const email = `hi@${domain}`;
    await me.send(email).expect(204);
    await me.verify(`victim@${domain}`, lastCode()).expect(400);
    await other.verify(email, lastCode()).expect(400);
    expect(await isVerified(other.id, email)).toBe(false);
  });

  it('5번 틀리면 맞는 번호도 쓸 수 없다. 동시에 넣어도 같다', async () => {
    const me = await join();
    const email = `hi@${domain}`;
    await me.send(email).expect(204);
    const results = await Promise.all(
      Array.from({ length: 12 }, () => me.verify(email, wrong(lastCode()))),
    );
    expect(results.every((r) => r.status === 400)).toBe(true);
    const { attempts } = await prisma.emailCode.findFirstOrThrow({
      where: { userId: me.id },
    });
    expect(attempts).toBe(5);
    await me.verify(email, lastCode()).expect(400);

    await me.skipWait();
    await me.send(email).expect(204);
    await me.verify(email, lastCode()).expect(200);
  });

  it('10분이 지났거나 새로 받았으면 앞 번호는 쓸 수 없다', async () => {
    const me = await join();
    const email = `hi@${domain}`;
    await me.send(email).expect(204);
    const old = lastCode();
    await prisma.emailCode.updateMany({
      where: { userId: me.id },
      data: { expiresAt: new Date() },
    });
    await me.verify(email, old).expect(400);
    await me.skipWait();
    await me.send(email).expect(204);
    if (old !== lastCode()) await me.verify(email, old).expect(400);
    await me.verify(email, lastCode()).expect(200);
  });

  it('1분에 한 번만 보낸다. 동시에 눌러도 같다', async () => {
    const me = await join();
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) => me.send(`hi${i}@${domain}`)),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      204, 429, 429, 429, 429,
    ]);
    expect(sent).toHaveLength(1);
  });

  it('계정을 여러 개 만들어도 한 주소로 하루 10번까지만 보낸다', async () => {
    const email = `victim@${domain}`;
    const people = await Promise.all(Array.from({ length: 12 }, () => join()));
    const results = await Promise.all(people.map((p) => p.send(email)));
    expect(results.filter((r) => r.status === 204)).toHaveLength(10);
    expect(results.filter((r) => r.status === 429)).toHaveLength(2);
    // 하루가 지나면 다시 받을 수 있다.
    await prisma.$executeRaw`UPDATE "EmailCode" SET "createdAt" = "createdAt" - interval '25 hours' WHERE "email" = ${email}`;
    await people[0].send(email).expect(204);
  });

  it('한 회원은 하루 10번까지만 받는다', async () => {
    const me = await join();
    for (let i = 0; i < 10; i++) {
      await me.send(`hi${i}@${domain}`).expect(204);
      await me.skipWait();
    }
    await me.send(`last@${domain}`).expect(429);
  });

  it('메일을 보내지 못하면 알려주고, 기다리지 않고 다시 받을 수 있다', async () => {
    const me = await join();
    broken = true;
    await me.send(`hi@${domain}`).expect(503);
    broken = false;
    await me.send(`hi@${domain}`).expect(204);
    enabled = false;
    await me.send(`hi@${domain}`).expect(503);
  });

  it('이메일이 없거나 인증하지 못한 기업은 인증한 주소가 로그인 이메일이 된다', async () => {
    for (const old of [null, `typo@${domain}`]) {
      const company = await join('COMPANY', old);
      const email = `${randomUUID()}@${domain}`;
      await company.send(email).expect(204);
      const { body } = await company.verify(email, lastCode()).expect(200);
      expect(body).toMatchObject({ email, verifiedEmails: [email] });
      // 한 번 인증한 로그인 이메일은 다른 주소를 인증해도 그대로다.
      await company.skipWait();
      await company.send(`second@${domain}`).expect(204);
      const next = await company
        .verify(`second@${domain}`, lastCode())
        .expect(200);
      expect(next.body.email).toBe(email);
    }
  });

  it('지원자의 로그인 이메일은 바뀌지 않는다', async () => {
    const login = `login@${domain}`;
    const me = await join('CANDIDATE', login);
    await me.send(`contact@${domain}`).expect(204);
    const { body } = await me
      .verify(`contact@${domain}`, lastCode())
      .expect(200);
    expect(body.email).toBe(login);
  });

  it('다른 계정의 로그인 이메일은 가져올 수 없다', async () => {
    const email = `taken@${domain}`;
    await join('CANDIDATE', email);
    const company = await join('COMPANY', null);
    await company.send(email).expect(204);
    await company.verify(email, lastCode()).expect(409);
    expect(await isVerified(company.id, email)).toBe(false);
  });
});
