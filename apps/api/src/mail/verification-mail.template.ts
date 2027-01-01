import { escapeHtml, mailButton, mailLayout } from './mail-layout.js';

/** 기업 확인 결과 메일. reason이 있으면 돌려보낸 것이다. */
export function verificationMail(
  companyName: string,
  reason: string | null,
  url: string,
) {
  const title = reason ? '기업 확인을 마치지 못했어요' : '기업 확인이 끝났어요';
  const text = reason ?? '이제 지원자에게 오퍼를 보낼 수 있어요.';
  const label = reason ? '고쳐서 다시 신청하기' : '내 회사 보기';
  return {
    subject: title,
    text: `${companyName}\n${title}\n${text}\n\n${label}: ${url}\n`,
    html: mailLayout(
      title,
      `<p style="margin:16px 0 0;font-size:17px;line-height:1.6;font-weight:600">${escapeHtml(companyName)}</p>
<p style="margin:4px 0 0;font-size:17px;line-height:1.6;white-space:pre-line">${escapeHtml(text)}</p>
${mailButton(url, label)}`,
    ),
  };
}
