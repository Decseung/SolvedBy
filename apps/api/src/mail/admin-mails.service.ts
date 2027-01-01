import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '../generated/prisma/client.js';
import { ReportStatus, VerificationStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { adminMail } from './admin-mail.template.js';
import { errorCode } from './error-code.js';
import { MailSender } from './mail-sender.js';
import { verifiedAddress } from './verified-address.js';

const MINUTE_MS = 60_000;
const POLL_MS = MINUTE_MS;
// 막 들어온 것은 저장이 덜 끝났을 수 있어서 1분이 지난 뒤에 센다.
const SETTLE_MS = MINUTE_MS;
// 신고가 몰려도 메일은 이 시간에 한 통만 보낸다.
const INTERVAL_MS = 60 * MINUTE_MS;

const pending = { status: VerificationStatus.PENDING };
const open = { status: ReportStatus.OPEN };

/**
 * 기업 확인 신청이나 신고가 새로 들어오면 운영자에게 모아서 알린다.
 * 신청하고 신고하는 쪽은 메일을 몰라도 되고, 그사이 처리된 것은 알리지 않는다.
 */
@Injectable()
export class AdminMailsService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(AdminMailsService.name);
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
    this.timer = setInterval(() => this.poll(), POLL_MS);
  }

  // DB 연결이 끊기기 전에 보내던 메일을 마친다.
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }

  private poll() {
    this.running ??= this.sendDue()
      .catch((error: unknown) => {
        this.logger.error(`운영자를 읽지 못함 (${errorCode(error)})`);
      })
      .finally(() => {
        this.running = null;
      });
  }

  async sendDue(now = new Date()) {
    const until = new Date(now.getTime() - SETTLE_MS);
    const admins = await this.prisma.user.findMany({
      where: {
        isAdmin: true,
        suspendedAt: null,
        verifiedEmails: { some: {} },
        OR: [
          { adminMailedUntil: null },
          {
            adminMailedUntil: { lte: new Date(until.getTime() - INTERVAL_MS) },
          },
        ],
      },
      select: {
        id: true,
        email: true,
        verifiedEmails: { select: { email: true } },
        adminMailedUntil: true,
      },
    });
    for (const admin of admins) {
      const to = verifiedAddress(admin);
      if (!to) continue;
      try {
        await this.sendTo(admin.id, to, admin.adminMailedUntil, until);
      } catch (error) {
        // 알린 시각을 바꾸지 않았으므로 다음 차례에 다시 보낸다.
        this.logger.warn(`운영자 메일 실패 (${errorCode(error)})`);
      }
    }
  }

  private async sendTo(
    userId: string,
    to: string,
    since: Date | null,
    until: Date,
  ) {
    if (!(await this.hasNew({ ...(since && { gt: since }), lte: until }))) {
      return;
    }
    await this.prisma.$transaction(
      async (tx) => {
        // 서버가 여러 대여도 한 곳만 보내게 잠근다. 메일이 나가야 알린 시각을 바꾸므로 중간에 꺼져도 빠지지 않는다.
        const locked = await tx.$queryRaw<{ adminMailedUntil: Date | null }[]>`
          SELECT "adminMailedUntil" FROM "User"
          WHERE "id" = ${userId}::uuid
          FOR NO KEY UPDATE SKIP LOCKED`;
        if (
          locked.length === 0 ||
          locked[0].adminMailedUntil?.getTime() !== since?.getTime()
        ) {
          return;
        }
        const waiting = await this.countWaiting(tx);
        if (Object.values(waiting).every((count) => count === 0)) return;
        await this.sender.send({
          id: `admin-${userId}-${until.getTime()}`,
          to,
          ...adminMail(waiting, this.webOrigin),
        });
        await tx.user.update({
          where: { id: userId },
          data: { adminMailedUntil: until },
          select: { id: true },
        });
      },
      // 메일 서버가 답하지 않을 때 기다리는 시간보다 길어야 한다.
      { timeout: MINUTE_MS },
    );
  }

  private async hasNew(at: Prisma.DateTimeFilter) {
    const select = { id: true } as const;
    const found = await Promise.all([
      this.prisma.companyVerification.findFirst({
        where: { ...pending, submittedAt: at },
        select,
      }),
      this.prisma.offerReport.findFirst({
        where: { ...open, reportedAt: at },
        select,
      }),
      this.prisma.cardReport.findFirst({
        where: { ...open, reportedAt: at },
        select,
      }),
    ]);
    return found.some(Boolean);
  }

  private async countWaiting(tx: Prisma.TransactionClient) {
    return {
      verifications: await tx.companyVerification.count({ where: pending }),
      offerReports: await tx.offerReport.count({ where: open }),
      cardReports: await tx.cardReport.count({ where: open }),
    };
  }
}
