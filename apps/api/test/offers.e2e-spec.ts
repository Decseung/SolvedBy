import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type {
  UserRole,
  VerificationStatus,
} from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('오퍼', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const domain = `${randomUUID()}.example.com`;
  const secret = `secret@${domain}`;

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

  async function client(id: string, role: UserRole) {
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: id, role });
    return (method: 'get' | 'post' | 'put', path: string, body?: object) =>
      request(app.getHttpServer())
        [method](path)
        .set('Cookie', `access_token=${token}`)
        .send(body);
  }
  const account = (isVerified = true) => {
    const email = `${randomUUID()}@${domain}`;
    return {
      email,
      passwordHash: 'x',
      ...(isVerified && { verifiedEmails: { create: { email } } }),
    };
  };

  async function newCompany(
    name = '테스트 회사',
    isVerified = true,
    intro: string | null = '동네 가게를 돕는 서비스를 만들어요.',
    status: VerificationStatus | null = 'APPROVED',
  ) {
    const user = await prisma.user.create({
      data: {
        ...account(isVerified),
        role: 'COMPANY',
        company: {
          create: {
            name,
            intro,
            website: 'https://example.com',
            ...(status && {
              verification: {
                create: {
                  businessNumber: '0000000000',
                  officialName: name,
                  workEmail: `hr@${domain}`,
                  isTaxChecked: true,
                  status,
                },
              },
            }),
          },
        },
      },
    });
    return client(user.id, 'COMPANY');
  }
  async function newCandidate(isPublished = true) {
    const user = await prisma.user.create({
      data: {
        ...account(),
        role: 'CANDIDATE',
        candidate: {
          create: {
            displayName: '지원자',
            jobRole: 'SERVICE',
            headline: '동아리 첫 전시를 열었어요',
            skills: [],
            contactEmail: secret,
            isPublished,
          },
        },
      },
      include: { candidate: true },
    });
    return {
      call: await client(user.id, 'CANDIDATE'),
      cardId: user.candidate!.id,
    };
  }
  const offerTo = (candidateId: string) => ({
    candidateId,
    position: '고객지원 담당자',
    message: '해본 일을 보고 연락드립니다.',
    employmentType: 'FULL_TIME',
    workplace: '서울 성동구',
    salaryPeriod: 'YEAR',
    salaryMin: 32_000_000,
    salaryMax: 36_000_000,
    firstTasks: '문의 메일에 답하고 자주 묻는 질문을 정리해요.',
    onboarding: '첫 달은 옆자리 선배가 하루에 한 번 함께 봐요.',
    nextSteps: '30분쯤 온라인으로 이야기하고 결정해요.',
    team: '세 명이 함께 일해요.',
  });

  it('지원자는 근무 조건과 회사 소개를 함께 본다', async () => {
    const company = await newCompany('바다 커피');
    const { call, cardId } = await newCandidate();
    const { candidateId: _, ...content } = offerTo(cardId);
    const info = {
      name: '바다 커피',
      intro: '바다 근처에서 커피를 볶아요.',
      location: null,
      website: 'https://example.com',
    };
    await company('put', '/me/company', info).expect(200);
    const sent = await company('post', '/offers', offerTo(cardId)).expect(201);
    expect(sent.body).toMatchObject(content);

    const inbox = await call('get', '/offers/received').expect(200);
    expect(inbox.body.items[0]).toMatchObject(content);
    expect(inbox.body.items[0].company).toEqual({ ...info, isVerified: true });
    const answered = await call('put', `/offers/${sent.body.id}/response`, {
      accept: true,
    }).expect(200);
    expect(answered.body.company).toEqual({ ...info, isVerified: true });
  });

  it.each([null, 'PENDING', 'REJECTED'] as const)(
    '확인되지 않은 기업은 오퍼를 보낼 수 없다: %s',
    async (status) => {
      const company = await newCompany(
        '회사',
        true,
        '소개를 적었어요.',
        status,
      );
      const { cardId } = await newCandidate();
      const res = await company('post', '/offers', offerTo(cardId));
      expect(res.status).toBe(403);
      expect(res.body.message).toContain('기업 확인');
    },
  );

  it('확인이 풀린 기업의 오퍼에는 확인 표시가 사라진다', async () => {
    const company = await newCompany('바다 커피');
    const { call, cardId } = await newCandidate();
    await company('post', '/offers', offerTo(cardId)).expect(201);
    await company('put', '/me/company', {
      name: '다른 회사',
      intro: '바다 근처에서 커피를 볶아요.',
    }).expect(200);
    const { body } = await call('get', '/offers/received').expect(200);
    expect(body.items[0].company.isVerified).toBe(false);
  });

  it('회사 소개를 적지 않은 기업은 오퍼를 보낼 수 없다', async () => {
    const company = await newCompany('소개 없는 회사', true, null);
    const { cardId } = await newCandidate();
    await company('post', '/offers', offerTo(cardId)).expect(403);
  });

  it.each([
    { employmentType: undefined },
    { employmentType: 'FOREVER' },
    { workplace: '  ' },
    { salaryPeriod: undefined },
    { salaryMin: undefined },
    { salaryMin: 0 },
    { salaryMin: 3200.5 },
    { salaryMin: '32000000' },
    { salaryMin: 2_000_000_000 },
    { salaryMax: 31_000_000 },
    { firstTasks: undefined },
    { onboarding: '짧아요' },
    { nextSteps: ' '.repeat(20) },
  ])('근무 조건이 빠지거나 틀리면 보낼 수 없다: %o', async (wrong) => {
    const company = await newCompany();
    const { cardId } = await newCandidate();
    await company('post', '/offers', { ...offerTo(cardId), ...wrong }).expect(
      400,
    );
  });

  it('급여가 정해져 있으면 최대 금액을 비울 수 있다', async () => {
    const company = await newCompany();
    const { cardId } = await newCandidate();
    const { body } = await company('post', '/offers', {
      ...offerTo(cardId),
      salaryMax: null,
    }).expect(201);
    expect(body.salaryMax).toBeNull();
  });

  it('이메일을 인증하지 않은 기업은 오퍼를 보낼 수 없다', async () => {
    const company = await newCompany('미인증 회사', false);
    const { cardId } = await newCandidate();
    await company('post', '/offers', offerTo(cardId)).expect(403);
  });

  it('기업만 보낼 수 있고, 지원자만 받은 오퍼를 볼 수 있다', async () => {
    const company = await newCompany();
    const { call, cardId } = await newCandidate();
    await request(app.getHttpServer())
      .post('/offers')
      .send(offerTo(cardId))
      .expect(401);
    await call('post', '/offers', offerTo(cardId)).expect(403);
    await call('get', '/offers/sent').expect(403);
    await company('get', '/offers/received').expect(403);
  });

  it('수락하면 그 기업에만 연락처가 보인다', async () => {
    const chosen = await newCompany('선택된 회사');
    const other = await newCompany('다른 회사');
    const { call, cardId } = await newCandidate();
    const sent = await chosen('post', '/offers', offerTo(cardId)).expect(201);
    await other('post', '/offers', offerTo(cardId)).expect(201);

    const before = await chosen('get', '/offers/sent').expect(200);
    expect(sent.text + before.text).not.toContain(secret);

    const inbox = await call('get', '/offers/received').expect(200);
    expect(inbox.body.total).toBe(2);
    await call('put', `/offers/${sent.body.id}/response`, {
      accept: true,
    }).expect(200);

    const after = await chosen('get', '/offers/sent').expect(200);
    expect(after.body.items[0]).toMatchObject({
      status: 'ACCEPTED',
      contactEmail: secret,
    });
    const hidden = await other('get', '/offers/sent').expect(200);
    expect(hidden.text).not.toContain(secret);
  });

  it('거절하면 연락처가 보이지 않고 다시 보낼 수도 없다', async () => {
    const company = await newCompany();
    const { call, cardId } = await newCandidate();
    const { body } = await company('post', '/offers', offerTo(cardId));
    await call('put', `/offers/${body.id}/response`, { accept: false }).expect(
      200,
    );
    const sent = await company('get', '/offers/sent').expect(200);
    expect(sent.body.items[0].status).toBe('DECLINED');
    expect(sent.text).not.toContain(secret);
    await company('post', '/offers', offerTo(cardId)).expect(409);
  });

  it('같은 오퍼를 동시에 여러 번 보내도 하나만 만들어진다', async () => {
    const company = await newCompany();
    const { call, cardId } = await newCandidate();
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        company('post', '/offers', offerTo(cardId)),
      ),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409, 409, 409, 409,
    ]);
    expect((await call('get', '/offers/received')).body.total).toBe(1);
  });

  it('비공개 지원자에게는 보낼 수 없다', async () => {
    const company = await newCompany();
    const { cardId } = await newCandidate(false);
    await company('post', '/offers', offerTo(cardId)).expect(404);
  });

  it('남에게 온 오퍼에는 답할 수 없다', async () => {
    const company = await newCompany();
    const owner = await newCandidate();
    const stranger = await newCandidate();
    const { body } = await company('post', '/offers', offerTo(owner.cardId));
    await stranger
      .call('put', `/offers/${body.id}/response`, { accept: true })
      .expect(404);
    const inbox = await owner.call('get', '/offers/received');
    expect(inbox.body.items[0].status).toBe('PENDING');
  });

  it('수락과 거절이 동시에 와도 하나만 반영된다', async () => {
    const company = await newCompany();
    const { call, cardId } = await newCandidate();
    const { body } = await company('post', '/offers', offerTo(cardId));
    const path = `/offers/${body.id}/response`;
    const [yes, no] = await Promise.all([
      call('put', path, { accept: true }),
      call('put', path, { accept: false }),
    ]);
    expect([yes.status, no.status].sort((a, b) => a - b)).toEqual([200, 409]);
    const inbox = await call('get', '/offers/received');
    expect(inbox.body.items[0].status).toBe(
      yes.status === 200 ? 'ACCEPTED' : 'DECLINED',
    );
  });

  it('기한이 지난 오퍼는 수락할 수 없다', async () => {
    const company = await newCompany();
    const { call, cardId } = await newCandidate();
    const { body } = await company('post', '/offers', offerTo(cardId));
    await prisma.offer.update({
      where: { id: body.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await call('put', `/offers/${body.id}/response`, { accept: true }).expect(
      409,
    );
    const sent = await company('get', '/offers/sent').expect(200);
    expect(sent.body.items[0].status).toBe('EXPIRED');
    expect(sent.text).not.toContain(secret);
  });
});
