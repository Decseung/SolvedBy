import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { OfferStatus, UserRole } from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('카드 저장과 오퍼 상태', () => {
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

  async function client(id: string, role: UserRole) {
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: id, role });
    return (method: 'get' | 'put' | 'delete', path: string) =>
      request(app.getHttpServer())
        [method](path)
        .set('Cookie', `access_token=${token}`);
  }
  async function newCompany() {
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@${domain}`,
        role: 'COMPANY',
        company: { create: { name: '바다 커피' } },
      },
      include: { company: true },
    });
    return { id: user.company!.id, call: await client(user.id, 'COMPANY') };
  }
  async function newCard(isPublished = true) {
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@${domain}`,
        role: 'CANDIDATE',
        candidate: {
          create: {
            displayName: '지원자',
            jobRole: 'SERVICE',
            headline: '첫 전시를 열었어요',
            skills: [],
            contactEmail: `secret-${randomUUID()}@${domain}`,
            isPublished,
          },
        },
      },
      include: { candidate: true },
    });
    const { id, contactEmail } = user.candidate!;
    return { id, contactEmail, userId: user.id };
  }
  const offer = (
    companyId: string,
    candidateId: string,
    status: OfferStatus,
    { days = 1, respondedAt }: { days?: number; respondedAt?: Date } = {},
  ) =>
    prisma.offer.create({
      data: {
        companyId,
        candidateId,
        position: '매장 담당',
        message: '제안 내용입니다.',
        status,
        respondedAt,
        expiresAt: new Date(Date.now() + days * 86_400_000),
      },
    });
  type Call = Awaited<ReturnType<typeof client>>;
  const savedIds = async (call: Call) => {
    const { body } = await call('get', '/me/company/saved-cards').expect(200);
    expect(body.total).toBe(body.items.length);
    return body.items.map((item: { id: string }) => item.id);
  };

  it('저장한 카드를 최근 것부터 보고 뺄 수 있다', async () => {
    const { call } = await newCompany();
    const [a, b] = [await newCard(), await newCard()];
    for (const { id } of [a, b, a]) {
      await call('put', `/me/company/saved-cards/${id}`).expect(204);
    }
    const { body, text } = await call('get', '/me/company/saved-cards');
    expect(body.items[0]).toMatchObject({
      id: b.id,
      excerpt: null,
      cover: null,
    });
    expect(text).not.toContain('secret-');
    expect(await savedIds(call)).toEqual([b.id, a.id]);
    expect(await savedIds((await newCompany()).call)).toEqual([]);

    await call('delete', `/me/company/saved-cards/${b.id}`).expect(204);
    await call('delete', `/me/company/saved-cards/${b.id}`).expect(204);
    expect(await savedIds(call)).toEqual([a.id]);
  });

  it('비공개 카드는 저장할 수 없고, 비공개로 바뀌면 목록에서 숨긴다', async () => {
    const { call } = await newCompany();
    const hidden = await newCard(false);
    await call('put', `/me/company/saved-cards/${hidden.id}`).expect(404);
    await call('put', `/me/company/saved-cards/${randomUUID()}`).expect(404);

    const card = await newCard();
    await call('put', `/me/company/saved-cards/${card.id}`).expect(204);
    const publish = (isPublished: boolean) =>
      prisma.candidate.update({
        where: { id: card.id },
        data: { isPublished },
      });
    await publish(false);
    expect(await savedIds(call)).toEqual([]);
    await publish(true);
    expect(await savedIds(call)).toEqual([card.id]);
  });

  it('카드마다 저장과 오퍼 상태를 알려주고, 수락한 사람의 연락처만 준다', async () => {
    const { id, call } = await newCompany();
    const other = await newCompany();
    const cards = await Promise.all([1, 2, 3, 4].map(() => newCard()));
    const [accepted, waiting, expired, untouched] = cards;
    await offer(id, accepted.id, 'ACCEPTED');
    await offer(id, waiting.id, 'PENDING');
    await offer(id, expired.id, 'PENDING', { days: -1 });
    await offer(other.id, untouched.id, 'ACCEPTED');
    await offer(other.id, waiting.id, 'ACCEPTED');
    await call('put', `/me/company/saved-cards/${waiting.id}`).expect(204);

    const ids = cards.map((card) => card.id).join(',');
    const { body } = await call(
      'get',
      `/me/company/card-states?ids=${ids}`,
    ).expect(200);
    expect(body).toMatchObject([
      {
        candidateId: accepted.id,
        isSaved: false,
        offer: { status: 'ACCEPTED', contactEmail: accepted.contactEmail },
      },
      {
        candidateId: waiting.id,
        isSaved: true,
        offer: { status: 'PENDING', contactEmail: null },
      },
      {
        candidateId: expired.id,
        isSaved: false,
        offer: { status: 'EXPIRED', contactEmail: null },
      },
    ]);
    expect(body).toHaveLength(3);
  });

  it('보낸 오퍼를 묶음으로 나누고 방금 수락한 사람부터 보여준다', async () => {
    const { id, call } = await newCompany();
    const cards = await Promise.all([1, 2, 3, 4, 5].map(() => newCard()));
    const [early, late, waiting, declined, expired] = cards.map((c) => c.id);
    await offer(id, late, 'ACCEPTED', { respondedAt: new Date() });
    await offer(id, early, 'ACCEPTED', { respondedAt: new Date(0) });
    await offer(id, waiting, 'PENDING');
    await offer(id, declined, 'DECLINED');
    await offer(id, expired, 'PENDING', { days: -1 });
    const find = async (group: string) => {
      const { body } = await call('get', `/offers/sent?group=${group}`);
      expect(body.counts).toEqual({ ACCEPTED: 2, WAITING: 1, CLOSED: 2 });
      expect(body.total).toBe(body.items.length);
      return body.items.map(
        (item: { candidate: { id: string } }) => item.candidate.id,
      );
    };
    expect(await find('ACCEPTED')).toEqual([late, early]);
    expect(await find('WAITING')).toEqual([waiting]);
    expect(await find('CLOSED')).toEqual([expired, declined]);
    const all = await call('get', '/offers/sent').expect(200);
    expect(all.body.total).toBe(5);
    await call('get', '/offers/sent?group=OPEN').expect(400);
  });

  it('기업만 쓸 수 있고, 틀린 id는 받지 않는다', async () => {
    const { call } = await newCompany();
    const card = await newCard();
    const candidate = await client(card.userId, 'CANDIDATE');
    const save = `/me/company/saved-cards/${card.id}`;
    await candidate('put', save).expect(403);
    await candidate('get', '/me/company/saved-cards').expect(403);
    await candidate('get', `/me/company/card-states?ids=${card.id}`).expect(
      403,
    );
    await request(app.getHttpServer()).put(save).expect(401);
    const many = Array.from({ length: 51 }, () => randomUUID()).join(',');
    for (const query of ['', '?ids=', '?ids=abc', `?ids=${many}`]) {
      await call('get', `/me/company/card-states${query}`).expect(400);
    }
  });

  it('지원자나 기업이 탈퇴하면 저장 기록도 지워진다', async () => {
    const { id, call } = await newCompany();
    const [a, b] = [await newCard(), await newCard()];
    for (const card of [a, b]) {
      await call('put', `/me/company/saved-cards/${card.id}`).expect(204);
    }
    await prisma.user.delete({ where: { id: a.userId } });
    expect(await savedIds(call)).toEqual([b.id]);
    await prisma.company.delete({ where: { id } });
    expect(await prisma.savedCard.count({ where: { companyId: id } })).toBe(0);
  });
});
