import type { ChatMessage } from "./realtime";

export interface Chat {
  /** 오퍼 번호와 같다. */
  id: string;
  /** 상대의 이름 */
  name: string;
  position: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "EXPIRED";
  messageCount: number;
  lastMessageAt: string | null;
  unread: number;
  /** 상대가 읽은 마지막 번호 */
  otherRead: number;
  /** 지금 메시지를 보낼 수 없는 이유. 보낼 수 있으면 null */
  blocked:
    | "CLOSED_BY_ME"
    | "CLOSED_BY_OTHER"
    | "DECLINED"
    | "EXPIRED"
    | "UNAVAILABLE"
    | "CANDIDATE_FIRST"
    | null;
}

export interface ChatListItem extends Chat {
  lastMessage: Pick<ChatMessage, "sender" | "text">;
}

const CHANGED = "solvedby:chat-changed";

/** 메뉴의 안 읽은 대화 수를 다시 세게 한다. */
export const tellUnreadChanged = () => window.dispatchEvent(new Event(CHANGED));

export function onUnreadChanged(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
}

const formatter = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", ...options });
const time = formatter({ hour: "numeric", minute: "2-digit" });
const day = formatter({ month: "long", day: "numeric", weekday: "short" });
const shortDay = formatter({ month: "long", day: "numeric" });

export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatDay = (iso: string) => day.format(new Date(iso));
/** 오늘이면 시각, 아니면 날짜 */
export const formatRecent = (iso: string) =>
  formatDay(iso) === day.format(new Date())
    ? formatTime(iso)
    : shortDay.format(new Date(iso));
