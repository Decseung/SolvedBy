import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { isUniqueViolation } from '../../common/is-unique-violation.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { OAuthProvider } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { hashToken } from '../hash-token.js';
import type { SocialAccount } from '../oauth/oauth.types.js';

const loginMethods = {
  passwordHash: true,
  oauthAccounts: { select: { provider: true, providerAccountId: true } },
} satisfies Prisma.UserSelect;

@Injectable()
export class AccountService {
  constructor(private readonly prisma: PrismaService) {}

  async find(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, ...loginMethods },
    });
    if (!user) throw new UnauthorizedException('로그인이 필요합니다.');
    return {
      email: user.email,
      hasPassword: user.passwordHash !== null,
      linked: user.oauthAccounts.map(({ provider }) => provider),
    };
  }

  /** 비밀번호를 바꾸고, 지금 쓰는 기기만 남기고 모두 로그아웃시킨다. */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    refreshToken: unknown,
  ) {
    const oldHash = await this.checkPassword(userId, currentPassword);
    if (!oldHash) {
      throw new ConflictException('비밀번호 없이 쓰는 계정입니다.');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestException('지금과 다른 비밀번호를 적어 주세요.');
    }
    const passwordHash = await argon2.hash(newPassword);
    await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      const { count } = await tx.user.updateMany({
        // 그사이 다른 곳에서 비밀번호를 바꿨으면 덮어쓰지 않는다.
        where: { id: userId, passwordHash: oldHash },
        data: { passwordHash },
      });
      if (count === 0) {
        throw new ConflictException('비밀번호가 방금 바뀌었습니다.');
      }
      const current =
        typeof refreshToken === 'string'
          ? await tx.refreshToken.findFirst({
              where: { userId, tokenHash: hashToken(refreshToken) },
              select: { familyId: true },
            })
          : null;
      await tx.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(current && { familyId: { not: current.familyId } }),
        },
        // 방금 재발급된 토큰으로 오해하지 않게(REUSE_GRACE_MS) 오래전에 끊긴 것으로 적는다.
        data: { revokedAt: new Date(0) },
      });
      // 메일로 보내 둔 재설정 링크도 쓸 수 없게 한다.
      await tx.passwordReset.deleteMany({ where: { userId } });
    });
  }

  /** 성공하거나 이미 연결돼 있으면 null, 연결할 수 없으면 그 이유 */
  async link(
    userId: string,
    { provider, providerAccountId, email }: SocialAccount,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const { oauthAccounts } = await this.lockUser(tx, userId);
        const same = oauthAccounts.find(
          (linked) => linked.provider === provider,
        );
        if (same) {
          return same.providerAccountId === providerAccountId
            ? null
            : ('link_exists' as const);
        }
        await tx.oAuthAccount.create({
          data: { userId, provider, providerAccountId },
        });
        // provider가 확인한 주소이므로 인증번호를 다시 묻지 않는다.
        if (email) {
          await tx.verifiedEmail.upsert({
            where: { userId_email: { userId, email } },
            create: { userId, email },
            update: {},
          });
        }
        return null;
      });
    } catch (error) {
      // 다른 회원이 이미 쓰고 있는 소셜 계정이다.
      if (isUniqueViolation(error)) return 'link_taken' as const;
      throw error;
    }
  }

  async unlink(userId: string, provider: OAuthProvider) {
    await this.prisma.$transaction(async (tx) => {
      // 두 개를 동시에 끊어 로그인 방법이 하나도 남지 않는 일을 막으려고 잠근다.
      const { passwordHash, oauthAccounts } = await this.lockUser(tx, userId);
      if (!oauthAccounts.some((linked) => linked.provider === provider)) {
        throw new NotFoundException('연결된 계정이 아닙니다.');
      }
      if (!passwordHash && oauthAccounts.length === 1) {
        throw new ConflictException(
          '하나 남은 로그인 방법이라 연결을 끊을 수 없습니다.',
        );
      }
      await tx.oAuthAccount.deleteMany({ where: { userId, provider } });
    });
  }

  /** 카드, 회사, 오퍼, 로그인 기록까지 모두 함께 지워진다. */
  async remove(userId: string, password: string | undefined) {
    await this.checkPassword(userId, password);
    await this.prisma.user.deleteMany({ where: { id: userId } });
  }

  /** 비밀번호가 맞으면 저장된 해시, 비밀번호가 없는 계정이면 null */
  private async checkPassword(userId: string, password: string | undefined) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (!user) throw new UnauthorizedException('로그인이 필요합니다.');
    if (!user.passwordHash) return null;
    if (!password || !(await argon2.verify(user.passwordHash, password))) {
      // 401이면 화면이 로그인이 끝난 줄 알고 재발급을 시도한다.
      throw new BadRequestException('지금 비밀번호가 맞지 않습니다.');
    }
    return user.passwordHash;
  }

  private async lockUser(tx: Prisma.TransactionClient, userId: string) {
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: loginMethods,
    });
    if (!user) throw new UnauthorizedException('로그인이 필요합니다.');
    return user;
  }
}
