import { CoffeeChatMode } from '../generated/prisma/enums.js';
import { mailButton, mailLayout } from './mail-layout.js';

const formatter = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', ...options });
const day = formatter({ dateStyle: 'short' });
const time = formatter({
  month: 'long',
  day: 'numeric',
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

/** 만나는 곳은 적지 않는다. 메일은 전달되거나 다른 사람이 볼 수 있다. */
export function coffeeChatMail(
  {
    chatId,
    name,
    mode,
    pickedAt,
  }: {
    chatId: string;
    /** 상대의 이름. "바다 상점", "민서님" */
    name: string;
    mode: CoffeeChatMode;
    pickedAt: Date;
  },
  webOrigin: string,
  now: Date,
) {
  // 서버가 꺼져 있다가 늦게 보낼 수도 있다.
  const when = day.format(now) === day.format(pickedAt) ? '오늘' : '내일';
  const subject = `${when} ${name} 커피챗이 있어요`;
  const url = new URL(`/chats/${chatId}`, webOrigin).toString();
  const at = `${time.format(pickedAt)} · ${mode === CoffeeChatMode.ONLINE ? '온라인' : '만나서'}`;
  const body =
    mode === CoffeeChatMode.ONLINE
      ? '못 하게 되면 대화에서 미리 취소해 주세요.'
      : '만나는 곳은 대화에 있어요. 못 가게 되면 미리 취소해 주세요.';
  const html = mailLayout(
    subject,
    `<p style="margin:16px 0 0;font-size:17px;line-height:1.6;font-weight:600">${at}</p>
<p style="margin:4px 0 0;font-size:16px;line-height:1.6;color:#535b64">${body}</p>
${mailButton(url, '대화 보기')}`,
  );
  const text = `${subject}\n\n${at}\n${body}\n\n대화 보기: ${url}\n`;
  return { subject, text, html };
}
