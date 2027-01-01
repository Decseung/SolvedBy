import { OfferMailType, OfferStatus } from '../generated/prisma/enums.js';
import { escapeHtml, mailLayout } from './mail-layout.js';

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
  const html = mailLayout(
    subject,
    `<p style="margin:16px 0 0;font-size:17px;line-height:1.6;font-weight:600">${escapeHtml(offer.position)}</p>
<p style="margin:4px 0 0;font-size:16px;line-height:1.6;color:#535b64">${escapeHtml(body)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px"><tr><td style="background:#084232;border-radius:12px">
<a href="${escapeHtml(url)}" style="display:inline-block;padding:15px 24px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">${button}</a>
</td></tr></table>`,
  );
  const text = `${subject}\n\n${offer.position}\n${body}\n\n${button}: ${url}\n`;
  return { subject, text, html };
}
