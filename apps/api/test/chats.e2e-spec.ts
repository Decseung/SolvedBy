import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { WebSocket } from 'ws';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import { ChatMailsService } from '../src/chats/chat-mails.service.js';
import { CoffeeChatMailsService } from '../src/chats/coffee-chat-mails.service.js';
import type { UserRole } from '../src/generated/prisma/enums.js';
import { type Mail, MailSender } from '../src/mail/mail-sender.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('대화', () => {
  let app: INestApplication<Server>;
  let prisma: PrismaService;
  let url: string;
  const domain = `${randomUUID()}.example.com`;
  const mails: Mail[] = [];
  let mailFails = false;
  const sockets: WebSocket[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailSender)
      .useValue({
        isEnabled: false,
        send: (mail: Mail) => {
          if (mailFails) return Promise.reject(new Error('고장'));
          mails.push(mail);
          return Promise.resolve();
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    url = `ws://127.0.0.1:${port}/realtime`;
    prisma = app.get(PrismaService);
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.terminate();
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { email: { endsWith: domain } } });
    await app?.close();
  });

  async function client(id: string, role: UserRole) {
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: id, role });
    const call = (
      method: 'get' | 'put' | 'post',
      path: string,
      body?: object,
    ) =>
      request(app.getHttpServer())
        [method](path)
        .set('Cookie', `access_token=${token}`)
        .send(body);
    return {
      id,
      call,
      say: (chatId: string, text: string, clientId: string = randomUUID()) =>
        call('post', `/chats/${chatId}/messages`, { text, clientId }),
    };
  }

  const account = (role: UserRole, isVerified = true) => {
    const email = `${randomUUID()}@${domain}`;
    return {
      email,
      role,
      ...(isVerified && { verifiedEmails: { create: { email } } }),
    };
  };

  /** 오퍼를 주고받은 지원자와 기업 */
  async function newChat(
    offer: {
      status?: 'PENDING' | 'ACCEPTED' | 'DECLINED';
      expiresAt?: Date;
      removedAt?: Date;
    } = {},
    isVerified = true,
  ) {
    const login = account('CANDIDATE', isVerified);
    const candidate = await prisma.user.create({
      data: {
        ...login,
        candidate: {
          create: {
            displayName: '민서',
            jobRole: 'SERVICE',
            headline: '전시를 열었어요',
            skills: [],
            contactEmail: login.email,
            isPublished: true,
          },
        },
      },
      include: { candidate: true },
    });
    const company = await prisma.user.create({
      data: {
        ...account('COMPANY'),
        company: {
          create: {
            name: '바다 상점',
            verification: {
              create: {
                businessNumber: '0000000000',
                officialName: '바다 상점',
                workEmail: `hr@${domain}`,
                isTaxChecked: true,
                status: 'APPROVED',
              },
            },
            offers: {
              create: {
                candidateId: candidate.candidate!.id,
                position: '상담',
                message: '함께 일하고 싶어요.',
                expiresAt: new Date(Date.now() + 86_400_000),
                ...offer,
              },
            },
          },
        },
      },
      include: { company: { include: { offers: true } } },
    });
    return {
      id: company.company!.offers[0].id,
      companyId: company.company!.id,
      candidateEmail: login.email,
      companyEmail: company.email!,
      me: await client(candidate.id, 'CANDIDATE'),
      hr: await client(company.id, 'COMPANY'),
    };
  }
  type Member = Awaited<ReturnType<typeof client>>;

  /** 실시간 연결을 열고, 온 소식을 차례로 꺼내 볼 수 있게 한다. */
  async function connect(
    member: Member,
    options: { origin?: string; ticket?: string } = {},
  ) {
    const ticket =
      options.ticket ??
      ((await member.call('post', '/realtime/ticket').expect(201)).body
        .ticket as string);
    const socket = new WebSocket(url, {
      origin: options.origin ?? process.env.WEB_ORIGIN,
    });
    sockets.push(socket);
    const events: Record<string, unknown>[] = [];
    socket.on('message', (data: Buffer) =>
      events.push(JSON.parse(data.toString()) as Record<string, unknown>),
    );
    const closed = once(socket, 'close').then(([code]) => code as number);
    await once(socket, 'open');
    socket.send(ticket);
    const next = async () => {
      await vi.waitFor(() => expect(events.length).toBeGreaterThan(0), 3000);
      return events.shift();
    };
    return { socket, events, next, closed };
  }

  it('지원자가 먼저 말을 걸어야 기업이 답할 수 있다', async () => {
    const { id, me, hr } = await newChat();
    const waiting = await hr.call('get', `/chats/${id}`).expect(200);
    expect(waiting.body.blocked).toBe('CANDIDATE_FIRST');
    await hr.say(id, '안녕하세요').expect(409);

    const sent = await me.say(id, '  출근은 몇 시예요?  ').expect(201);
    expect(sent.body).toMatchObject({
      number: 1,
      sender: 'CANDIDATE',
      text: '출근은 몇 시예요?',
    });
    await hr.say(id, '10시예요.').expect(201);
    const { body } = await me.call('get', `/chats/${id}/messages`);
    expect(body.items.map((m: { text: string }) => m.text)).toEqual([
      '출근은 몇 시예요?',
      '10시예요.',
    ]);
    expect(body.hasMore).toBe(false);
  });

  it('수락한 뒤에는 기업이 먼저 말할 수 있다', async () => {
    const { id, hr } = await newChat({ status: 'ACCEPTED' });
    await hr.say(id, '언제 만날까요?').expect(201);
  });

  it.each([
    ['거절한 오퍼', { status: 'DECLINED' as const }, 409, 'DECLINED'],
    ['기한이 지난 오퍼', { expiresAt: new Date(0) }, 409, 'EXPIRED'],
    ['내린 오퍼', { removedAt: new Date() }, 404, null],
  ])('%s에는 보낼 수 없다', async (_, offer, status, blocked) => {
    const { id, me, hr } = await newChat(offer);
    await me.say(id, '안녕하세요').expect(status);
    await hr.say(id, '안녕하세요').expect(status);
    const { body } = await me.call('get', `/chats/${id}`);
    expect(body.blocked ?? null).toBe(blocked);
  });

  it('확인이 취소된 기업이나 정지된 회원과는 대화할 수 없다', async () => {
    const { id, me, hr, companyId } = await newChat({ status: 'ACCEPTED' });
    await prisma.companyVerification.update({
      where: { companyId },
      data: { status: 'REJECTED' },
    });
    await me.say(id, '안녕하세요').expect(409);
    await prisma.companyVerification.update({
      where: { companyId },
      data: { status: 'APPROVED' },
    });
    await prisma.user.update({
      where: { id: me.id },
      data: { suspendedAt: new Date() },
    });
    const { body } = await hr.call('get', `/chats/${id}`).expect(200);
    // 상대가 정지됐다는 사실은 알리지 않는다.
    expect(body.blocked).toBe('UNAVAILABLE');
    expect(JSON.stringify(body)).not.toContain('suspended');
  });

  it('다른 사람은 대화를 읽거나 쓸 수 없다', async () => {
    const { id, me } = await newChat();
    await me.say(id, '비밀이에요').expect(201);
    const other = await newChat();
    for (const stranger of [other.me, other.hr]) {
      await stranger.call('get', `/chats/${id}`).expect(404);
      await stranger.call('get', `/chats/${id}/messages`).expect(404);
      await stranger.say(id, '끼어들기').expect(404);
      await stranger
        .call('put', `/chats/${id}/read`, { number: 1 })
        .expect(404);
      await stranger
        .call('put', `/chats/${id}/closed`, { isClosed: true })
        .expect(404);
    }
    await request(app.getHttpServer()).get(`/chats/${id}`).expect(401);
  });

  it.each([{ text: '   ' }, { text: '가'.repeat(2001) }, { clientId: 'x' }])(
    '틀린 메시지는 받지 않는다 %#',
    async (wrong) => {
      const { id, me } = await newChat();
      await me
        .call('post', `/chats/${id}/messages`, {
          text: '안녕하세요',
          clientId: randomUUID(),
          ...wrong,
        })
        .expect(400);
    },
  );

  it('같은 메시지를 다시 보내도 한 번만 저장한다', async () => {
    const { id, me } = await newChat();
    const clientId = randomUUID();
    const answers = await Promise.all(
      [1, 2, 3].map(() => me.say(id, '한 번만', clientId)),
    );
    expect(answers.map(({ body }) => body.number)).toEqual([1, 1, 1]);
    expect((await me.call('get', `/chats/${id}`)).body.messageCount).toBe(1);
  });

  it('동시에 보내도 번호가 겹치거나 비지 않는다', async () => {
    const { id, me, hr } = await newChat({ status: 'ACCEPTED' });
    const sent = await Promise.all(
      Array.from({ length: 12 }, (_, i) => (i % 2 ? me : hr).say(id, `${i}`)),
    );
    expect(sent.map(({ body }) => body.number).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 12 }, (_, i) => i + 1),
    );
  });

  it('지난 대화를 나눠 가져오고, 놓친 메시지만 이어서 가져온다', async () => {
    const { id, me } = await newChat();
    await prisma.chatMessage.createMany({
      data: Array.from({ length: 120 }, (_, i) => ({
        offerId: id,
        number: i + 1,
        sender: 'CANDIDATE' as const,
        text: `${i + 1}`,
        clientId: randomUUID(),
      })),
    });
    const numbers = async (query: string) => {
      const { body } = await me
        .call('get', `/chats/${id}/messages${query}`)
        .expect(200);
      const items = body.items as { number: number }[];
      return [items[0].number, items.at(-1)!.number, body.hasMore];
    };
    expect(await numbers('')).toEqual([71, 120, true]);
    expect(await numbers('?before=71')).toEqual([21, 70, true]);
    expect(await numbers('?before=21')).toEqual([1, 20, false]);
    expect(await numbers('?after=0')).toEqual([1, 50, true]);
    expect(await numbers('?after=115')).toEqual([116, 120, false]);
    await me.call('get', `/chats/${id}/messages?after=-1`).expect(400);
  });

  it('읽지 않은 수를 세고, 읽은 자리는 뒤로 가지 않는다', async () => {
    const { id, me, hr } = await newChat();
    await me.say(id, '하나');
    await me.say(id, '둘');
    const list = await hr.call('get', '/chats').expect(200);
    expect(list.body.items).toMatchObject([
      { id, name: '민서', unread: 2, lastMessage: { text: '둘' } },
    ]);
    const unread = async (member: Member) =>
      (await member.call('get', '/chats/unread')).body.count as number;
    expect(await unread(hr)).toBe(1);
    expect(await unread(me)).toBe(0);
    // 아직 오지 않은 번호까지 읽었다고 해도 마지막 메시지까지만 적는다.
    await hr.call('put', `/chats/${id}/read`, { number: 99 }).expect(204);
    await hr.call('put', `/chats/${id}/read`, { number: 1 }).expect(204);
    expect(await unread(hr)).toBe(0);
    expect((await me.call('get', `/chats/${id}`)).body.otherRead).toBe(2);
    await me.say(id, '셋');
    expect(await unread(hr)).toBe(1);
  });

  it('끝낸 대화는 끝낸 사람만 다시 열 수 있다', async () => {
    const { id, me, hr } = await newChat({ status: 'ACCEPTED' });
    const path = `/chats/${id}/closed`;
    const closed = await me.call('put', path, { isClosed: true }).expect(200);
    expect(closed.body.blocked).toBe('CLOSED_BY_ME');
    await hr.say(id, '여보세요').expect(409);
    await hr.call('put', path, { isClosed: false }).expect(409);
    await hr.call('put', path, { isClosed: true }).expect(200);
    await me.call('put', path, { isClosed: false }).expect(200);
    await hr.say(id, '다시 안녕하세요').expect(201);
  });

  it('보내고, 읽고, 답한 것이 상대 화면에 바로 간다', async () => {
    const { id, me, hr } = await newChat();
    const stranger = await newChat();
    const [mine, theirs, other] = await Promise.all([
      connect(me),
      connect(hr),
      connect(stranger.me),
    ]);
    for (const line of [mine, theirs, other]) {
      expect(await line.next()).toEqual({ type: 'ready' });
    }
    const { body } = await me.say(id, '안녕하세요');
    const event = { type: 'message', chatId: id, message: body };
    expect(await theirs.next()).toEqual(event);
    // 내가 열어 둔 다른 탭에도 보인다.
    expect(await mine.next()).toEqual(event);
    await hr.call('put', `/chats/${id}/read`, { number: 1 });
    expect(await mine.next()).toEqual({
      type: 'read',
      chatId: id,
      reader: 'COMPANY',
      number: 1,
    });
    await theirs.next();
    await me
      .call('put', `/offers/${id}/response`, { accept: true })
      .expect(200);
    expect(await theirs.next()).toEqual({ type: 'changed', chatId: id });
    expect(other.events).toEqual([]);
  });

  it('입장권이 틀리거나 다른 사이트에서 연결하면 끊는다', async () => {
    const { me } = await newChat();
    const access = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: me.id, role: 'CANDIDATE' });
    // 로그인 토큰은 입장권으로 쓸 수 없다.
    for (const ticket of ['아무 말', access]) {
      expect(await (await connect(me, { ticket })).closed).toBe(4401);
    }
    const evil = await connect(me, { origin: 'https://evil.example' });
    expect(await evil.closed).toBe(4401);
    // 입장권도 로그인 토큰으로 쓸 수 없다.
    const { body } = await me.call('post', '/realtime/ticket');
    await request(app.getHttpServer())
      .get('/chats')
      .set('Cookie', `access_token=${body.ticket}`)
      .expect(401);
    await request(app.getHttpServer()).post('/realtime/ticket').expect(401);
  });

  it('입장권을 받은 뒤 정지된 사람은 연결할 수 없다', async () => {
    const { me } = await newChat();
    const { body } = await me.call('post', '/realtime/ticket');
    await prisma.user.update({
      where: { id: me.id },
      data: { suspendedAt: new Date() },
    });
    const line = await connect(me, { ticket: body.ticket as string });
    expect(await line.closed).toBe(4401);
  });

  describe('커피챗', () => {
    const inDays = (days: number) => {
      const date = new Date(Date.now() + days * 86_400_000);
      date.setUTCSeconds(0, 0);
      return date.toISOString();
    };
    const ask = (member: Member, chatId: string, body: object = {}) =>
      member.call('post', `/chats/${chatId}/coffee-chats`, {
        mode: 'ONLINE',
        slots: [inDays(2), inDays(1)],
        clientId: randomUUID(),
        ...body,
      });
    const answer = (
      member: Member,
      chatId: string,
      coffeeId: string,
      body: object,
    ) => member.call('put', `/chats/${chatId}/coffee-chats/${coffeeId}`, body);
    const accepted = () => newChat({ status: 'ACCEPTED' });
    const lastText = async (member: Member, id: string) =>
      (await member.call('get', `/chats/${id}/messages`)).body.items.at(-1)
        .text as string;

    it('요청하면 상대가 시간을 하나 골라 정한다', async () => {
      const { id, me, hr } = await accepted();
      const sent = await ask(hr, id, {
        mode: 'IN_PERSON',
        place: '  성수역 앞 카페 ',
      }).expect(201);
      expect(sent.body.coffeeChat).toMatchObject({
        isMine: true,
        status: 'PENDING',
        place: '성수역 앞 카페',
        slots: [inDays(1), inDays(2)],
      });
      const { body } = await me.call('get', `/chats/${id}`);
      expect(body).toMatchObject({ unread: 1, coffeeChat: { isMine: false } });
      expect(await lastText(me, id)).toContain('만나서 · 성수역 앞 카페');

      const coffeeId = body.coffeeChat.id as string;
      await answer(me, id, coffeeId, {
        action: 'ACCEPT',
        slot: inDays(5),
      }).expect(409);
      await answer(me, id, coffeeId, { action: 'ACCEPT' }).expect(400);
      const picked = await answer(me, id, coffeeId, {
        action: 'ACCEPT',
        slot: inDays(2),
      }).expect(200);
      expect(picked.body.coffeeChat).toMatchObject({
        status: 'ACCEPTED',
        pickedAt: inDays(2),
      });
      expect(await lastText(hr, id)).toContain('커피챗 시간을 정했어요.');
      // 이미 답했으면 거절로 바꿀 수 없다. 못 가게 되면 취소한다.
      await answer(me, id, coffeeId, { action: 'DECLINE' }).expect(409);
      const canceled = await answer(hr, id, coffeeId, {
        action: 'CANCEL',
      }).expect(200);
      expect(canceled.body.coffeeChat).toBeNull();
      expect(await lastText(me, id)).toContain('커피챗을 취소했어요.');
    });

    it('거절하면 다시 요청할 수 있고, 내 요청에는 답할 수 없다', async () => {
      const { id, me, hr } = await accepted();
      const first = (await ask(me, id)).body.coffeeChat.id as string;
      await answer(me, id, first, {
        action: 'ACCEPT',
        slot: inDays(1),
      }).expect(409);
      await answer(hr, id, first, { action: 'CANCEL' }).expect(409);
      await ask(hr, id).expect(409);
      await answer(hr, id, first, { action: 'DECLINE' }).expect(200);
      await answer(hr, id, first, { action: 'DECLINE' }).expect(409);
      await ask(hr, id).expect(201);
    });

    it('동시에 요청해도 하나만 생기고, 같은 요청은 한 번만 저장한다', async () => {
      const { id, me, hr } = await accepted();
      const clientId = randomUUID();
      const both = await Promise.all([ask(me, id, { clientId }), ask(hr, id)]);
      expect(both.map(({ status }) => status).sort()).toEqual([201, 409]);
      const other = await accepted();
      const again = { clientId: randomUUID() };
      await ask(other.me, other.id, again).expect(201);
      await ask(other.me, other.id, again).expect(201);
      const where = { offerId: other.id };
      expect(await prisma.coffeeChat.count({ where })).toBe(1);
      expect(await prisma.chatMessage.count({ where })).toBe(1);
    });

    it.each([
      ['지난 시간', { slots: [inDays(-1)] }],
      ['너무 먼 시간', { slots: [inDays(61)] }],
      ['없는 날짜', { slots: ['2027-13-01T10:00:00.000Z'] }],
      ['시간대가 없는 시간', { slots: ['2099-01-01T10:00'] }],
      ['같은 시간 두 번', { slots: [inDays(1), inDays(1)] }],
      ['시간 없음', { slots: [] }],
      ['시간 여섯 개', { slots: [1, 2, 3, 4, 5, 6].map(inDays) }],
      ['장소 없이 만나기', { mode: 'IN_PERSON' }],
    ])('틀린 요청은 받지 않는다: %s', async (_, wrong) => {
      const { id, me } = await accepted();
      await ask(me, id, wrong).expect(400);
      // 메시지도 남지 않는다.
      expect((await me.call('get', `/chats/${id}`)).body.messageCount).toBe(0);
    });

    it('답하지 않은 오퍼에서는 답할 기한 안에서만 잡고, 기업이 먼저 요청하지 못한다', async () => {
      const { id, me, hr } = await newChat({
        expiresAt: new Date(Date.now() + 3 * 86_400_000),
      });
      await ask(hr, id).expect(409);
      await ask(me, id, { slots: [inDays(4)] }).expect(400);
      await ask(me, id, { slots: [inDays(2)] }).expect(201);
    });

    it('시간이 모두 지난 요청은 사라지고 새로 요청할 수 있다', async () => {
      const { id, me, hr } = await accepted();
      const coffeeId = (await ask(me, id)).body.coffeeChat.id as string;
      await prisma.coffeeChat.update({
        where: { id: coffeeId },
        data: { slots: [inDays(-1)] },
      });
      await answer(hr, id, coffeeId, {
        action: 'ACCEPT',
        slot: inDays(-1),
      }).expect(409);
      expect((await hr.call('get', `/chats/${id}`)).body.coffeeChat).toBeNull();
      await ask(hr, id).expect(201);
    });

    it('대화를 끝내면 커피챗도 취소되고, 다른 사람은 답할 수 없다', async () => {
      const { id, me, hr } = await accepted();
      const coffeeId = (await ask(me, id)).body.coffeeChat.id as string;
      const stranger = await accepted();
      await answer(stranger.hr, id, coffeeId, { action: 'DECLINE' }).expect(
        404,
      );
      await answer(stranger.hr, stranger.id, coffeeId, {
        action: 'DECLINE',
      }).expect(409);
      const path = `/chats/${id}/closed`;
      await hr.call('put', path, { isClosed: true }).expect(200);
      await answer(hr, id, coffeeId, { action: 'DECLINE' }).expect(409);
      const { body } = await hr.call('put', path, { isClosed: false });
      expect(body).toMatchObject({ blocked: null, coffeeChat: null });
    });
  });

  describe('메일', () => {
    const later = (minutes: number) => new Date(Date.now() + minutes * 60_000);
    const sendDue = (minutes: number) =>
      app.get(ChatMailsService).sendDue(later(minutes));
    const to = (email: string) => mails.filter((mail) => mail.to === email);

    it('5분 동안 읽지 않으면 한 번만 알리고, 읽은 뒤에는 다시 알린다', async () => {
      const { id, me, hr, companyEmail, candidateEmail } = await newChat();
      await me.say(id, '비밀 질문');
      await sendDue(4);
      expect(to(companyEmail)).toHaveLength(0);
      await sendDue(6);
      await sendDue(7);
      expect(to(companyEmail)).toHaveLength(1);
      const [mail] = to(companyEmail);
      expect(mail.subject).toBe('민서님이 메시지를 보냈어요');
      expect(mail.text).toContain(`/chats/${id}`);
      expect(mail.text + mail.html).not.toContain('비밀 질문');
      // 아직 읽지 않았으면 메시지가 더 와도 다시 보내지 않는다.
      await me.say(id, '하나 더');
      await sendDue(6);
      expect(to(companyEmail)).toHaveLength(1);

      await hr.say(id, '답이에요');
      await me.call('put', `/chats/${id}/read`, { number: 3 });
      await me.say(id, '고마워요');
      await sendDue(6);
      expect(to(companyEmail)).toHaveLength(2);
      expect(to(candidateEmail)).toHaveLength(0);
    });

    it('지원자에게는 인증한 연락 이메일로만 보낸다', async () => {
      const ok = await newChat({ status: 'ACCEPTED' });
      const unverified = await newChat({ status: 'ACCEPTED' }, false);
      await ok.hr.say(ok.id, '안녕하세요');
      await unverified.hr.say(unverified.id, '안녕하세요');
      await sendDue(6);
      expect(to(ok.candidateEmail).map(({ subject }) => subject)).toEqual([
        '바다 상점에서 메시지를 보냈어요',
      ]);
      expect(to(unverified.candidateEmail)).toHaveLength(0);
    });

    it('실패하면 다음 차례에 다시 보낸다', async () => {
      const { id, me, companyEmail } = await newChat();
      await me.say(id, '안녕하세요');
      mailFails = true;
      await sendDue(6);
      mailFails = false;
      expect(to(companyEmail)).toHaveLength(0);
      await sendDue(7);
      expect(to(companyEmail)).toHaveLength(1);
    });
  });

  describe('커피챗 알림 메일', () => {
    const HOUR = 3_600_000;
    /** 이틀 뒤로 정한 약속 */
    async function newCoffeeChat({ hours = 48, isVerified = true } = {}) {
      const chat = await newChat({ status: 'ACCEPTED' }, isVerified);
      const pickedAt = new Date(Date.now() + hours * HOUR);
      pickedAt.setUTCSeconds(0, 0);
      const slot = pickedAt.toISOString();
      const { body } = await chat.me
        .call('post', `/chats/${chat.id}/coffee-chats`, {
          mode: 'IN_PERSON',
          place: '비밀 카페',
          slots: [slot],
          clientId: randomUUID(),
        })
        .expect(201);
      const path = `/chats/${chat.id}/coffee-chats/${body.coffeeChat.id}`;
      await chat.hr.call('put', path, { action: 'ACCEPT', slot }).expect(200);
      return {
        ...chat,
        path,
        /** 약속 몇 시간 전에 돌린 것처럼 한다. */
        sendBefore: (left: number) =>
          app
            .get(CoffeeChatMailsService)
            .sendDue(new Date(pickedAt.getTime() - left * HOUR)),
        subjects: (email: string) =>
          mails.filter(({ to }) => to === email).map(({ subject }) => subject),
      };
    }

    it('하루 전에 두 사람에게 한 번씩 알리고, 장소는 적지 않는다', async () => {
      const chat = await newCoffeeChat();
      await chat.sendBefore(25);
      expect(chat.subjects(chat.candidateEmail)).toEqual([]);
      await chat.sendBefore(24);
      await chat.sendBefore(23);
      expect(chat.subjects(chat.candidateEmail)).toEqual([
        '내일 바다 상점 커피챗이 있어요',
      ]);
      expect(chat.subjects(chat.companyEmail)).toEqual([
        '내일 민서님 커피챗이 있어요',
      ]);
      const mail = mails.find(({ to }) => to === chat.companyEmail)!;
      expect(mail.text).toContain(`/chats/${chat.id}`);
      expect(mail.text + mail.html).not.toContain('비밀 카페');
    });

    it('취소했거나 대화를 끝냈거나 오퍼를 거절했으면 알리지 않는다', async () => {
      const canceled = await newCoffeeChat();
      await canceled.me
        .call('put', canceled.path, { action: 'CANCEL' })
        .expect(200);
      const closed = await newCoffeeChat();
      await closed.hr
        .call('put', `/chats/${closed.id}/closed`, { isClosed: true })
        .expect(200);
      const declined = await newCoffeeChat();
      await prisma.offer.update({
        where: { id: declined.id },
        data: { status: 'DECLINED' },
      });
      const suspended = await newCoffeeChat();
      await prisma.user.update({
        where: { id: suspended.hr.id },
        data: { suspendedAt: new Date() },
      });
      for (const chat of [canceled, closed, declined, suspended]) {
        await chat.sendBefore(20);
        expect(chat.subjects(chat.candidateEmail)).toEqual([]);
        expect(chat.subjects(chat.companyEmail)).toEqual([]);
      }
    });

    it('하루도 안 남기고 정했거나 이미 지난 약속은 알리지 않는다', async () => {
      const soon = await newCoffeeChat({ hours: 20 });
      await soon.sendBefore(10);
      expect(soon.subjects(soon.companyEmail)).toEqual([]);
      const past = await newCoffeeChat();
      await past.sendBefore(0);
      expect(past.subjects(past.companyEmail)).toEqual([]);
    });

    it('인증하지 않은 이메일로는 보내지 않고, 실패하면 다시 보낸다', async () => {
      const chat = await newCoffeeChat({ isVerified: false });
      mailFails = true;
      await chat.sendBefore(24);
      mailFails = false;
      expect(chat.subjects(chat.companyEmail)).toEqual([]);
      await chat.sendBefore(23);
      await chat.sendBefore(22);
      expect(chat.subjects(chat.companyEmail)).toHaveLength(1);
      expect(chat.subjects(chat.candidateEmail)).toEqual([]);
    });
  });

  it('운영자는 신고한 오퍼의 대화만 본다', async () => {
    const { id, me } = await newChat();
    await me.say(id, '계좌를 달라고 해요');
    const admin = await prisma.user.create({
      data: { ...account('CANDIDATE'), isAdmin: true },
    });
    const staff = await client(admin.id, 'CANDIDATE');
    await staff.call('get', `/chats/${id}/messages`).expect(404);
    await me
      .call('put', `/offers/${id}/report`, { reason: 'ASKS_MONEY_OR_ID' })
      .expect(200);
    const report = await prisma.offerReport.findUniqueOrThrow({
      where: { offerId: id },
    });
    const path = `/admin/offer-reports/${report.id}/messages`;
    const { body } = await staff.call('get', path).expect(200);
    expect(body.items).toMatchObject([{ text: '계좌를 달라고 해요' }]);
    await me.call('get', path).expect(403);
  });
});
