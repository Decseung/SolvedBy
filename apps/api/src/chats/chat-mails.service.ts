import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { chatMail } from '../mail/chat-mail.template.js';
import { errorCode } from '../mail/error-code.js';
import { MailSender } from '../mail/mail-sender.js';
import { PrismaService } from '../prisma/prisma.service.js';

const MINUTE_MS = 60_000;
// 대화하는 중에는 보내지 않도록, 마지막 메시지가 오고 이만큼 지나도 읽지 않았을 때 알린다.
const QUIET_MS = 5 * MINUTE_MS;
// 메일 서버가 오래 고장 나도 지난 메시지를 뒤늦게 알리지 않는다.
const GIVE_UP_MS = 24 * 60 * MINUTE_MS;
const BATCH_SIZE = 20;

interface Unread {
  id: string;
  /** 확인한 이메일이 없거나 정지된 회원이면 null */
  to: string | null;
  from: string;
  position: string;
  messageCount: number;
}

/** 읽지 않은 메시지를 메일로 알린다. 한 번 알리면 그 대화를 읽을 때까지 다시 보내지 않는다. */
@Injectable()
export class ChatMailsService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ChatMailsService.name);
  private readonly webOrigin: string;
  private timer?: NodeJS.Timeout;
  private running: Promise<void> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: MailSender,
    config: ConfigService,
  ) {
    this.webOrigin = config.getOrThrow<string>('WEB_ORIGIN');
  }

  onApplicationBootstrap() {
    if (!this.sender.isEnabled) return;
    this.timer = setInterval(() => {
      this.running ??= this.sendDue()
        .catch((error: unknown) => {
          this.logger.error(`읽지 않은 대화를 찾지 못함 (${errorCode(error)})`);
        })
        .finally(() => {
          this.running = null;
        });
    }, MINUTE_MS);
  }

  // DB 연결이 끊기기 전에 보내던 메일을 마친다.
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }

  async sendDue(now = new Date()) {
    const quiet = new Date(now.getTime() - QUIET_MS);
    const oldest = new Date(now.getTime() - GIVE_UP_MS);
    // 알렸다고 먼저 적고 보낸다. 서버가 여러 대여도 같은 메일을 함께 보내지 않는다.
    const toCandidates = await this.prisma.$queryRaw<Unread[]>`
      UPDATE "Offer" o SET "candidateMailedNumber" = o."messageCount"
      FROM "Candidate" c, "Company" m, "User" u
      WHERE o."id" IN (
        SELECT "id" FROM "Offer"
        WHERE "lastMessageAt" > ${oldest} AND "lastMessageAt" <= ${quiet}
          AND "messageCount" > "candidateReadNumber"
          AND "candidateMailedNumber" <= "candidateReadNumber"
          AND "removedAt" IS NULL AND "chatClosedBy" IS NULL
        ORDER BY "lastMessageAt" LIMIT ${BATCH_SIZE} FOR NO KEY UPDATE SKIP LOCKED
      )
        AND c."id" = o."candidateId" AND m."id" = o."companyId"
        AND u."id" = c."userId"
      RETURNING o."id", (SELECT v."email" FROM "VerifiedEmail" v
          WHERE v."userId" = u."id" AND v."email" = c."contactEmail"
            AND u."suspendedAt" IS NULL) AS "to", m."name" AS "from",
        o."position", o."messageCount"`;
    const toCompanies = await this.prisma.$queryRaw<Unread[]>`
      UPDATE "Offer" o SET "companyMailedNumber" = o."messageCount"
      FROM "Candidate" c, "Company" m, "User" u
      WHERE o."id" IN (
        SELECT "id" FROM "Offer"
        WHERE "lastMessageAt" > ${oldest} AND "lastMessageAt" <= ${quiet}
          AND "messageCount" > "companyReadNumber"
          AND "companyMailedNumber" <= "companyReadNumber"
          AND "removedAt" IS NULL AND "chatClosedBy" IS NULL
        ORDER BY "lastMessageAt" LIMIT ${BATCH_SIZE} FOR NO KEY UPDATE SKIP LOCKED
      )
        AND c."id" = o."candidateId" AND m."id" = o."companyId"
        AND u."id" = m."userId"
      RETURNING o."id", (SELECT v."email" FROM "VerifiedEmail" v
          WHERE v."userId" = u."id" AND v."email" = u."email"
            AND u."suspendedAt" IS NULL) AS "to", c."displayName" AS "from",
        o."position", o."messageCount"`;
    for (const chat of toCandidates) {
      await this.sendTo(chat, 'candidateMailedNumber', `${chat.from}에서`);
    }
    for (const chat of toCompanies) {
      await this.sendTo(chat, 'companyMailedNumber', `${chat.from}님이`);
    }
  }

  private async sendTo(
    { id, to, position, messageCount }: Unread,
    field: 'candidateMailedNumber' | 'companyMailedNumber',
    from: string,
  ) {
    // 확인하지 않은 주소로는 보내지 않는다. 남의 이메일을 적었을 수 있다.
    if (!to) return;
    try {
      await this.sender.send({
        id: `chat-${field}-${id}-${messageCount}`,
        to,
        ...chatMail({ id, from, position }, this.webOrigin),
      });
    } catch (error) {
      this.logger.warn(`대화 메일 실패 (${errorCode(error)})`);
      // 다음 차례에 다시 보낸다.
      await this.prisma.offer.updateMany({
        where: { id, [field]: messageCount },
        data: { [field]: 0 },
      });
    }
  }
}
