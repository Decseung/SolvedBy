import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import { PhotoFiles } from '../src/photos/photo-files.js';
import { PhotosService } from '../src/photos/photos.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { bodyOf } from './case-body.js';

describe('카드 사진', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let photos: PhotosService;
  let files: PhotoFiles;
  let domain: string;
  let image: Buffer;

  beforeAll(async () => {
    // 옆으로 누운 채 찍은 시각을 담은 사진. 바로 세우면 세로가 길다.
    image = await sharp({
      create: { width: 3000, height: 1500, channels: 3, background: '#0c5b45' },
    })
      .withExif({ IFD0: { Copyright: 'secret-place' } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
  });

  beforeEach(async () => {
    domain = `${randomUUID()}.example.com`;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    photos = app.get(PhotosService, { strict: false });
    files = app.get(PhotoFiles, { strict: false });
  });

  afterEach(async () => {
    await prisma?.user.deleteMany({ where: { email: { endsWith: domain } } });
    await photos?.cleanUp();
    await app?.close();
  });

  async function member({ isPublished = false, isAdmin = false } = {}) {
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@${domain}`,
        role: 'CANDIDATE',
        isAdmin,
        candidate: {
          create: {
            displayName: '하늘',
            jobRole: 'SERVICE',
            headline: '첫 전시를 열었어요',
            skills: [],
            contactEmail: `me@${domain}`,
            isPublished,
          },
        },
      },
      include: { candidate: true },
    });
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: user.id, role: user.role });
    const cookie = `access_token=${token}`;
    const call = (
      method: 'get' | 'put' | 'post' | 'delete',
      path: string,
      body?: object,
    ) =>
      request(app.getHttpServer())
        [method](path)
        .set('Cookie', cookie)
        .send(body);
    return {
      id: user.id,
      cardId: user.candidate!.id,
      call,
      upload: (file = image, name = 'photo.jpg') =>
        request(app.getHttpServer())
          .post('/me/card/photos')
          .set('Cookie', cookie)
          .attach('file', file, name),
    };
  }
  type Member = Awaited<ReturnType<typeof member>>;
  const newPhoto = async (me: Member) =>
    (await me.upload().expect(201)).body.id as string;
  const withPhotos = (...ids: string[]) => ({
    title: '전시',
    body: {
      type: 'doc',
      content: [
        ...bodyOf('이렇게 걸었어요.').content,
        ...ids.map((id) => ({ type: 'photo', attrs: { id, caption: '벽' } })),
      ],
    },
  });
  const guest = (path: string) => request(app.getHttpServer()).get(path);

  it('사진을 바로 세워 줄이고, 숨은 정보를 지운다', async () => {
    const me = await member();
    const { body } = await me.upload().expect(201);
    expect(body).toEqual({
      id: expect.any(String),
      width: 1000,
      height: 2000,
    });
    for (const [size, height] of [
      ['small', 800],
      ['large', 2000],
    ] as const) {
      const res = await me
        .call('get', `/me/card/photos/${body.id}/${size}`)
        .expect(200);
      expect(res.headers['content-type']).toBe('image/webp');
      const file = res.body as Buffer;
      const info = await sharp(file).metadata();
      expect(info).toMatchObject({ format: 'webp', height });
      expect(info.exif).toBeUndefined();
      expect(file.includes('secret-place')).toBe(false);
    }
    await me.call('get', `/me/card/photos/${body.id}/original`).expect(400);
  });

  it('사진이 아닌 파일과 너무 큰 파일은 받지 않는다', async () => {
    const me = await member();
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>';
    await me.upload(Buffer.from(svg), 'photo.jpg').expect(400);
    await me.upload(Buffer.from('글'), 'photo.png').expect(400);
    await me.upload(Buffer.alloc(10 * 1024 * 1024 + 1)).expect(413);
    await me.call('post', '/me/card/photos').expect(400);
    expect(
      await prisma.cardPhoto.count({ where: { candidateId: me.cardId } }),
    ).toBe(0);
  });

  it('글에 넣은 사진만 공개되고, 비공개로 바꾸거나 내리면 보이지 않는다', async () => {
    const me = await member({ isPublished: true });
    const [other, admin] = await Promise.all([
      member(),
      member({ isAdmin: true }),
    ]);
    const id = await newPhoto(me);
    const path = `/photos/${id}/small`;
    await guest(path).expect(404);
    await other.call('get', `/me/card/photos/${id}/small`).expect(404);
    await other.call('get', `/admin/photos/${id}/small`).expect(403);

    await me.call('post', '/me/card/cases', withPhotos(id)).expect(201);
    await guest(path).expect(200);
    const { body } = await guest(`/candidates/${me.cardId}`).expect(200);
    expect(body.cases[0].body.content.at(-1)).toEqual({
      type: 'photo',
      attrs: { id, caption: '벽', width: 1000, height: 2000 },
    });

    await admin
      .call('put', `/admin/cards/${me.cardId}/removal`, { reason: '이유' })
      .expect(204);
    await guest(path).expect(404);
    await me.call('get', `/me/card/photos/${id}/small`).expect(200);
    await admin.call('get', `/admin/photos/${id}/small`).expect(200);
  });

  it('글의 첫 사진이 목록의 대표 사진이 된다', async () => {
    const me = await member({ isPublished: true });
    const first = await newPhoto(me);
    const second = await newPhoto(me);
    const coverOf = async () => {
      const company = await prisma.user.create({
        data: {
          email: `${randomUUID()}@${domain}`,
          role: 'COMPANY',
          company: {
            create: {
              name: '바다 커피',
              savedCards: { create: { candidateId: me.cardId } },
            },
          },
        },
      });
      const token = await app
        .get(JwtService, { strict: false })
        .signAsync({ sub: company.id, role: 'COMPANY' });
      const { body } = await guest('/me/company/saved-cards')
        .set('Cookie', `access_token=${token}`)
        .expect(200);
      return body.items[0];
    };
    const { body } = await me
      .call('post', '/me/card/cases', withPhotos(first, second))
      .expect(201);
    expect(await coverOf()).toMatchObject({
      excerpt: '이렇게 걸었어요.',
      cover: { id: first, width: 1000, height: 2000 },
    });
    await me
      .call(
        'put',
        `/me/card/cases/${body.cases[0].id}`,
        withPhotos(second, first),
      )
      .expect(200);
    expect((await coverOf()).cover.id).toBe(second);
  });

  it('남의 사진, 다른 경험의 사진, 같은 사진 두 번은 넣을 수 없다', async () => {
    const [me, other] = await Promise.all([member(), member()]);
    const mine = await newPhoto(me);
    const theirs = await newPhoto(other);
    const add = (...ids: string[]) =>
      me.call('post', '/me/card/cases', withPhotos(...ids));
    await add(theirs).expect(400);
    await add(randomUUID()).expect(400);
    await add(mine, mine).expect(400);
    // 실패하면 경험도 남지 않는다.
    expect((await me.call('get', '/me/card')).body.cases).toEqual([]);
    await add(mine).expect(201);
    await add(mine).expect(400);
  });

  it('글에서 뺀 사진, 지운 경험, 탈퇴한 회원의 사진은 파일까지 지운다', async () => {
    const me = await member();
    const [dropped, kept, inOther] = [
      await newPhoto(me),
      await newPhoto(me),
      await newPhoto(me),
    ];
    const { body } = await me
      .call('post', '/me/card/cases', withPhotos(dropped, kept))
      .expect(201);
    const added = await me
      .call('post', '/me/card/cases', withPhotos(inOther))
      .expect(201);
    const exists = async (id: string) => {
      await photos.cleanUp();
      return (await files.read(id, 'large')) !== null;
    };
    expect(await exists(dropped)).toBe(true);

    await me
      .call('put', `/me/card/cases/${body.cases[0].id}`, withPhotos(kept))
      .expect(200);
    expect(await exists(dropped)).toBe(false);
    await me
      .call('delete', `/me/card/cases/${added.body.cases[1].id}`)
      .expect(200);
    expect(await exists(inOther)).toBe(false);
    expect(await exists(kept)).toBe(true);
    await prisma.user.delete({ where: { id: me.id } });
    expect(await exists(kept)).toBe(false);
  });

  it('올리기만 하고 쓰지 않은 사진은 7일 뒤에 지운다', async () => {
    const me = await member();
    const [old, recent, used] = [
      await newPhoto(me),
      await newPhoto(me),
      await newPhoto(me),
    ];
    await me.call('post', '/me/card/cases', withPhotos(used)).expect(201);
    await prisma.cardPhoto.updateMany({
      where: { id: { in: [old, used] } },
      data: { createdAt: new Date(Date.now() - 8 * 86_400_000) },
    });
    await photos.cleanUp();
    await me.call('get', `/me/card/photos/${old}/small`).expect(404);
    await me.call('get', `/me/card/photos/${recent}/small`).expect(200);
    await me.call('get', `/me/card/photos/${used}/small`).expect(200);
  });

  it('카드가 없거나 지원자가 아니면 올릴 수 없다', async () => {
    const me = await member();
    await prisma.candidate.delete({ where: { id: me.cardId } });
    await me.upload().expect(404);
    await request(app.getHttpServer())
      .post('/me/card/photos')
      .attach('file', image, 'a.jpg')
      .expect(401);
  });
});
