import { OfferMailType, OfferStatus } from '../generated/prisma/enums.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface OfferMailData {
  type: OfferMailType;
  position: string;
  status: OfferStatus;
  expiresAt: Date;
  companyName: string;
  candidateName: string;
}

const formatDay = (date: Date) =>
  new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'long',
    day: 'numeric',
  }).format(date);

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ]!,
  );

function write(offer: OfferMailData, now: Date) {
  const { type, status, companyName, candidateName } = offer;
  const deadline = `${formatDay(offer.expiresAt)}까지 답할 수 있어요.`;
  if (type === OfferMailType.RECEIVED) {
    return {
      subject: `${companyName}에서 오퍼가 왔어요`,
      body: deadline,
      button: '오퍼 보기',
    };
  }
  if (type === OfferMailType.REMINDER) {
    // 서버가 꺼져 있다가 늦게 보낼 수도 있어서, 남은 날은 보낼 때 센다.
    const days = Math.ceil(
      (offer.expiresAt.getTime() - now.getTime()) / DAY_MS,
    );
    return {
      subject: `${companyName}의 오퍼, 답할 날이 ${days}일 남았어요`,
      body: deadline,
      button: '오퍼 보고 답하기',
    };
  }
  // 연락처는 메일에 적지 않는다. 메일은 전달되거나 다른 사람이 볼 수 있다.
  return status === OfferStatus.ACCEPTED
    ? {
        subject: `${candidateName}님이 오퍼를 수락했어요`,
        body: '로그인하면 연락처를 볼 수 있어요.',
        button: '연락처 보기',
      }
    : {
        subject: `${candidateName}님이 오퍼를 거절했어요`,
        body: '다른 카드도 둘러보세요.',
        button: '보낸 오퍼 보기',
      };
}

/** 메일 제목과 내용. 이름과 포지션은 사용자가 쓴 글이라 HTML에서는 반드시 바꿔 넣는다. */
export function offerMail(offer: OfferMailData, webOrigin: string, now: Date) {
  const { subject, body, button } = write(offer, now);
  const url = new URL('/offers', webOrigin).toString();
  // 메일 앱은 CSS 파일이나 flex를 지원하지 않는 곳이 많아서 표와 style 속성만 쓴다.
  const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;background:#fff1e6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff1e6">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:24px;font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#14181c;word-break:keep-all;overflow-wrap:anywhere">
<tr><td style="padding:32px 28px">
<p style="margin:0;font-size:16px;font-weight:700;color:#0c5b45">SolvedBy</p>
<h1 style="margin:20px 0 0;font-size:24px;line-height:1.4">${escapeHtml(subject)}</h1>
<p style="margin:16px 0 0;font-size:17px;line-height:1.6;font-weight:600">${escapeHtml(offer.position)}</p>
<p style="margin:4px 0 0;font-size:16px;line-height:1.6;color:#535b64">${escapeHtml(body)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px"><tr><td style="background:#084232;border-radius:12px">
<a href="${escapeHtml(url)}" style="display:inline-block;padding:15px 24px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">${button}</a>
</td></tr></table>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  const text = `${subject}\n\n${offer.position}\n${body}\n\n${button}: ${url}\n`;
  return { subject, text, html };
}
