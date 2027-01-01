import { hkdfSync } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { OAuthFlow, SocialAccount } from './oauth.types.js';

// 로그인이나 가입 화면에서 머무를 수 있는 시간
export const OAUTH_TTL_SECONDS = 10 * 60;

/**
 * 소셜 로그인 도중에 쿠키에 담는 값을 서명한다.
 * JWT_SECRET에서 용도마다 다른 키를 만들어 쓰기 때문에, 이 토큰을 로그인 쿠키에 넣거나
 * 로그인 토큰을 여기에 넣어도 서명이 맞지 않아 거절된다.
 */
@Injectable()
export class OAuthTokens {
  readonly flow: SignedValue<OAuthFlow>;
  readonly pending: SignedValue<SocialAccount>;

  constructor(jwt: JwtService, config: ConfigService) {
    const secret = config.getOrThrow<string>('JWT_SECRET');
    this.flow = new SignedValue(jwt, deriveKey(secret, 'oauth-flow'));
    this.pending = new SignedValue(jwt, deriveKey(secret, 'oauth-pending'));
  }
}

const deriveKey = (secret: string, purpose: string) =>
  Buffer.from(hkdfSync('sha256', secret, '', `solvedby:${purpose}`, 32));

class SignedValue<T extends object> {
  constructor(
    private readonly jwt: JwtService,
    private readonly secret: Buffer,
  ) {}

  sign(value: T) {
    return this.jwt.signAsync(
      { value },
      { secret: this.secret, expiresIn: OAUTH_TTL_SECONDS },
    );
  }

  /** 서명이 다르거나 시간이 지났으면 null */
  async read(token: unknown): Promise<T | null> {
    if (typeof token !== 'string') return null;
    try {
      const { value } = await this.jwt.verifyAsync<{ value: T }>(token, {
        secret: this.secret,
      });
      return value;
    } catch {
      return null;
    }
  }
}
