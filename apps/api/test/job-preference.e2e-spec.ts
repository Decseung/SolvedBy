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

describe('희망 조건', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const domain = `${randomUUID()}.example.com`;
  const wish = {
    employmentTypes: ['FULL_TIME', 'INTERN'],
    regions: ['서울', '재택'],
    salaryPeriod: 'YEAR',
    salaryMin: 33_330_000,
    startFrom: '비밀 시작일',
  };
  const empty = { employmentTypes: [], regions: [] };
  const mine = '/me/card/preference';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { email: { endsWith: domain } } });
    await app?.close();
  });

  async function client(id: string, role: UserRole) {
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: id, role });
    return (method: 'get' | 'put', path: string, body?: object) =>
      request(app.getHttpServer())
        [method](path)
        .set('Cookie', `access_token=${token}`)
        .send(body);
  }

  async function newCandidate(hasCard = true) {
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@${domain}`,
        role: 'CANDIDATE',
        ...(hasCard && {
          candidate: {
            create: {
              displayName: '지원자',
              jobRole: 'SERVICE',
              headline: '전시를 열었어요',
              skills: [],
              contactEmail: `me@${domain}`,
              isPublished: true,
            },
          },
        }),
      },
      include: { candidate: true },
    });
    return {
      call: await client(user.id, 'CANDIDATE'),
      cardId: user.candidate?.id ?? '',
    };
  }

  /** 오퍼를 이미 보낸 기업 */
  async function newOffer(candidateId: string) {
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@${domain}`,
        role: 'COMPANY',
        company: {
          create: {
            name: '바다',
            verification: {
              create: {
                businessNumber: '0000000000',
                officialName: '바다',
                workEmail: `hr@${domain}`,
                isTaxChecked: true,
                status: 'APPROVED',
              },
            },
            offers: {
              create: {
                candidateId,
                position: '상담',
                message: '함께 일하고 싶어요.',
                expiresAt: new Date(Date.now() + 86_400_000),
              },
            },
          },
        },
      },
      include: { company: { include: { offers: true } } },
    });
    const call = await client(user.id, 'COMPANY');
    return {
      call,
      companyId: user.company!.id,
      id: user.company!.offers[0].id,
      seen: async () =>
        (await call('get', '/offers/sent').expect(200)).body.items[0]
          .preference as unknown,
    };
  }

  it('적고, 고치고, 모두 비워서 지운다', async () => {
    const { call } = await newCandidate();
    const none = { preference: null, openedCount: 0 };
    expect((await call('get', mine).expect(200)).body).toEqual(none);
    const saved = await call('put', mine, wish).expect(200);
    expect(saved.body).toEqual({ preference: wish, openedCount: 0 });
    // 빠진 항목은 비운다.
    const less = await call('put', mine, { ...empty, regions: ['제주'] });
    expect(less.body.preference).toEqual({
      employmentTypes: [],
      regions: ['제주'],
      salaryPeriod: null,
      salaryMin: null,
      startFrom: null,
    });
    const cleared = await call('put', mine, { ...empty, startFrom: '  ' });
    expect(cleared.body).toEqual(none);
  });

  it.each([
    { regions: ['달'] },
    { regions: ['서울', '서울'] },
    { employmentTypes: ['OWNER'] },
    { salaryMin: null },
    { salaryPeriod: null },
    { salaryMin: 0 },
    { startFrom: '가'.repeat(51) },
  ])('틀린 값은 저장하지 않는다: %o', async (wrong) => {
    const { call } = await newCandidate();
    await call('put', mine, { ...wish, ...wrong }).expect(400);
  });

  it('카드가 없거나 기업이면 쓸 수 없다', async () => {
    const { call } = await newCandidate(false);
    await call('get', mine).expect(404);
    await call('put', mine, wish).expect(404);
    const { cardId } = await newCandidate();
    const offer = await newOffer(cardId);
    await offer.call('get', mine).expect(403);
    await offer.call('put', mine, wish).expect(403);
  });

  it('공개 카드에도, 열지 않은 기업에도 나오지 않는다', async () => {
    const { call, cardId } = await newCandidate();
    await call('put', mine, wish).expect(200);
    const offer = await newOffer(cardId);
    const received = await call('get', '/offers/received').expect(200);
    expect(received.body.preference).toEqual(wish);

    const hidden = async () => {
      const pages = await Promise.all([
        offer.call('get', `/candidates/${cardId}`).expect(200),
        offer.call('get', '/candidates').expect(200),
        offer.call('get', '/offers/sent').expect(200),
        offer.call('get', '/card-states'),
      ]);
      for (const { text } of pages) {
        expect(text).not.toContain('비밀 시작일');
        expect(text).not.toContain('33330000');
        // 열지 않은 조건이 있다는 것도 알리지 않는다.
        expect(text).not.toContain('preferenceOpenedAt');
        expect(text).not.toContain('isPreferenceOpen');
      }
      expect(await offer.seen()).toBeNull();
    };
    await hidden();
    const answer = await call('put', `/offers/${offer.id}/response`, {
      accept: true,
    }).expect(200);
    expect(answer.body.isPreferenceOpen).toBe(false);
    await hidden();
  });

  it('수락하면서 열면 그 기업만 본다', async () => {
    const { call, cardId } = await newCandidate();
    await call('put', mine, wish).expect(200);
    const chosen = await newOffer(cardId);
    const other = await newOffer(cardId);
    await call('put', `/offers/${other.id}/response`, { accept: true });
    const { body } = await call('put', `/offers/${chosen.id}/response`, {
      accept: true,
      openPreference: true,
    }).expect(200);
    expect(body.isPreferenceOpen).toBe(true);
    expect(body).not.toHaveProperty('preferenceOpenedAt');
    expect(await chosen.seen()).toEqual(wish);
    expect(await other.seen()).toBeNull();
    expect((await call('get', mine)).body.openedCount).toBe(1);
  });

  it('수락한 뒤에 열고 다시 닫는다', async () => {
    const { call, cardId } = await newCandidate();
    await call('put', mine, wish).expect(200);
    const offer = await newOffer(cardId);
    const path = `/offers/${offer.id}/preference`;
    await call('put', path, { isOpen: true }).expect(409);
    await call('put', `/offers/${offer.id}/response`, { accept: true });
    await call('put', path, { isOpen: true }).expect(200);
    expect(await offer.seen()).toEqual(wish);
    const closed = await call('put', path, { isOpen: false }).expect(200);
    expect(closed.body.isPreferenceOpen).toBe(false);
    expect(await offer.seen()).toBeNull();
  });

  it('남의 오퍼로는 열 수 없다', async () => {
    const owner = await newCandidate();
    const stranger = await newCandidate();
    await stranger.call('put', mine, wish).expect(200);
    const offer = await newOffer(owner.cardId);
    for (const isOpen of [true, false]) {
      await stranger
        .call('put', `/offers/${offer.id}/preference`, { isOpen })
        .expect(404);
    }
  });

  it('거절하면서 열거나, 적지 않은 조건을 열 수 없다', async () => {
    const { call, cardId } = await newCandidate();
    const offer = await newOffer(cardId);
    const path = `/offers/${offer.id}/response`;
    await call('put', path, { accept: true, openPreference: true }).expect(409);
    await call('put', mine, wish).expect(200);
    await call('put', path, { accept: false, openPreference: true }).expect(
      400,
    );
    // 실패한 답은 저장되지 않는다.
    const { body } = await call('get', '/offers/received');
    expect(body.items[0].status).toBe('PENDING');
  });

  it('모두 지우고 새로 적은 조건은 저절로 열리지 않는다', async () => {
    const { call, cardId } = await newCandidate();
    await call('put', mine, wish).expect(200);
    const offer = await newOffer(cardId);
    await call('put', `/offers/${offer.id}/response`, {
      accept: true,
      openPreference: true,
    }).expect(200);
    await call('put', mine, empty).expect(200);
    await call('put', mine, wish).expect(200);
    expect(await offer.seen()).toBeNull();
  });

  it('확인이 취소된 기업에는 새로 열 수 없고, 내린 오퍼에는 보이지 않는다', async () => {
    const { call, cardId } = await newCandidate();
    await call('put', mine, wish).expect(200);
    const offer = await newOffer(cardId);
    const path = `/offers/${offer.id}/preference`;
    await call('put', `/offers/${offer.id}/response`, { accept: true });
    const setStatus = (status: 'APPROVED' | 'REJECTED') =>
      prisma.companyVerification.update({
        where: { companyId: offer.companyId },
        data: { status },
      });
    await setStatus('REJECTED');
    await call('put', path, { isOpen: true }).expect(409);
    await setStatus('APPROVED');
    await call('put', path, { isOpen: true }).expect(200);
    await prisma.offer.update({
      where: { id: offer.id },
      data: { removedAt: new Date(), removedReason: '이유' },
    });
    expect(await offer.seen()).toBeNull();
  });
});
