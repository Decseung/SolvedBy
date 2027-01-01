import type { OAuthProvider } from '../generated/prisma/enums.js';
import { mailButton, mailLayout } from './mail-layout.js';

const PROVIDER_NAMES: Record<OAuthProvider, string> = {
  google: '구글',
  kakao: '카카오',
  github: '깃허브',
};

function write(
  title: string,
  lines: [string, string],
  url: string,
  button: string,
) {
  return {
    subject: title,
    text: `${title}\n\n${lines.join('\n')}\n\n${button}: ${url}\n`,
    html: mailLayout(
      title,
      `<p style="margin:16px 0 0;font-size:17px;line-height:1.6;font-weight:600">${lines[0]}</p>
<p style="margin:4px 0 0;font-size:16px;line-height:1.6;color:#535b64">${lines[1]}</p>
${mailButton(url, button)}`,
    ),
  };
}

export function passwordResetMail(
  token: string,
  minutes: number,
  webOrigin: string,
) {
  // # 뒤는 브라우저가 서버로 보내지 않아서 접속 기록에 남지 않는다.
  const url = new URL(`/reset-password#${token}`, webOrigin).toString();
  return write(
    '비밀번호를 새로 정해 주세요',
    [
      `${minutes}분 안에 한 번만 쓸 수 있는 링크예요.`,
      '요청한 적이 없다면 무시해도 돼요. 비밀번호는 그대로예요.',
    ],
    url,
    '새 비밀번호 정하기',
  );
}

/** 비밀번호가 없는 소셜 계정에는 재설정 링크 대신 로그인하는 방법을 알려준다. */
export function socialAccountMail(
  providers: OAuthProvider[],
  webOrigin: string,
) {
  const names = providers
    .map((provider) => PROVIDER_NAMES[provider])
    .join(', ');
  return write(
    `${names} 계정으로 로그인해 주세요`,
    [
      `${names} 계정으로 가입해서 비밀번호가 없어요.`,
      '요청한 적이 없다면 무시해도 돼요.',
    ],
    new URL('/login', webOrigin).toString(),
    '로그인하기',
  );
}
