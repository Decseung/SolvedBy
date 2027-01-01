import { randomBytes } from 'node:crypto';
import {
  GoneException,
  Injectable,
  Logger,
  type OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { errorCode } from '../../mail/error-code.js';
import { MailSender } from '../../mail/mail-sender.js';
import {
  passwordResetMail,
  socialAccountMail,
} from '../../mail/password-mail.template.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { hashToken } from '../hash-token.js';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const LINK_MINUTES = 30;
const RESEND_MS = MINUTE_MS;
const MAX_PER_DAY = 10;

@Injectable()
export class PasswordResetsService implements OnModuleDestroy {
  private readonly logger = new Logger(PasswordResetsService.name);
  private readonly webOrigin: string;
  private readonly sending = new Set<Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: MailSender,
    config: ConfigService,
  ) {
    this.webOrigin = config.getOrThrow<string>('WEB_ORIGIN');
  }

  /**
   * 기다리지 않고 뒤에서 보낸다. 결과를 기다리면 응답 시간이나 오류로 가입한 이메일인지 알 수 있다.
   */
  request(email: string) {
    if (!this.sender.isEnabled) {
      throw new ServiceUnavailableException('지금은 메일을 보낼 수 없습니다.');
    }
    const job = this.send(email)
      .catch((error: unknown) => {
        this.logger.warn(
          `비밀번호 재설정 메일을 보내지 못함 (${errorCode(error)})`,
        );
      })
      .finally(() => this.sending.delete(job));
    this.sending.add(job);
  }

  async confirm(token: string, password: string) {
    const gone = () =>
      new GoneException('쓸 수 없는 링크입니다. 새로 받아 주세요.');
    const where = {
      tokenHash: hashToken(token),
      expiresAt: { gt: new Date() },
    };
    // 비밀번호 해시는 무거워서, 쓸 수 있는 링크인지 먼저 본다.
    const reset = await this.prisma.passwordReset.findFirst({ where });
    if (!reset) throw gone();
    const { userId, email } = reset;
    const passwordHash = await argon2.hash(password);

    await this.prisma.$transaction(async (tx) => {
      // 그사이 재발급되던 로그인까지 빠짐없이 끊으려고 회원을 잠근다. (AuthService.refresh 참고)
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      // 같은 링크가 동시에 와도 지우는 데 성공한 한 요청만 바꿀 수 있다.
      const { count: used } = await tx.passwordReset.deleteMany({ where });
      const { count: changed } = await tx.user.updateMany({
        where: { id: userId, email, passwordHash: { not: null } },
        data: { passwordHash },
      });
      if (used === 0 || changed === 0) throw gone();
      await tx.passwordReset.deleteMany({ where: { userId } });
      // 비밀번호를 알아낸 다른 사람이 들어와 있을 수 있으니 모든 기기에서 로그아웃시킨다.
      // 방금 재발급된 토큰으로 오해하지 않게(REUSE_GRACE_MS) 오래전에 끊긴 것으로 적는다.
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date(0) },
      });
      // 링크를 열었다는 것은 이 편지함의 주인이라는 뜻이다.
      await tx.verifiedEmail.upsert({
        where: { userId_email: { userId, email } },
        create: { userId, email },
        update: {},
      });
    });
  }

  // DB 연결이 끊기기 전에 보내던 메일을 마친다.
  async onModuleDestroy() {
    await Promise.all(this.sending);
  }

  private async send(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        passwordHash: true,
        oauthAccounts: { select: { provider: true } },
      },
    });
    if (!user) return;
    const token = randomBytes(32).toString('base64url');
    // 비밀번호가 없는 계정도 횟수를 세야 해서 똑같이 남긴다. 이때 token은 아무에게도 보내지 않는다.
    const id = await this.create(user.id, email, token);
    if (!id) return;
    const mail = user.passwordHash
      ? passwordResetMail(token, LINK_MINUTES, this.webOrigin)
      : socialAccountMail(
          user.oauthAccounts.map(({ provider }) => provider),
          this.webOrigin,
        );
    try {
      await this.sender.send({ id, to: email, ...mail });
    } catch (error) {
      // 받지 못한 메일 때문에 1분을 기다리지 않게 한다.
      await this.prisma.passwordReset.deleteMany({ where: { id } });
      throw error;
    }
  }

  /** 너무 자주 요청했으면 null. 남의 편지함에 메일을 쏟아붓지 못하게 한다. */
  private create(userId: string, email: string, token: string) {
    return this.prisma.$transaction(async (tx) => {
      // 동시에 눌러도 한 번에 하나씩 센다.
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      const now = Date.now();
      await tx.passwordReset.deleteMany({
        where: { userId, createdAt: { lt: new Date(now - DAY_MS) } },
      });
      const sent = await tx.passwordReset.findMany({
        where: { userId },
        select: { createdAt: true },
      });
      const isTooSoon = sent.some(
        ({ createdAt }) => now - createdAt.getTime() < RESEND_MS,
      );
      if (isTooSoon || sent.length >= MAX_PER_DAY) return null;
      const { id } = await tx.passwordReset.create({
        data: {
          userId,
          email,
          tokenHash: hashToken(token),
          expiresAt: new Date(now + LINK_MINUTES * MINUTE_MS),
        },
        select: { id: true },
      });
      return id;
    });
  }
}
