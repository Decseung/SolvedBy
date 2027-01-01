import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types.js';
import { oneSnapshot } from '../common/one-snapshot.js';
import { PageDto } from '../common/page.dto.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  CoffeeChatStatus,
  OfferStatus,
  UserRole,
  VerificationStatus,
} from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type ChatMessageView, RealtimeHub } from '../realtime/realtime-hub.js';
import { FindMessagesDto, SendMessageDto } from './chat.dto.js';
import {
  coffeeChatUntil,
  findActiveCoffeeChat,
  toCoffeeChatView,
} from './coffee-chat.js';

const PAGE_SIZE = 50;

/** 지금 메시지를 보낼 수 없는 이유 */
const BLOCKED = {
  CLOSED_BY_ME: '끝낸 대화입니다.',
  CLOSED_BY_OTHER: '상대가 끝낸 대화입니다.',
  DECLINED: '거절한 오퍼라 대화할 수 없습니다.',
  EXPIRED: '답할 기한이 지난 오퍼라 대화할 수 없습니다.',
  UNAVAILABLE: '지금은 대화할 수 없는 상대입니다.',
  CANDIDATE_FIRST: '지원자가 먼저 말을 걸면 대화할 수 있습니다.',
};
type Blocked = keyof typeof BLOCKED;

export const messageFields = {
  number: true,
  sender: true,
  text: true,
  clientId: true,
  createdAt: true,
} satisfies Prisma.ChatMessageSelect;

const chatFields = {
  id: true,
  position: true,
  status: true,
  expiresAt: true,
  messageCount: true,
  lastMessageAt: true,
  candidateReadNumber: true,
  companyReadNumber: true,
  chatClosedBy: true,
  candidate: {
    select: {
      displayName: true,
      user: { select: { id: true, suspendedAt: true } },
    },
  },
  company: {
    select: {
      name: true,
      user: { select: { id: true, suspendedAt: true } },
      verification: { select: { status: true } },
    },
  },
} satisfies Prisma.OfferSelect;
type Chat = Prisma.OfferGetPayload<{ select: typeof chatFields }>;
interface Appended {
  chat: Chat;
  message: ChatMessageView;
  isNew: boolean;
}

const isCandidate = (role: UserRole) => role === UserRole.CANDIDATE;

/** 내린 오퍼는 지원자가 읽을 수 없으므로 대화도 함께 숨긴다. */
const mine = ({ id, role }: AuthUser): Prisma.OfferWhereInput => ({
  removedAt: null,
  ...(isCandidate(role)
    ? { candidate: { userId: id } }
    : { company: { userId: id } }),
});

function blockedReason(chat: Chat, role: UserRole, now: Date): Blocked | null {
  if (chat.chatClosedBy) {
    return chat.chatClosedBy === role ? 'CLOSED_BY_ME' : 'CLOSED_BY_OTHER';
  }
  if (chat.status === OfferStatus.DECLINED) return 'DECLINED';
  const isPending = chat.status === OfferStatus.PENDING;
  if (isPending && chat.expiresAt <= now) return 'EXPIRED';
  if (
    chat.candidate.user.suspendedAt ||
    chat.company.user.suspendedAt ||
    chat.company.verification?.status !== VerificationStatus.APPROVED
  ) {
    return 'UNAVAILABLE';
  }
  // 수락하기 전에는 지원자가 말을 걸어야 열린다. 답하지 않는 사람에게 기업이 계속 말하지 못하게 한다.
  if (!isCandidate(role) && isPending && chat.messageCount === 0) {
    return 'CANDIDATE_FIRST';
  }
  return null;
}

const userIds = (chat: Chat) => [chat.candidate.user.id, chat.company.user.id];

/** 보는 사람 기준으로 바꾼다. 상대의 회원 번호나 정지 여부는 넣지 않는다. */
function toView(chat: Chat, role: UserRole, now = new Date()) {
  const [myRead, otherRead] = isCandidate(role)
    ? [chat.candidateReadNumber, chat.companyReadNumber]
    : [chat.companyReadNumber, chat.candidateReadNumber];
  const isExpired =
    chat.status === OfferStatus.PENDING && chat.expiresAt <= now;
  return {
    id: chat.id,
    name: isCandidate(role) ? chat.company.name : chat.candidate.displayName,
    position: chat.position,
    status: isExpired ? ('EXPIRED' as const) : chat.status,
    messageCount: chat.messageCount,
    lastMessageAt: chat.lastMessageAt,
    unread: chat.messageCount - myRead,
    /** 상대가 읽은 마지막 번호 */
    otherRead,
    blocked: blockedReason(chat, role, now),
  };
}

@Injectable()
export class ChatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hub: RealtimeHub,
  ) {}

  async findAll(user: AuthUser, { page, pageSize }: PageDto) {
    const where = { ...mine(user), messageCount: { gt: 0 } };
    const [chats, total] = await this.prisma.$transaction(
      [
        this.prisma.offer.findMany({
          where,
          select: {
            ...chatFields,
            messages: {
              orderBy: { number: 'desc' },
              take: 1,
              select: { sender: true, text: true },
            },
          },
          orderBy: [{ lastMessageAt: 'desc' }, { id: 'asc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        this.prisma.offer.count({ where }),
      ],
      oneSnapshot,
    );
    return {
      items: chats.map(({ messages, ...chat }) => ({
        ...toView(chat, user.role),
        lastMessage: messages[0],
      })),
      total,
      page,
      pageSize,
    };
  }

  /** 읽지 않은 메시지가 있는 대화의 수 */
  async countUnread(user: AuthUser) {
    const { candidateReadNumber, companyReadNumber } = this.prisma.offer.fields;
    const count = await this.prisma.offer.count({
      where: {
        ...mine(user),
        messageCount: {
          gt: isCandidate(user.role) ? candidateReadNumber : companyReadNumber,
        },
      },
    });
    return { count };
  }

  async findOne(user: AuthUser, id: string) {
    const now = new Date();
    const chat = await this.chatOf(this.prisma, user, id);
    const view = toView(chat, user.role, now);
    // 대화할 수 없게 되면 커피챗에도 답할 수 없다.
    const coffeeChat = view.blocked
      ? null
      : await findActiveCoffeeChat(this.prisma, id, now);
    return {
      ...view,
      coffeeChat: coffeeChat && toCoffeeChatView(coffeeChat, user.role, now),
      /** 커피챗 시간은 이때보다 앞이어야 한다 */
      coffeeChatUntil: coffeeChatUntil(chat, now),
    };
  }

  async findMessages(
    user: AuthUser,
    id: string,
    { before, after }: FindMessagesDto,
  ) {
    await this.chatOf(this.prisma, user, id);
    const forward = after !== undefined;
    const found = await this.prisma.chatMessage.findMany({
      where: { offerId: id, number: { gt: after, lt: before } },
      orderBy: { number: forward ? 'asc' : 'desc' },
      take: PAGE_SIZE + 1,
      select: messageFields,
    });
    const items = found.slice(0, PAGE_SIZE);
    return {
      items: forward ? items : items.reverse(),
      hasMore: found.length > PAGE_SIZE,
    };
  }

  async send(user: AuthUser, id: string, dto: SendMessageDto) {
    const sent = await this.prisma.$transaction(async (tx) =>
      this.append(tx, await this.lock(tx, user, id), user, dto),
    );
    this.announce(sent);
    return sent.message;
  }

  /** 대화 하나에서는 한 번에 한 명만 번호를 받는다. 오퍼를 내리거나 답하는 일과도 겹치지 않는다. */
  async lock(tx: Prisma.TransactionClient, user: AuthUser, id: string) {
    await tx.$queryRaw`SELECT 1 FROM "Offer" WHERE "id" = ${id}::uuid FOR NO KEY UPDATE`;
    return this.chatOf(tx, user, id);
  }

  /** 잠근 대화에 메시지를 더한다. 이미 저장한 메시지면 그것을 돌려준다. */
  async append(
    tx: Prisma.TransactionClient,
    chat: Chat,
    { role }: AuthUser,
    { text, clientId }: SendMessageDto,
  ) {
    const sent = await tx.chatMessage.findFirst({
      where: { offerId: chat.id, clientId, sender: role },
      select: messageFields,
    });
    if (sent) return { chat, message: sent, isNew: false };

    const blocked = blockedReason(chat, role, new Date());
    if (blocked) throw new ConflictException(BLOCKED[blocked]);
    const number = chat.messageCount + 1;
    const message = await tx.chatMessage.create({
      data: { offerId: chat.id, number, sender: role, text, clientId },
      select: messageFields,
    });
    await tx.offer.update({
      where: { id: chat.id },
      data: {
        messageCount: number,
        lastMessageAt: message.createdAt,
        // 답을 보냈으면 앞의 메시지는 읽은 것이다.
        ...(isCandidate(role)
          ? { candidateReadNumber: number }
          : { companyReadNumber: number }),
      },
      select: { id: true },
    });
    return { chat, message, isNew: true };
  }

  /** 저장이 확정된 뒤에 불러야, 취소된 메시지가 상대 화면에 나타나지 않는다. */
  announce({ chat, message, isNew }: Appended) {
    if (!isNew) return;
    this.hub.send(userIds(chat), { type: 'message', chatId: chat.id, message });
  }

  tellChanged(chat: Chat) {
    this.hub.send(userIds(chat), { type: 'changed', chatId: chat.id });
  }

  async read(user: AuthUser, id: string, number: number) {
    const field = isCandidate(user.role)
      ? 'candidateReadNumber'
      : 'companyReadNumber';
    const chat = await this.chatOf(this.prisma, user, id);
    const upTo = Math.min(number, chat.messageCount);
    // 늦게 도착한 요청이 읽은 자리를 뒤로 돌리지 않게 한다.
    const { count } = await this.prisma.offer.updateMany({
      where: { id, [field]: { lt: upTo } },
      data: { [field]: upTo },
    });
    if (count > 0) {
      this.hub.send(userIds(chat), {
        type: 'read',
        chatId: id,
        reader: user.role,
        number: upTo,
      });
    }
  }

  /** 대화를 끝내면 둘 다 보낼 수 없고 커피챗도 취소된다. 끝낸 사람만 다시 열 수 있다. */
  async close(user: AuthUser, id: string, isClosed: boolean) {
    const changed = await this.prisma.$transaction(async (tx) => {
      const chat = await this.lock(tx, user, id);
      if (!isClosed && chat.chatClosedBy && chat.chatClosedBy !== user.role) {
        throw new ConflictException('상대가 끝낸 대화라 다시 열 수 없습니다.');
      }
      if (Boolean(chat.chatClosedBy) === isClosed) return null;
      await tx.offer.update({
        where: { id },
        data: { chatClosedBy: isClosed ? user.role : null },
        select: { id: true },
      });
      if (isClosed) {
        await tx.coffeeChat.updateMany({
          where: {
            offerId: id,
            status: {
              in: [CoffeeChatStatus.PENDING, CoffeeChatStatus.ACCEPTED],
            },
          },
          data: { status: CoffeeChatStatus.CANCELED },
        });
      }
      return chat;
    });
    if (changed) this.tellChanged(changed);
    return this.findOne(user, id);
  }

  private async chatOf(
    client: Prisma.TransactionClient,
    user: AuthUser,
    id: string,
  ) {
    const chat = await client.offer.findFirst({
      where: { ...mine(user), id },
      select: chatFields,
    });
    if (!chat) throw new NotFoundException('대화를 찾을 수 없습니다.');
    return chat;
  }
}
