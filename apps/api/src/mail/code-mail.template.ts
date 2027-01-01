import { mailLayout } from './mail-layout.js';

/** 이메일 인증번호 메일. 휴대폰 알림만 봐도 옮겨 적을 수 있게 제목에도 번호를 넣는다. */
export function codeMail(code: string, minutes: number) {
  const guide = `${minutes}분 안에 입력해 주세요.`;
  const warning =
    '요청한 적이 없다면 무시해도 돼요. 번호는 다른 사람에게 알려주지 마세요.';
  return {
    subject: `인증번호 ${code}`,
    text: `SolvedBy 인증번호: ${code}\n${guide}\n\n${warning}\n`,
    html: mailLayout(
      '이메일 인증번호',
      `<p style="margin:20px 0 0;padding:18px 0;background:#f4f5f6;border-radius:12px;text-align:center;font-size:32px;line-height:1.2;font-weight:700;letter-spacing:6px">${code}</p>
<p style="margin:16px 0 0;font-size:17px;line-height:1.6;font-weight:600">${guide}</p>
<p style="margin:4px 0 0;font-size:16px;line-height:1.6;color:#535b64">${warning}</p>`,
    ),
  };
}
