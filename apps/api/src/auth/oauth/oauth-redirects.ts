import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { OAuthFailure } from './oauth.service.js';

/** 소셜 로그인이 끝난 뒤 돌아갈 화면 주소. 항상 WEB_ORIGIN 안에서만 만든다. */
@Injectable()
export class OAuthRedirects {
  private readonly origin: string;

  constructor(config: ConfigService) {
    this.origin = config.getOrThrow<string>('WEB_ORIGIN');
  }

  login(next: string | null, error?: OAuthFailure) {
    return this.to('/login', { error, next });
  }

  signup(next: string | null) {
    return this.to('/signup/social', { next });
  }

  private to(path: string, params: Record<string, string | null | undefined>) {
    const url = new URL(path, this.origin);
    for (const [key, value] of Object.entries(params)) {
      if (value) url.searchParams.set(key, value);
    }
    return url.toString();
  }
}
