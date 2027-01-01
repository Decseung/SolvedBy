import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';
import {
  ACCESS_COOKIE,
  ACCESS_TTL_SECONDS,
  REFRESH_COOKIE,
  REFRESH_TTL_MS,
} from './auth.constants.js';
import { OAUTH_TTL_SECONDS } from './oauth/oauth-tokens.js';
import type { SessionTokens } from './auth.types.js';

/** 로그인과 관련된 쿠키를 모두 같은 보안 설정으로 만든다. */
@Injectable()
export class AuthCookies {
  readonly options: CookieOptions;

  constructor(config: ConfigService) {
    this.options = {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.get('NODE_ENV') === 'production',
    };
  }

  setSession(res: Response, { access, refresh }: SessionTokens) {
    res.cookie(ACCESS_COOKIE, access, {
      ...this.options,
      path: '/',
      maxAge: ACCESS_TTL_SECONDS * 1000,
    });
    // 재발급 토큰은 /auth 요청에만 실려 가게 해서 노출을 줄인다.
    res.cookie(REFRESH_COOKIE, refresh, {
      ...this.options,
      path: '/auth',
      maxAge: REFRESH_TTL_MS,
    });
  }

  /** 소셜 로그인 도중에만 쓰는 쿠키. /auth/oauth 요청에만 실려 간다. */
  setOAuth(res: Response, name: string, value: string) {
    res.cookie(name, value, {
      ...this.options,
      path: '/auth/oauth',
      maxAge: OAUTH_TTL_SECONDS * 1000,
    });
  }

  clearOAuth(res: Response, name: string) {
    res.clearCookie(name, { ...this.options, path: '/auth/oauth' });
  }

  clearSession(res: Response) {
    res.clearCookie(ACCESS_COOKIE, { ...this.options, path: '/' });
    res.clearCookie(REFRESH_COOKIE, { ...this.options, path: '/auth' });
  }
}
