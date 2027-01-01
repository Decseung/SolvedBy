// 설정이 빠졌으면 이상하게 동작하는 대신 서버가 켜지지 않게 한다.
export function validateEnv(env: Record<string, unknown>) {
  for (const key of ['DATABASE_URL', 'WEB_ORIGIN', 'JWT_SECRET']) {
    if (!env[key]) throw new Error(`환경 변수 ${key}가 필요합니다.`);
  }
  if (String(env.JWT_SECRET).length < 32) {
    throw new Error('JWT_SECRET은 32자 이상이어야 합니다.');
  }
  if (env.SMTP_URL && !env.MAIL_FROM) {
    throw new Error('SMTP_URL을 쓰려면 환경 변수 MAIL_FROM도 필요합니다.');
  }
  return env;
}
