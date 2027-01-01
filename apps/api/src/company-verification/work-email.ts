// 누구나 만들 수 있는 이메일이라 그 회사 사람이라는 근거가 되지 않는다.
const PERSONAL = new Set([
  'gmail.com',
  'naver.com',
  'daum.net',
  'hanmail.net',
  'kakao.com',
  'nate.com',
  'outlook.com',
  'outlook.kr',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'me.com',
  'yahoo.com',
  'proton.me',
]);

/** 이메일이 회사 홈페이지와 같은 도메인인지. 운영자가 판단할 때 참고한다. */
export function emailKind(email: string, website: string | null) {
  const domain = email.split('@').at(-1)!;
  if (PERSONAL.has(domain)) return 'personal' as const;
  const host =
    website &&
    URL.parse(website)
      ?.hostname.toLowerCase()
      .replace(/^www\./, '');
  return host &&
    (host === domain ||
      host.endsWith(`.${domain}`) ||
      domain.endsWith(`.${host}`))
    ? ('matches' as const)
    : ('different' as const);
}
