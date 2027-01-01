export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
export const FLOW_COOKIE = 'oauth_flow';
export const PENDING_COOKIE = 'oauth_pending';
export const ACCESS_TTL_SECONDS = 15 * 60;
export const REFRESH_TTL_MS = 14 * 24 * 60 * 60 * 1000;
// 탭 두 개가 동시에 재발급을 요청한 경우를 탈취로 오해하지 않기 위한 시간
export const REUSE_GRACE_MS = 10_000;
// 비밀번호를 계속 넣어보는 공격을 늦춘다. 같은 IP에서 1분에 10번까지.
export const STRICT_LIMIT = { default: { limit: 10, ttl: 60_000 } };
