import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isUniqueViolation } from '../../common/is-unique-violation.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { codeMail } from '../../mail/code-mail.template.js';
import { errorCode } from '../../mail/error-code.js';
import { MailSender } from '../../mail/mail-sender.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthUser } from '../auth.types.js';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const CODE_MINUTES = 10;
const RESEND_MS = MINUTE_MS;
// 번호 하나에 5번, 하루에 번호 10개. 100만 가지 중 하루에 50번만 넣어 볼 수 있다.
const MAX_ATTEMPTS = 5;
const MAX_PER_DAY = 10;

const tooMany = (message: string) =>
  new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);

@Injectable()
export class EmailCodesService {
  private readonly logger = new Logger(EmailCodesService.name);
  private readonly secret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: MailSender,
    config: ConfigService,
  ) {
    this.secret = config.getOrThrow<string>('JWT_SECRET');
  }

  async send(userId: string, email: string) {
    if (!this.sender.isEnabled) {
      throw new ServiceUnavailableException(
        '지금은 인증번호를 보낼 수 없습니다.',
      );
    }
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const { id } = await this.prisma.$transaction(async (tx) => {
      await this.checkLimits(tx, userId, email);
      return tx.emailCode.create({
        data: {
          userId,
          email,
          codeHash: this.hash(userId, email, code),
          expiresAt: new Date(Date.now() + CODE_MINUTES * MINUTE_MS),
        },
        select: { id: true },
      });
    });
    // 기다리는 사람이 있어서 쌓아 두지 않고 바로 보낸다. 실패도 바로 알려준다.
    try {
      await this.sender.send({
        id,
        to: email,
        ...codeMail(code, CODE_MINUTES),
      });
    } catch (error) {
      this.logger.warn(`인증번호 ${id} 보내지 못함 (${errorCode(error)})`);
      // 받지 못한 번호 때문에 1분을 기다리지 않게 한다.
      await this.prisma.emailCode.deleteMany({ where: { id } });
      throw new ServiceUnavailableException(
        '메일을 보내지 못했습니다. 주소를 확인하고 다시 시도해 주세요.',
      );
    }
  }

  async verify(user: AuthUser, email: string, code: string) {
    const latest = await this.prisma.emailCode.findFirst({
      where: { userId: user.id, email },
      orderBy: { createdAt: 'desc' },
    });
    // 비교하기 전에 횟수부터 올려서, 여러 번호를 동시에 보내도 5번을 넘지 못한다.
    const { count } = await this.prisma.emailCode.updateMany({
      where: {
        id: latest?.id ?? '00000000-0000-0000-0000-000000000000',
        attempts: { lt: MAX_ATTEMPTS },
        expiresAt: { gt: new Date() },
      },
      data: { attempts: { increment: 1 } },
    });
    if (!latest || count === 0) {
      throw new BadRequestException(
        '쓸 수 없는 인증번호입니다. 새로 받아 주세요.',
      );
    }
    const matches = timingSafeEqual(
      Buffer.from(latest.codeHash, 'hex'),
      Buffer.from(this.hash(user.id, email, code), 'hex'),
    );
    if (!matches) throw new BadRequestException('인증번호가 맞지 않습니다.');
    await this.markVerified(user, email);
  }

  private async markVerified({ id: userId, role }: AuthUser, email: string) {
    try {
      await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.findUniqueOrThrow({
          where: { id: userId },
          select: {
            email: true,
            verifiedEmails: { select: { email: true } },
          },
        });
        await tx.verifiedEmail.upsert({
          where: { userId_email: { userId, email } },
          create: { userId, email },
          update: {},
        });
        // 기업은 로그인 이메일로 알림을 받는다. 카카오로 가입해 비어 있거나 잘못 적어
        // 인증할 수 없는 주소라면, 방금 인증한 주소로 바꿔 준다.
        const hasVerified = user.verifiedEmails.some(
          (verified) => verified.email === user.email,
        );
        if (role === UserRole.COMPANY && !hasVerified && user.email !== email) {
          await tx.user.update({ where: { id: userId }, data: { email } });
        }
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('다른 계정에서 쓰고 있는 이메일입니다.');
      }
      throw error;
    }
  }

  /** 남의 편지함에 메일을 쏟아붓거나 번호를 계속 바꿔 가며 맞히지 못하게 한다. */
  private async checkLimits(
    tx: Prisma.TransactionClient,
    userId: string,
    email: string,
  ) {
    // 같은 회원이나 같은 주소의 요청이 동시에 와도 한 번에 하나씩 센다.
    const [user] = await tx.$queryRaw<
      unknown[]
    >`SELECT 1 FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
    if (!user) throw new UnauthorizedException('로그인이 필요합니다.');
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${email}, 0))`;

    const now = Date.now();
    const dayAgo = new Date(now - DAY_MS);
    // 하루가 지난 번호는 횟수를 셀 때도 필요 없어서 지운다.
    await tx.emailCode.deleteMany({
      where: { OR: [{ userId }, { email }], createdAt: { lt: dayAgo } },
    });
    const recent = await tx.emailCode.count({
      where: { userId, createdAt: { gt: new Date(now - RESEND_MS) } },
    });
    if (recent > 0) {
      throw tooMany('인증번호는 1분에 한 번 받을 수 있습니다.');
    }
    const [byUser, byEmail] = [
      await tx.emailCode.count({ where: { userId } }),
      // 계정을 여러 개 만들어도 한 주소로는 이만큼만 보낸다.
      await tx.emailCode.count({ where: { email } }),
    ];
    if (byUser >= MAX_PER_DAY || byEmail >= MAX_PER_DAY) {
      throw tooMany('오늘은 인증번호를 더 받을 수 없습니다.');
    }
  }

  // 여섯 자리는 금방 다 계산해 볼 수 있어서, DB만 새어 나가서는 알 수 없게 서버 비밀 값을 섞는다.
  private hash(userId: string, email: string, code: string) {
    return createHmac('sha256', this.secret)
      .update(`email-code:${userId}:${email}:${code}`)
      .digest('hex');
  }
}
