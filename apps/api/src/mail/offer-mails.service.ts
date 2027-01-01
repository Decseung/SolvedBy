import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '../generated/prisma/client.js';
import {
  MailStatus,
  OfferMailType,
  OfferStatus,
  VerificationStatus,
} from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { errorCode } from './error-code.js';
import { MailSender } from './mail-sender.js';
import { offerMail } from './offer-mail.template.js';

const POLL_MS = 5_000;
const BATCH_SIZE = 10;
const MINUTE_MS = 60_000;
// 보내는 중에 서버가 꺼지면 이 시간이 지난 뒤 다시 보낸다. 한 묶음을 다 보내는 시간보다 길어야 한다.
const CLAIM_MS = 10 * MINUTE_MS;
// 실패할 때마다 기다리는 시간. 다 쓰면 FAILED로 남긴다.
const RETRY_MS = [1, 5, 30, 120].map((minutes) => minutes * MINUTE_MS);

const owner = {
  email: true,
  suspendedAt: true,
  verifiedEmails: { select: { email: true } },
} satisfies Prisma.UserSelect;

/** 오퍼와 함께 저장된 메일 중 보낼 때가 된 것을 보낸다. */
@Injectable()
export class OfferMailsService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(OfferMailsService.name);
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

  // DB 연결이 끊기기 전에 보내던 묶음을 마친다.
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }

  private poll() {
    // 앞 묶음이 아직 끝나지 않았으면 건너뛴다.
    this.running ??= this.sendDue()
      .then(() => undefined)
      .catch((error: unknown) => {
        this.logger.error(`메일을 읽지 못함 (${errorCode(error)})`);
      })
      .finally(() => {
        this.running = null;
      });
  }

  /** 보낼 때가 된 메일을 한 묶음 처리하고, 처리한 개수를 돌려준다. */
  async sendDue(now = new Date()) {
    // 고르면서 다음 시각을 미뤄 두기 때문에 서버가 여러 대여도 같은 메일을 함께 보내지 않는다.
    const claimed = await this.prisma.$queryRaw<{ id: string }[]>`
      UPDATE "OfferMail"
      SET "sendAt" = ${new Date(now.getTime() + CLAIM_MS)}, "attempts" = "attempts" + 1
      WHERE "id" IN (
        SELECT "id" FROM "OfferMail"
        WHERE "status" = 'PENDING' AND "sendAt" <= ${now}
        ORDER BY "sendAt"
        LIMIT ${BATCH_SIZE}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING "id"`;
    for (const { id } of claimed) {
      try {
        await this.process(id, now);
      } catch (error) {
        // 읽는 사이에 오퍼가 지워진 경우 등. 한 통 때문에 나머지가 늦어지지 않게 한다.
        this.logger.warn(`메일 ${id} 처리 못 함 (${errorCode(error)})`);
      }
    }
    return claimed.length;
  }

  private async process(id: string, now: Date) {
    const mail = await this.prisma.offerMail.findUnique({
      where: { id },
      select: {
        type: true,
        attempts: true,
        offer: {
          select: {
            position: true,
            status: true,
            expiresAt: true,
            removedAt: true,
            company: {
              select: {
                name: true,
                user: { select: owner },
                verification: { select: { status: true } },
              },
            },
            candidate: {
              select: {
                displayName: true,
                contactEmail: true,
                user: { select: owner },
              },
            },
          },
        },
      },
    });
    if (!mail) return; // 그사이 오퍼가 지워졌다.

    const { type, offer } = mail;
    const forCompany = type === OfferMailType.ANSWERED;
    const to = forCompany
      ? offer.company.user.email
      : offer.candidate.contactEmail;
    // 주인인지 확인하지 않은 주소로는 보내지 않는다. 남의 이메일을 적었을 수 있다.
    const { verifiedEmails, suspendedAt } = (
      forCompany ? offer.company : offer.candidate
    ).user;
    const isVerified = verifiedEmails.some(({ email }) => email === to);
    // 이미 답했거나 기한이 지났거나, 확인이 취소돼 수락할 수 없는 오퍼는 지원자에게 알리지 않는다.
    // 운영자가 내린 오퍼와 정지된 계정에는 아무것도 보내지 않는다.
    const isNeeded =
      !offer.removedAt &&
      !suspendedAt &&
      (forCompany ||
        (offer.status === OfferStatus.PENDING &&
          offer.expiresAt > now &&
          offer.company.verification?.status === VerificationStatus.APPROVED));
    if (!to || !isVerified || !isNeeded) {
      return this.save(id, { status: MailStatus.SKIPPED });
    }

    try {
      await this.sender.send({
        id,
        to,
        ...offerMail(
          {
            type,
            position: offer.position,
            status: offer.status,
            expiresAt: offer.expiresAt,
            companyName: offer.company.name,
            candidateName: offer.candidate.displayName,
          },
          this.webOrigin,
          now,
        ),
      });
    } catch (error) {
      const lastError = errorCode(error);
      const wait = RETRY_MS[mail.attempts - 1];
      this.logger.warn(
        `메일 ${id} 실패 ${mail.attempts}번째 (${lastError})${wait ? '' : ', 더 보내지 않음'}`,
      );
      return this.save(
        id,
        wait
          ? { sendAt: new Date(now.getTime() + wait), lastError }
          : { status: MailStatus.FAILED, lastError },
      );
    }
    await this.save(id, {
      status: MailStatus.SENT,
      sentAt: now,
      lastError: null,
    });
  }

  // 보내는 사이에 오퍼가 지워졌어도 오류가 나지 않게 updateMany를 쓴다.
  private async save(
    id: string,
    data: {
      status?: MailStatus;
      sendAt?: Date;
      sentAt?: Date;
      lastError?: string | null;
    },
  ) {
    await this.prisma.offerMail.updateMany({ where: { id }, data });
  }
}
