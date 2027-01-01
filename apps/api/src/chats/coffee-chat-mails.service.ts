import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '../generated/prisma/client.js';
import type { CoffeeChatMode } from '../generated/prisma/enums.js';
import { coffeeChatMail } from '../mail/coffee-chat-mail.template.js';
import { errorCode } from '../mail/error-code.js';
import { MailSender } from '../mail/mail-sender.js';
import { PrismaService } from '../prisma/prisma.service.js';

const MINUTE_MS = 60_000;
const BATCH_SIZE = 20;

interface Reminder {
  id: string;
  chatId: string;
  /** 확인한 이메일이 없으면 null */
  to: string | null;
  name: string;
  mode: CoffeeChatMode;
  pickedAt: Date;
}

/** 받는 쪽마다 알릴 시각을 적는 칸, 받을 주소, 상대의 이름 */
const SIDES = [
  {
    field: 'candidateRemindAt',
    userId: Prisma.sql`c."userId"`,
    email: Prisma.sql`c."contactEmail"`,
    name: Prisma.sql`m."name"`,
  },
  {
    field: 'companyRemindAt',
    userId: Prisma.sql`m."userId"`,
    email: Prisma.sql`mu."email"`,
    name: Prisma.sql`c."displayName" || '님'`,
  },
] as const;

/** 커피챗 하루 전에 두 사람에게 메일로 알린다. */
@Injectable()
export class CoffeeChatMailsService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(CoffeeChatMailsService.name);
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
          this.logger.error(`알릴 커피챗을 찾지 못함 (${errorCode(error)})`);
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
    for (const side of SIDES) {
      const field = Prisma.raw(`"${side.field}"`);
      // 알릴 시각을 먼저 지우고 보낸다. 서버가 여러 대여도 같은 메일을 함께 보내지 않는다.
      // 대화할 수 없게 된 약속(거절, 정지, 확인 취소 등)은 알리지 않는다.
      const due = await this.prisma.$queryRaw<Reminder[]>`
        UPDATE "CoffeeChat" k SET ${field} = NULL
        FROM "Offer" o
          JOIN "Candidate" c ON c."id" = o."candidateId"
          JOIN "Company" m ON m."id" = o."companyId"
          JOIN "User" mu ON mu."id" = m."userId"
        WHERE o."id" = k."offerId" AND k."id" IN (
          SELECT k."id" FROM "CoffeeChat" k
            JOIN "Offer" o ON o."id" = k."offerId"
            JOIN "Candidate" c ON c."id" = o."candidateId"
            JOIN "User" cu ON cu."id" = c."userId"
            JOIN "Company" m ON m."id" = o."companyId"
            JOIN "User" mu ON mu."id" = m."userId"
            JOIN "CompanyVerification" v ON v."companyId" = m."id"
          WHERE k.${field} <= ${now} AND k."pickedAt" > ${now}
            AND k."status" = 'ACCEPTED' AND o."status" <> 'DECLINED'
            AND o."removedAt" IS NULL AND o."chatClosedBy" IS NULL
            AND cu."suspendedAt" IS NULL AND mu."suspendedAt" IS NULL
            AND v."status" = 'APPROVED'
          ORDER BY k.${field} LIMIT ${BATCH_SIZE}
          FOR NO KEY UPDATE OF k SKIP LOCKED
        )
        RETURNING k."id", o."id" AS "chatId", ${side.name} AS "name",
          k."mode", k."pickedAt",
          (SELECT e."email" FROM "VerifiedEmail" e
            WHERE e."userId" = ${side.userId} AND e."email" = ${side.email}) AS "to"`;
      for (const reminder of due) await this.sendTo(reminder, side.field, now);
    }
  }

  private async sendTo(
    { id, to, ...reminder }: Reminder,
    field: (typeof SIDES)[number]['field'],
    now: Date,
  ) {
    // 확인하지 않은 주소로는 보내지 않는다. 남의 이메일을 적었을 수 있다.
    if (!to) return;
    try {
      await this.sender.send({
        id: `coffee-${field}-${id}`,
        to,
        ...coffeeChatMail(reminder, this.webOrigin, now),
      });
    } catch (error) {
      this.logger.warn(`커피챗 메일 실패 (${errorCode(error)})`);
      // 다음 차례에 다시 보낸다. 약속 시각이 지나면 그만둔다.
      await this.prisma.coffeeChat.update({
        where: { id },
        data: { [field]: now },
        select: { id: true },
      });
    }
  }
}
