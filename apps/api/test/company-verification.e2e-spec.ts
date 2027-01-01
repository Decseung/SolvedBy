import { randomInt, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import { isBusinessNumber } from '../src/company-verification/business-number.js';
import { TaxOfficeClient } from '../src/company-verification/tax-office-client.js';
import { emailKind } from '../src/company-verification/work-email.js';
import { type Mail, MailSender } from '../src/mail/mail-sender.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const KEY = 'a+b/c==';

describe('기업 확인', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let domain: string;
  let number: string;
  let sent: Mail[];
  // 국세청이 돌려줄 응답. 테스트마다 바꾼다.
  let reply: () => Response;
  let asked: { url: string; body: unknown }[];

  async function startApp(key: string) {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailSender)
      .useValue({
        isEnabled: true,
        send: (mail: Mail) => {
          if (mail.to.endsWith(domain)) sent.push(mail);
          return Promise.resolve();
        },
      })
      // 환경 변수는 AppModule을 읽을 때 정해져서, 인증키는 여기서 직접 넣는다.
      .overrideProvider(TaxOfficeClient)
      .useValue(
        new TaxOfficeClient({ get: () => key } as unknown as ConfigService),
      )
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  }

  beforeEach(async () => {
    domain = `${randomUUID()}.example.com`;
    number = newNumber();
    sent = [];
    asked = [];
    reply = () => answer('01', '01');
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      asked.push({
        url: url as string,
        body: JSON.parse(init!.body as string),
      });
      return Promise.resolve(reply());
    });
    await startApp(KEY);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    await prisma?.user.deleteMany({ where: { email: { endsWith: domain } } });
    await app?.close();
  });

  const answer = (valid: string, state?: string) =>
    Response.json({
      status_code: 'OK',
      data: [{ valid, ...(state && { status: { b_stt_cd: state } }) }],
    });
  /** 마지막 숫자까지 맞는 번호를 만든다. */
  function newNumber() {
    const head = String(randomInt(1e9)).padStart(9, '0');
    return [...'0123456789'].map((d) => head + d).find(isBusinessNumber)!;
  }

  async function join(role: 'COMPANY' | 'CANDIDATE', isAdmin = false) {
    const email = `${randomUUID()}@${domain}`;
    const user = await prisma.user.create({
      data: {
        email,
        role,
        isAdmin,
        verifiedEmails: { create: { email } },
        ...(role === 'COMPANY' && {
          company: {
            create: { name: '바다 커피', website: `https://www.${domain}` },
          },
        }),
      },
    });
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: user.id, role });
    const call = (method: 'get' | 'put', path: string, body?: object) =>
      request(app.getHttpServer())
        [method](path)
        .set('Cookie', `access_token=${token}`)
        .send(body);
    const form = (over: object = {}) => ({
      businessNumber: number,
      officialName: '(주)바다커피',
      representative: '김바다',
      openedOn: '2020-01-31',
      workEmail: email,
      ...over,
    });
    return {
      call,
      form,
      submit: (over?: object) =>
        call('put', '/me/company/verification', form(over)),
      state: async () =>
        (await call('get', '/auth/me').expect(200)).body.company.verification,
    };
  }
  type Member = Awaited<ReturnType<typeof join>>;
  async function find(admin: Member, status = 'PENDING') {
    const { body } = await admin
      .call('get', `/admin/company-verifications?status=${status}&pageSize=50`)
      .expect(200);
    return body.items.find(
      (item: { businessNumber: string }) => item.businessNumber === number,
    );
  }
  const review = (
    admin: Member,
    { id, submittedAt }: { id: string; submittedAt: string },
    body: object,
  ) =>
    admin.call('put', `/admin/company-verifications/${id}/review`, {
      submittedAt,
      ...body,
    });

  it('국세청에 물어본 뒤 운영자가 승인하면 확인이 끝난다', async () => {
    const company = await join('COMPANY');
    const admin = await join('CANDIDATE', true);
    expect(await company.state()).toBeNull();

    const dashed = number.replace(/^(...)(..)(.....)$/, '$1-$2-$3');
    const { body } = await company
      .submit({ businessNumber: dashed })
      .expect(200);
    expect(body).toEqual({ status: 'PENDING', rejectReason: null });
    expect(asked).toEqual([
      {
        url: `https://api.odcloud.kr/api/nts-businessman/v1/validate?serviceKey=${encodeURIComponent(KEY)}`,
        body: {
          businesses: [
            {
              b_no: number,
              start_dt: '20200131',
              p_nm: '김바다',
              b_nm: '(주)바다커피',
            },
          ],
        },
      },
    ]);

    const item = await find(admin);
    expect(item).toMatchObject({
      officialName: '(주)바다커피',
      isTaxChecked: true,
      emailKind: 'matches',
      sameNumber: [],
      company: { name: '바다 커피' },
    });
    // 대표자 이름과 개업일은 저장하지 않는다.
    expect(JSON.stringify(item)).not.toMatch(/김바다|2020-?01-?31/);

    await review(admin, item, { approve: true }).expect(204);
    expect(await company.state()).toEqual({
      status: 'APPROVED',
      rejectReason: null,
    });
    expect(sent.map((mail) => mail.subject)).toEqual(['기업 확인이 끝났어요']);
    await review(admin, item, { approve: true }).expect(409);
    await company.submit().expect(409);

    const second = await join('COMPANY');
    await second.submit().expect(200);
    expect((await find(admin)).sameNumber).toEqual(['바다 커피']);
  });

  it('돌려보내면 이유를 보고 다시 신청할 수 있고, 승인도 되돌릴 수 있다', async () => {
    const company = await join('COMPANY');
    const admin = await join('CANDIDATE', true);
    await company.submit().expect(200);
    const first = await find(admin);
    await review(admin, first, { approve: false }).expect(400);
    await review(admin, first, {
      approve: false,
      reason: '<b>회사 메일</b>로 신청해 주세요.',
    }).expect(204);
    expect(await company.state()).toMatchObject({
      status: 'REJECTED',
      rejectReason: '<b>회사 메일</b>로 신청해 주세요.',
    });
    expect(sent[0].html).toContain('&lt;b&gt;');

    await company.submit().expect(200);
    expect((await company.state()).rejectReason).toBeNull();
    const again = await find(admin);
    await review(admin, again, { approve: true }).expect(204);
    await review(admin, again, { approve: false, reason: '신고' }).expect(204);
    expect((await company.state()).status).toBe('REJECTED');
  });

  it('이름이나 홈페이지를 바꾸면 다시 확인받고, 소개만 고치면 그대로다', async () => {
    const company = await join('COMPANY');
    const admin = await join('CANDIDATE', true);
    const info = {
      name: '바다 커피',
      intro: '바다 근처에서 커피를 볶아요.',
      website: `https://www.${domain}`,
    };
    await company.submit().expect(200);
    const old = await find(admin);

    // 운영자가 보는 사이 이름을 바꾸면, 예전 내용을 보고 누른 승인은 막힌다.
    const renamed = { ...info, name: '유명한 회사' };
    await company.call('put', '/me/company', renamed).expect(200);
    await review(admin, old, { approve: true }).expect(409);
    await review(admin, await find(admin), { approve: true }).expect(204);

    const same = await company.call('put', '/me/company', {
      ...renamed,
      intro: '소개만 새로 고쳤어요.',
    });
    expect(same.body.verification.status).toBe('APPROVED');
    const moved = await company.call('put', '/me/company', {
      ...renamed,
      website: 'https://other.example.com',
    });
    expect(moved.body.verification.status).toBe('PENDING');
    expect((await find(admin)).emailKind).toBe('different');
  });

  it.each([
    ['정보가 다르면', () => answer('02'), 400],
    ['휴업 중이면', () => answer('01', '02'), 400],
    ['폐업했으면', () => answer('01', '03'), 400],
    ['국세청이 멈췄으면', () => new Response('x', { status: 500 }), 503],
    ['모르는 응답이면', () => Response.json({ data: [] }), 503],
    ['JSON이 아니면', () => new Response('<html>'), 503],
  ])('%s 신청되지 않는다', async (_, next, status) => {
    reply = next;
    const company = await join('COMPANY');
    const res = await company.submit();
    expect(res.status).toBe(status);
    expect(res.text).not.toContain('serviceKey');
    expect(await company.state()).toBeNull();
  });

  it.each([
    { businessNumber: '1234567890' },
    { businessNumber: '123' },
    { officialName: ' ' },
    { representative: '' },
    { openedOn: '20200131' },
    { openedOn: '2020-02-31' },
    { status: 'APPROVED' },
  ])('틀린 값은 국세청에 묻지 않는다: %o', async (wrong) => {
    const company = await join('COMPANY');
    await company.submit(wrong).expect(400);
    expect(asked).toEqual([]);
  });

  it('인증하지 않은 이메일로는 신청할 수 없다', async () => {
    const company = await join('COMPANY');
    await company.submit({ workEmail: `ceo@${domain}` }).expect(403);
    expect(asked).toEqual([]);
  });

  it('동시에 신청해도 하나만 남는다', async () => {
    const company = await join('COMPANY');
    const results = await Promise.all([1, 2, 3].map(() => company.submit()));
    for (const { status } of results) expect([200, 409]).toContain(status);
    expect(
      await prisma.companyVerification.count({
        where: { businessNumber: number },
      }),
    ).toBe(1);
  });

  it('운영자가 아니면 신청을 보거나 처리할 수 없다', async () => {
    const company = await join('COMPANY');
    const candidate = await join('CANDIDATE');
    await company.submit().expect(200);
    const { id, submittedAt } =
      await prisma.companyVerification.findFirstOrThrow({
        where: { businessNumber: number },
      });
    const item = { id, submittedAt: submittedAt.toISOString() };
    for (const member of [company, candidate]) {
      await member.call('get', '/admin/company-verifications').expect(403);
      await review(member, item, { approve: true }).expect(403);
    }
    await request(app.getHttpServer())
      .get('/admin/company-verifications')
      .expect(401);
    await candidate.submit().expect(403);
    expect((await company.state()).status).toBe('PENDING');
  });

  it('가입할 때 스스로 운영자가 될 수 없다', async () => {
    await request(app.getHttpServer())
      .post('/auth/signup')
      .send({
        email: `x@${domain}`,
        password: 'long-password-1',
        role: 'CANDIDATE',
        isOver14: true,
        agreesToTerms: true,
        isAdmin: true,
      })
      .expect(400);
  });

  it('인증키가 없으면 개발 중에는 조회를 건너뛰고, 배포하면 받지 않는다', async () => {
    await app.close();
    await startApp('');
    const company = await join('COMPANY');
    const admin = await join('CANDIDATE', true);
    vi.stubEnv('NODE_ENV', 'production');
    await company.submit().expect(503);
    vi.stubEnv('NODE_ENV', 'test');
    await company.submit().expect(200);
    expect((await find(admin)).isTaxChecked).toBe(false);
    expect(asked).toEqual([]);
  });

  it('이메일과 홈페이지의 도메인을 비교한다', () => {
    const kind = (email: string, website: string | null) =>
      emailKind(email, website);
    expect(kind('a@bada.kr', 'https://www.bada.kr/about')).toBe('matches');
    expect(kind('a@mail.bada.kr', 'https://bada.kr')).toBe('matches');
    expect(kind('a@notbada.kr', 'https://bada.kr')).toBe('different');
    expect(kind('a@bada.kr', null)).toBe('different');
    expect(kind('a@gmail.com', 'https://gmail.com')).toBe('personal');
  });
});
