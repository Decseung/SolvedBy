import { escapeHtml, mailButton, mailLayout } from './mail-layout.js';

export interface ModerationNotice {
  title: string;
  /** 운영자가 적은 이유. 조치를 풀었을 때는 없다 */
  reason?: string;
  body: string;
  /** 메일의 버튼이 여는 화면 */
  path: string;
  button: string;
}

/** 운영자가 카드나 오퍼를 내리거나 계정을 정지했을 때, 또는 풀었을 때 보내는 메일 */
export function moderationMail(
  { title, reason, body, path, button }: ModerationNotice,
  webOrigin: string,
) {
  const url = new URL(path, webOrigin).toString();
  const why = reason ? `이유: ${reason}` : '';
  return {
    subject: title,
    text: [title, why, body, `${button}: ${url}`].filter(Boolean).join('\n\n'),
    html: mailLayout(
      title,
      `${why && `<p style="margin:16px 0 0;font-size:17px;line-height:1.6;font-weight:600;white-space:pre-line">${escapeHtml(why)}</p>`}
<p style="margin:8px 0 0;font-size:17px;line-height:1.6">${escapeHtml(body)}</p>
${mailButton(url, button)}`,
    ),
  };
}
