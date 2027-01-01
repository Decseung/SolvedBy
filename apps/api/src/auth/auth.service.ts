import { randomBytes, randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { isUniqueViolation } from '../common/is-unique-violation.js';
import { companyFields } from '../company/company-fields.js';
import type { Prisma } from '../generated/prisma/client.js';
import { UserRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { REFRESH_TTL_MS, REUSE_GRACE_MS } from './auth.constants.js';
import type { AccessPayload, AuthUser, SessionTokens } from './auth.types.js';
import { AccountTypeDto } from './dto/account-type.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { SignupDto } from './dto/signup.dto.js';
import { hashToken } from './hash-token.js';
import type { SocialAccount } from './oauth/oauth.types.js';

const publicUser = {
  id: true,
  email: true,
  role: true,
  isAdmin: true,
  company: { select: companyFields },
  verifiedEmails: { select: { email: true } },
} satisfies Prisma.UserSelect;

const toPublicUser = ({
  verifiedEmails,
  ...user
}: Prisma.UserGetPayload<{ select: typeof publicUser }>) => ({
  ...user,
  verifiedEmails: verifiedEmails.map(({ email }) => email),
});

const accountType = ({
  role,
  companyName,
}: Pick<AccountTypeDto, 'role' | 'companyName'>) => ({
  role,
  // 동의하지 않은 요청은 DTO에서 이미 막혔다.
  termsAgreedAt: new Date(),
  ...(role === UserRole.COMPANY &&
    companyName && { company: { create: { name: companyName } } }),
});

@Injectable()
export class AuthService {
  // 없는 이메일이거나 비밀번호가 없는 소셜 계정이어도 똑같이 비밀번호 검사를 해서, 응답 시간으로 가입 여부를 알 수 없게 한다.
  private readonly dummyHash = argon2.hash(randomUUID());

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async signup({ email, password, role, companyName }: SignupDto) {
    const passwordHash = await argon2.hash(password);
    try {
      const user = await this.prisma.user.create({
        data: { email, passwordHash, ...accountType({ role, companyName }) },
        select: publicUser,
      });
      return {
        user: toPublicUser(user),
        tokens: await this.startSession(user),
      };
    } catch (error) {
      // 먼저 조회하지 않고 DB의 unique 제약에 맡겨야 동시에 가입해도 안전하다.
      if (isUniqueViolation(error)) {
        throw new ConflictException('이미 가입된 이메일입니다.');
      }
      throw error;
    }
  }

  async login({ email, password }: LoginDto) {
    const found = await this.prisma.user.findUnique({
      where: { email },
      select: {
        ...publicUser,
        passwordHash: true,
        suspendedAt: true,
        suspendReason: true,
      },
    });
    const matches = await argon2.verify(
      found?.passwordHash ?? (await this.dummyHash),
      password,
    );
    if (!found?.passwordHash || !matches) {
      throw new UnauthorizedException(
        '이메일 또는 비밀번호가 올바르지 않습니다.',
      );
    }
    const { passwordHash: _, suspendedAt, suspendReason, ...user } = found;
    // 비밀번호가 맞은 본인에게만 이유를 알려준다.
    if (suspendedAt) {
      throw new ForbiddenException(
        `이용이 정지된 계정이에요. 이유: ${suspendReason}`,
      );
    }
    return {
      user: toPublicUser(user),
      tokens: await this.startSession(user),
    };
  }

  /** 이미 연결된 소셜 계정이면 로그인시키고, 처음 온 계정이면 null. 정지된 계정은 로그인시키지 않는다. */
  async loginWithSocial({
    provider,
    providerAccountId,
  }: SocialAccount): Promise<SessionTokens | 'suspended' | null> {
    const linked = await this.prisma.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: { provider, providerAccountId },
      },
      select: {
        user: { select: { id: true, role: true, suspendedAt: true } },
      },
    });
    if (linked?.user.suspendedAt) return 'suspended';
    return linked && this.startSession(linked.user);
  }

  async signupWithSocial(
    { provider, providerAccountId, email }: SocialAccount,
    type: AccountTypeDto,
  ) {
    try {
      // 회원과 연결을 한 번에 저장한다. 하나라도 겹치면 둘 다 저장되지 않는다.
      const user = await this.prisma.user.create({
        data: {
          email,
          ...accountType(type),
          oauthAccounts: { create: { provider, providerAccountId } },
          // provider가 확인한 주소만 넘어오므로 인증번호를 다시 묻지 않는다.
          ...(email && { verifiedEmails: { create: { email } } }),
        },
        select: publicUser,
      });
      return {
        user: toPublicUser(user),
        tokens: await this.startSession(user),
      };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      throw new ConflictException(
        email && (await this.isEmailTaken(email))
          ? '이미 가입된 이메일입니다.'
          : '이미 가입된 계정입니다. 다시 로그인해 주세요.',
      );
    }
  }

  async isEmailTaken(email: string) {
    return (await this.prisma.user.count({ where: { email } })) > 0;
  }

  async refresh(token: string | undefined) {
    const saved = token
      ? await this.prisma.refreshToken.findUnique({
          where: { tokenHash: hashToken(token) },
          include: {
            user: { select: { id: true, role: true, suspendedAt: true } },
          },
        })
      : null;
    if (!saved || saved.expiresAt <= new Date() || saved.user.suspendedAt) {
      throw new UnauthorizedException('다시 로그인해 주세요.');
    }

    if (saved.revokedAt) {
      if (Date.now() - saved.revokedAt.getTime() < REUSE_GRACE_MS) {
        throw new ConflictException('이미 재발급된 요청입니다.');
      }
      // 이미 쓴 토큰이 한참 뒤에 또 왔다면 복사됐을 수 있으니 그 로그인을 모두 끊는다.
      await this.revokeFamily(saved.familyId);
      throw new UnauthorizedException('다시 로그인해 주세요.');
    }

    const next = await this.prisma.$transaction(async (tx) => {
      // 비밀번호 재설정이 모든 로그인을 끊는 중이면 기다린다. 아니면 지금 만드는 토큰이 살아남는다.
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${saved.userId}::uuid FOR KEY SHARE`;
      // 동시에 들어와도 DB에서 한 요청만 count 1을 받는다.
      const { count } = await tx.refreshToken.updateMany({
        where: { id: saved.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (count === 0) {
        throw new ConflictException('이미 재발급된 요청입니다.');
      }
      return this.createRefreshToken(tx, saved.userId, saved.familyId);
    });
    return { access: await this.signAccess(saved.user), refresh: next };
  }

  /** 재발급 쿠키로 지금 로그인한 회원을 찾는다. 로그인이 끝났으면 null */
  async sessionUserId(token: unknown) {
    if (typeof token !== 'string') return null;
    const saved = await this.prisma.refreshToken.findFirst({
      where: {
        tokenHash: hashToken(token),
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { userId: true },
    });
    return saved?.userId ?? null;
  }

  async logout(token: string | undefined) {
    if (!token) return;
    const saved = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (saved) await this.revokeFamily(saved.familyId);
  }

  async me(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: publicUser,
    });
    if (!user) throw new UnauthorizedException('로그인이 필요합니다.');
    return toPublicUser(user);
  }

  private async startSession(user: AuthUser): Promise<SessionTokens> {
    return {
      access: await this.signAccess(user),
      refresh: await this.createRefreshToken(
        this.prisma,
        user.id,
        randomUUID(),
      ),
    };
  }

  private signAccess({ id, role }: AuthUser) {
    const payload: AccessPayload = { sub: id, role };
    return this.jwt.signAsync(payload);
  }

  private async createRefreshToken(
    db: Prisma.TransactionClient,
    userId: string,
    familyId: string,
  ) {
    const token = randomBytes(32).toString('base64url');
    await db.refreshToken.create({
      data: {
        userId,
        familyId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
    return token;
  }

  private revokeFamily(familyId: string) {
    return this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
