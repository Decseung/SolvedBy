import { isEmail } from 'class-validator';
import { normalizeEmail } from '../../common/email.js';
import type { OAuthProvider } from '../../generated/prisma/enums.js';

export interface OAuthProviderDefinition {
  authorizeUrl: string;
  tokenUrl: string;
  /** 비우면 provider 콘솔에서 설정한 기본 동의 항목을 쓴다. */
  scope?: string;
  /** 주소마다 access token을 붙여 읽은 JSON을 profile에 순서대로 넘긴다. */
  profileUrls: string[];
  profile: (...bodies: unknown[]) => { id: unknown; email: unknown };
}

export type OAuthProviders = Record<OAuthProvider, OAuthProviderDefinition>;

/** 테스트에서 가짜 provider로 바꿀 수 있게 하는 이름. 환경 변수로는 바꿀 수 없다. */
export const OAUTH_PROVIDERS = Symbol('OAUTH_PROVIDERS');

const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)[key]
    : undefined;

// 세 곳 모두 PKCE S256을 지원한다.
// 구글과 카카오는 /.well-known/openid-configuration, 깃허브는 OAuth 앱 문서에서 확인했다.
export const oauthProviders: OAuthProviders = {
  google: {
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'openid email',
    profileUrls: ['https://openidconnect.googleapis.com/v1/userinfo'],
    profile: (user) => ({
      id: field(user, 'sub'),
      email: field(user, 'email_verified') === true && field(user, 'email'),
    }),
  },
  kakao: {
    authorizeUrl: 'https://kauth.kakao.com/oauth/authorize',
    tokenUrl: 'https://kauth.kakao.com/oauth/token',
    // scope를 보내지 않는다. 콘솔에서 켜지 않은 이메일을 요청하면 로그인 자체가 막힌다(KOE205).
    profileUrls: ['https://kapi.kakao.com/v2/user/me'],
    profile: (user) => {
      const account = field(user, 'kakao_account');
      return {
        id: field(user, 'id'),
        email:
          field(account, 'is_email_valid') === true &&
          field(account, 'is_email_verified') === true &&
          field(account, 'email'),
      };
    },
  },
  github: {
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scope: 'user:email',
    // /user의 email은 공개용이라 확인됐는지 알 수 없어서 목록을 따로 읽는다.
    profileUrls: [
      'https://api.github.com/user',
      'https://api.github.com/user/emails?per_page=100',
    ],
    profile: (user, emails) => ({
      id: field(user, 'id'),
      email:
        Array.isArray(emails) &&
        field(
          emails.find(
            (item) =>
              field(item, 'primary') === true &&
              field(item, 'verified') === true,
          ),
          'email',
        ),
    }),
  },
};

/** 고유 번호를 문자열로 통일한다. 형식이 이상하면 null */
export function toAccountId(id: unknown) {
  if (typeof id === 'string' && id.length > 0 && id.length <= 255) return id;
  return Number.isSafeInteger(id) ? String(id) : null;
}

export function toEmail(email: unknown) {
  if (typeof email !== 'string') return null;
  const normalized = normalizeEmail(email);
  return normalized.length <= 254 && isEmail(normalized) ? normalized : null;
}
