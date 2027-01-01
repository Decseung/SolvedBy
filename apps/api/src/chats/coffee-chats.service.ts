import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types.js';
import { CoffeeChatMode, CoffeeChatStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ChatsService } from './chats.service.js';
import {
  AnswerCoffeeChatDto,
  RequestCoffeeChatDto,
} from './coffee-chat.dto.js';
import {
  type CoffeeChat,
  coffeeChatText,
  coffeeChatUntil,
  findActiveCoffeeChat,
  remindAt,
} from './coffee-chat.js';

/** 대화 안에서 커피챗을 요청하고 답한다. 한 일은 대화에도 메시지로 남아 안 읽음 표시와 메일로 이어진다. */
@Injectable()
export class CoffeeChatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chats: ChatsService,
  ) {}

  async request(user: AuthUser, id: string, dto: RequestCoffeeChatDto) {
    const slots = dto.slots
      .map((slot) => new Date(slot))
      .sort((a, b) => a.getTime() - b.getTime());
    const place =
      dto.mode === CoffeeChatMode.IN_PERSON ? (dto.place ?? null) : null;
    const details = { mode: dto.mode, place, slots };

    const sent = await this.prisma.$transaction(async (tx) => {
      const chat = await this.chats.lock(tx, user, id);
      const now = new Date();
      const until = coffeeChatUntil(chat, now);
      // 없는 날짜(13월 등)도 여기서 걸러진다.
      const isValid = slots.every((slot) => slot > now && slot < until);
      const result = await this.chats.append(tx, chat, user, {
        text: isValid ? coffeeChatText.request(details) : '',
        clientId: dto.clientId,
      });
      // 다시 보낸 요청이면 처음 것이 이미 저장돼 있다.
      if (!result.isNew) return result;
      if (!isValid) {
        throw new BadRequestException(
          '지났거나 너무 먼 시간이 있습니다. 시간을 다시 골라 주세요.',
        );
      }
      if (await findActiveCoffeeChat(tx, id, now)) {
        throw new ConflictException('이미 진행 중인 커피챗이 있습니다.');
      }
      await tx.coffeeChat.create({
        data: { offerId: id, requester: user.role, ...details },
        select: { id: true },
      });
      return result;
    });
    this.chats.announce(sent);
    this.chats.tellChanged(sent.chat);
    return this.chats.findOne(user, id);
  }

  async answer(
    user: AuthUser,
    id: string,
    coffeeChatId: string,
    dto: AnswerCoffeeChatDto,
  ) {
    const sent = await this.prisma.$transaction(async (tx) => {
      const chat = await this.chats.lock(tx, user, id);
      const now = new Date();
      const coffeeChat = await findActiveCoffeeChat(tx, id, now);
      if (coffeeChat?.id !== coffeeChatId) {
        throw new ConflictException('이미 끝난 커피챗입니다.');
      }
      const { text, ...data } = this.decide(user, coffeeChat, dto, now);
      await tx.coffeeChat.update({
        where: { id: coffeeChatId },
        data,
        select: { id: true },
      });
      return this.chats.append(tx, chat, user, {
        text,
        clientId: randomUUID(),
      });
    });
    this.chats.announce(sent);
    this.chats.tellChanged(sent.chat);
    return this.chats.findOne(user, id);
  }

  private decide(
    { role }: AuthUser,
    coffeeChat: CoffeeChat,
    { action, slot }: AnswerCoffeeChatDto,
    now: Date,
  ) {
    const isPending = coffeeChat.status === CoffeeChatStatus.PENDING;
    const isMine = coffeeChat.requester === role;
    if (action === 'CANCEL') {
      // 정한 약속은 둘 다, 답을 기다리는 요청은 요청한 사람만 취소한다.
      if (isPending && !isMine) {
        throw new ConflictException('상대가 보낸 요청은 취소할 수 없습니다.');
      }
      return {
        status: CoffeeChatStatus.CANCELED,
        text: coffeeChatText.cancel(coffeeChat),
      };
    }
    if (!isPending) throw new ConflictException('이미 답한 커피챗입니다.');
    if (isMine) {
      throw new ConflictException('내가 보낸 요청에는 답할 수 없습니다.');
    }
    if (action === 'DECLINE') {
      return {
        status: CoffeeChatStatus.DECLINED,
        text: coffeeChatText.decline(),
      };
    }
    const picked = coffeeChat.slots.find((one) => one.toISOString() === slot);
    if (!picked || picked <= now) {
      throw new ConflictException('고를 수 없는 시간입니다.');
    }
    return {
      status: CoffeeChatStatus.ACCEPTED,
      pickedAt: picked,
      candidateRemindAt: remindAt(picked, now),
      companyRemindAt: remindAt(picked, now),
      text: coffeeChatText.accept(coffeeChat, picked),
    };
  }
}
