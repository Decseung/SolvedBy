import { Prisma } from '../generated/prisma/client.js';
import {
  CoffeeChatMode,
  CoffeeChatStatus,
  OfferStatus,
  type UserRole,
} from '../generated/prisma/enums.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MAX_AHEAD_MS = 60 * DAY_MS;

const coffeeChatFields = {
  id: true,
  requester: true,
  mode: true,
  place: true,
  slots: true,
  status: true,
  pickedAt: true,
} satisfies Prisma.CoffeeChatSelect;
export type CoffeeChat = Prisma.CoffeeChatGetPayload<{
  select: typeof coffeeChatFields;
}>;

/**
 * 답을 기다리거나 시간이 정해진 커피챗. 대화마다 많아야 하나다.
 * 고를 시간이 모두 지났거나 만난 뒤에는 저절로 끝난 것으로 본다.
 */
export async function findActiveCoffeeChat(
  client: Prisma.TransactionClient,
  offerId: string,
  now: Date,
): Promise<CoffeeChat | null> {
  const latest = await client.coffeeChat.findFirst({
    where: {
      offerId,
      status: { in: [CoffeeChatStatus.PENDING, CoffeeChatStatus.ACCEPTED] },
    },
    orderBy: { createdAt: 'desc' },
    select: coffeeChatFields,
  });
  if (!latest) return null;
  const isActive = latest.pickedAt
    ? // 약속 장소를 찾아가는 동안에도 볼 수 있게 시작하고 한 시간까지 남긴다.
      latest.pickedAt.getTime() + HOUR_MS > now.getTime()
    : latest.slots.some((slot) => slot > now);
  return isActive ? latest : null;
}

/** 답하지 않은 오퍼는 기한이 지나면 대화가 끝나므로, 그 전에 만나야 한다. */
export const coffeeChatUntil = (
  offer: { status: OfferStatus; expiresAt: Date },
  now: Date,
) =>
  offer.status === OfferStatus.PENDING
    ? offer.expiresAt
    : new Date(now.getTime() + MAX_AHEAD_MS);

/**
 * 약속을 알릴 시각. 하루 전이면 약속과 같은 시각이라 한밤중에 메일이 가지 않는다.
 * 하루도 안 남은 약속은 방금 정한 것이라 알리지 않는다.
 */
export function remindAt(pickedAt: Date, now: Date) {
  const at = new Date(pickedAt.getTime() - DAY_MS);
  return at > now ? at : null;
}

export const toCoffeeChatView = (
  { requester, slots, ...rest }: CoffeeChat,
  role: UserRole,
  now: Date,
) => ({
  ...rest,
  isMine: requester === role,
  slots: slots.filter((slot) => slot > now),
});

const formatter = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'long',
  day: 'numeric',
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

const describe = ({ mode, place }: Pick<CoffeeChat, 'mode' | 'place'>) =>
  mode === CoffeeChatMode.ONLINE ? '온라인' : `만나서 · ${place}`;

/** 대화에 남기는 말. 요청하거나 답한 사람이 보낸 메시지가 된다. */
export const coffeeChatText = {
  request: (chat: Pick<CoffeeChat, 'mode' | 'place' | 'slots'>) =>
    [
      '커피챗을 요청했어요.',
      describe(chat),
      ...chat.slots.map((slot) => formatter.format(slot)),
    ].join('\n'),
  accept: (chat: CoffeeChat, slot: Date) =>
    `커피챗 시간을 정했어요.\n${formatter.format(slot)}\n${describe(chat)}`,
  decline: () => '이번 커피챗은 어려워요.',
  cancel: ({ pickedAt }: CoffeeChat) =>
    pickedAt
      ? `${formatter.format(pickedAt)} 커피챗을 취소했어요.`
      : '커피챗 요청을 취소했어요.',
};
