import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuthProvider } from '../../generated/prisma/enums.js';
import {
  OAUTH_PROVIDERS,
  type OAuthProviders,
  toAccountId,
  toEmail,
} from './oauth-providers.js';
import type { SocialAccount } from './oauth.types.js';

const TIMEOUT_MS = 5000;

/** 로그에 남겨도 되는 이유만 담는다. provider가 보낸 내용이나 토큰은 넣지 않는다. */
export class OAuthError extends Error {}

/** provider와 직접 통신한다. access token은 이 안에서만 쓰고 어디에도 저장하지 않는다. */
@Injectable()
export class OAuthClient {
  constructor(
    private readonly config: ConfigService,
    @Inject(OAUTH_PROVIDERS) private readonly providers: OAuthProviders,
  ) {
    const off = Object.values(OAuthProvider).filter((p) => !this.isEnabled(p));
    if (off.length > 0) {
      new Logger(OAuthClient.name).log(
        `설정이 없어 꺼진 소셜 로그인: ${off.join(', ')}`,
      );
    }
  }

  isEnabled(provider: OAuthProvider) {
    return this.credentials(provider) !== null;
  }

  authorizeUrl(provider: OAuthProvider, state: string, codeChallenge: string) {
    const { authorizeUrl, scope } = this.providers[provider];
    const url = new URL(authorizeUrl);
    url.search = new URLSearchParams({
      client_id: this.requireCredentials(provider).id,
      redirect_uri: this.redirectUri(provider),
      response_type: 'code',
      ...(scope && { scope }),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    }).toString();
    return url.toString();
  }

  /** 콜백으로 받은 code로 누구인지 확인한다. */
  async fetchAccount(
    provider: OAuthProvider,
    code: string,
    codeVerifier: string,
  ): Promise<SocialAccount> {
    const { tokenUrl, profileUrls, profile } = this.providers[provider];
    const { id, secret } = this.requireCredentials(provider);
    const token = await this.request('token', tokenUrl, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: id,
        client_secret: secret,
        redirect_uri: this.redirectUri(provider),
        code,
        code_verifier: codeVerifier,
      }),
    });
    // 깃허브는 실패해도 200으로 오류 내용을 줄 수 있어서 토큰이 있는지 직접 확인한다.
    const { access_token: accessToken, token_type: type } = token as Record<
      string,
      unknown
    >;
    if (
      typeof accessToken !== 'string' ||
      !/^[\x21-\x7e]+$/.test(accessToken) ||
      typeof type !== 'string' ||
      type.toLowerCase() !== 'bearer'
    ) {
      throw new OAuthError('token: 형식이 다름');
    }

    const bodies = await Promise.all(
      profileUrls.map((url) =>
        this.request('profile', url, {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      ),
    );
    const found = profile(...bodies);
    const providerAccountId = toAccountId(found.id);
    if (!providerAccountId) throw new OAuthError('profile: 고유 번호가 없음');
    return { provider, providerAccountId, email: toEmail(found.email) };
  }

  private async request(
    step: 'token' | 'profile',
    url: string,
    init: RequestInit,
  ): Promise<object> {
    let response: Response;
    let body: unknown;
    try {
      response = await fetch(url, {
        ...init,
        headers: {
          ...init.headers,
          Accept: 'application/json',
          'User-Agent': 'SolvedBy',
        },
        // 비밀 키와 토큰이 다른 주소로 따라가지 않게 한다.
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      body = await response.json();
    } catch (error) {
      // 원래 오류의 글에는 응답 내용이 섞일 수 있어서 종류만 남긴다.
      const name = error instanceof Error ? error.name : 'unknown';
      throw new OAuthError(`${step}: ${name}`);
    }
    if (!response.ok) throw new OAuthError(`${step}: HTTP ${response.status}`);
    if (typeof body !== 'object' || body === null) {
      throw new OAuthError(`${step}: 형식이 다름`);
    }
    return body;
  }

  private redirectUri(provider: OAuthProvider) {
    return new URL(
      `/auth/oauth/${provider}/callback`,
      this.config.getOrThrow<string>('WEB_ORIGIN'),
    ).toString();
  }

  private requireCredentials(provider: OAuthProvider) {
    const credentials = this.credentials(provider);
    if (!credentials) throw new OAuthError('설정이 없음');
    return credentials;
  }

  private credentials(provider: OAuthProvider) {
    const prefix = provider.toUpperCase();
    const id = this.config.get<string>(`${prefix}_CLIENT_ID`);
    const secret = this.config.get<string>(`${prefix}_CLIENT_SECRET`);
    return id && secret ? { id, secret } : null;
  }
}
