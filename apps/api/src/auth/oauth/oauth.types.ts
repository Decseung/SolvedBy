import type { OAuthProvider } from '../../generated/prisma/enums.js';

/** provider가 확인해 준 사용자. 이메일은 provider가 확인됐다고 한 것만 담는다. */
export interface SocialAccount {
  provider: OAuthProvider;
  providerAccountId: string;
  email: string | null;
}

/** 로그인하러 나간 동안 브라우저 쿠키에 넣어 두는 값 */
export interface OAuthFlow {
  provider: OAuthProvider;
  state: string;
  codeVerifier: string;
  next: string | null;
}
