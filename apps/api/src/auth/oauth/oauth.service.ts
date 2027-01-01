import {
  createHash,
  randomBytes,
  timingSafeEqual,
  type BinaryLike,
} from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { OAuthProvider } from '../../generated/prisma/enums.js';
import { AuthService } from '../auth.service.js';
import type { SessionTokens } from '../auth.types.js';
import { OAuthClient, OAuthError } from './oauth-client.js';
import { OAuthTokens } from './oauth-tokens.js';
import type { OAuthFlow } from './oauth.types.js';

export type OAuthFailure =
  'oauth_unavailable' | 'oauth_cancelled' | 'oauth_failed' | 'email_exists';

type CallbackResult =
  | { type: 'login'; tokens: SessionTokens }
  | { type: 'signup'; pendingToken: string }
  | { type: 'error'; error: OAuthFailure };

const failed = (error: OAuthFailure): CallbackResult => ({
  type: 'error',
  error,
});

const sha256 = (value: BinaryLike) =>
  createHash('sha256').update(value).digest();

// 길이가 달라도 비교할 수 있게 해시로 맞춘 뒤, 걸리는 시간이 같은 비교를 쓴다.
const isSame = (a: unknown, b: string) =>
  typeof a === 'string' && timingSafeEqual(sha256(a), sha256(b));

@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);

  constructor(
    private readonly auth: AuthService,
    private readonly client: OAuthClient,
    private readonly tokens: OAuthTokens,
  ) {}

  /** provider로 보낼 주소와 쿠키에 담을 값. 설정이 없는 provider면 null */
  async start(provider: OAuthProvider, next: string | null) {
    if (!this.client.isEnabled(provider)) return null;
    const state = randomBytes(32).toString('base64url');
    const codeVerifier = randomBytes(32).toString('base64url');
    return {
      url: this.client.authorizeUrl(
        provider,
        state,
        sha256(codeVerifier).toString('base64url'),
      ),
      flowToken: await this.tokens.flow.sign({
        provider,
        state,
        codeVerifier,
        next,
      }),
    };
  }

  async finish(
    provider: string,
    flow: OAuthFlow | null,
    query: Record<string, unknown>,
  ): Promise<CallbackResult> {
    if (!flow || flow.provider !== provider) return failed('oauth_failed');
    // 취소는 안내만 하고 끝나서 state를 보지 않는다. 카카오 문서의 취소 응답에는 state가 없다.
    if (query.error === 'access_denied') return failed('oauth_cancelled');
    // 이 브라우저가 시작한 로그인이 맞는지 확인한다. 남이 만든 콜백 주소는 여기서 막힌다.
    if (!isSame(query.state, flow.state)) return failed('oauth_failed');
    if (query.error !== undefined || typeof query.code !== 'string')
      return failed('oauth_failed');

    try {
      const account = await this.client.fetchAccount(
        flow.provider,
        query.code,
        flow.codeVerifier,
      );
      const tokens = await this.auth.loginWithSocial(account);
      if (tokens) return { type: 'login', tokens };
      // 이메일 가입은 주소 주인인지 확인하지 않는다. 자동으로 합치면 남의 계정에 들어갈 수 있다.
      if (account.email && (await this.auth.isEmailTaken(account.email)))
        return failed('email_exists');
      return {
        type: 'signup',
        pendingToken: await this.tokens.pending.sign(account),
      };
    } catch (error) {
      // 다른 오류의 글에는 이메일 같은 값이 섞일 수 있어서 종류만 남긴다.
      const reason =
        error instanceof OAuthError
          ? error.message
          : `내부 오류: ${error instanceof Error ? error.name : 'unknown'}`;
      this.logger.warn(`${flow.provider} 로그인 실패 (${reason})`);
      return failed('oauth_failed');
    }
  }
}
