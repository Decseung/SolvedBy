import { escapeHtml, mailButton, mailLayout } from './mail-layout.js';

/** 메시지 내용은 메일에 적지 않는다. 메일은 전달되거나 다른 사람이 볼 수 있다. */
export function chatMail(
  {
    id,
    from,
    position,
  }: {
    id: string;
    /** "바다 상점에서", "민서님이"처럼 조사까지 붙인 말 */
    from: string;
    position: string;
  },
  webOrigin: string,
) {
  const subject = `${from} 메시지를 보냈어요`;
  const url = new URL(`/chats/${id}`, webOrigin).toString();
  const body = '로그인하면 읽고 답할 수 있어요.';
  const html = mailLayout(
    subject,
    `<p style="margin:16px 0 0;font-size:17px;line-height:1.6;font-weight:600">${escapeHtml(position)}</p>
<p style="margin:4px 0 0;font-size:16px;line-height:1.6;color:#535b64">${body}</p>
${mailButton(url, '대화 보기')}`,
  );
  const text = `${subject}\n\n${position}\n${body}\n\n대화 보기: ${url}\n`;
  return { subject, text, html };
}
