"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type ChatListItem, formatRecent, tellUnreadChanged } from "@/lib/chat";
import { api } from "@/lib/client-api";
import { openRealtime, type RealtimeEvent } from "@/lib/realtime";
import { RequireRole, useSession } from "@/lib/session";
import { errorMessage, secondaryButton } from "../me/card/form";

const PAGE_SIZE = 30;

interface Live {
  /** 새 소식을 듣는다. 반환값을 부르면 그만 듣는다. */
  subscribe: (listener: (event: RealtimeEvent) => void) => () => void;
  /** 연결이 끊겨 다시 연결하는 중인지 */
  isOffline: boolean;
}

const LiveContext = createContext<Live | null>(null);

export function useLive() {
  const live = useContext(LiveContext);
  if (!live) throw new Error("ChatsFrame 안에서만 쓸 수 있어요.");
  return live;
}

/** 대화 화면에 있는 동안만 실시간 연결을 하나 열어 두고, 목록과 대화창이 함께 쓴다. */
export function ChatsFrame({ children }: { children: ReactNode }) {
  const { user } = useSession();
  if (!user) {
    return (
      <div className="page-x pt-8">
        <RequireRole>{null}</RequireRole>
      </div>
    );
  }
  return (
    <Frame key={user.id} role={user.role}>
      {children}
    </Frame>
  );
}

function Frame({
  role,
  children,
}: {
  role: "CANDIDATE" | "COMPANY";
  children: ReactNode;
}) {
  const isOpen = Boolean(useParams<{ id?: string }>().id);
  const listeners = useRef(new Set<(event: RealtimeEvent) => void>());
  const [isOffline, setIsOffline] = useState(false);

  const subscribe = useCallback<Live["subscribe"]>((listener) => {
    const all = listeners.current;
    all.add(listener);
    return () => {
      all.delete(listener);
    };
  }, []);

  useEffect(
    () =>
      openRealtime(
        (event) => listeners.current.forEach((listener) => listener(event)),
        (connected) => setIsOffline(!connected),
      ),
    [],
  );

  const live = useMemo(
    () => ({ subscribe, isOffline }),
    [subscribe, isOffline],
  );
  return (
    <LiveContext value={live}>
      <div className="flex min-h-0 flex-1 lg:pl-8">
        <ChatList
          role={role}
          className={`w-full shrink-0 lg:block lg:w-[360px] ${isOpen ? "hidden" : ""}`}
        />
        <div className={`min-w-0 flex-1 lg:flex ${isOpen ? "flex" : "hidden"}`}>
          {children}
        </div>
      </div>
    </LiveContext>
  );
}

interface Page {
  items: ChatListItem[];
  total: number;
}

function ChatList({
  role,
  className,
}: {
  role: "CANDIDATE" | "COMPANY";
  className: string;
}) {
  const { id: openId } = useParams<{ id?: string }>();
  const { subscribe } = useLive();
  const [data, setData] = useState<Page>();
  const [size, setSize] = useState(PAGE_SIZE);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        // 더 보기를 누른 만큼 처음부터 다시 읽어서, 그사이 순서가 바뀌어도 빠지지 않는다.
        const pages = await Promise.all(
          Array.from({ length: size / PAGE_SIZE }, (_, i) =>
            api<Page>(`/chats?page=${i + 1}&pageSize=${PAGE_SIZE}`, { signal }),
          ),
        );
        if (signal.aborted) return;
        const items = new Map(
          pages.flatMap((page) => page.items.map((item) => [item.id, item])),
        );
        setData({ items: [...items.values()], total: pages[0].total });
        setError("");
      } catch (cause) {
        if (!signal.aborted) setError(errorMessage(cause));
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt, size]);

  useEffect(
    () =>
      subscribe((event) => {
        tellUnreadChanged();
        if (event.type !== "message" && event.type !== "read") {
          setAttempt((current) => current + 1);
          return;
        }
        setData((current) => {
          const chat = current?.items.find(({ id }) => id === event.chatId);
          if (!current || !chat) {
            // 처음 생긴 대화다. 이름과 직무를 알아야 해서 목록을 다시 읽는다.
            setAttempt((count) => count + 1);
            return current;
          }
          const next = apply(chat, event, role);
          const others = current.items.filter((item) => item !== chat);
          return {
            ...current,
            items:
              event.type === "message"
                ? [next, ...others]
                : current.items.map((item) => (item === chat ? next : item)),
          };
        });
      }),
    [subscribe, role],
  );

  return (
    <section
      aria-labelledby="chats-title"
      className={`overflow-y-auto px-3 pt-4 pb-8 sm:px-6 lg:px-0 lg:pr-3 ${className}`}
    >
      <h1
        id="chats-title"
        className="px-3 text-[28px] font-bold tracking-[-0.04em]"
      >
        대화
      </h1>
      {error && !data ? (
        <div role="alert" className="mt-4 px-3">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setAttempt(attempt + 1)}
            className={`${secondaryButton} mt-3`}
          >
            다시 불러오기
          </button>
        </div>
      ) : !data ? (
        <div role="status" aria-label="대화를 불러오는 중" className="mt-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="mb-2 h-[84px] rounded-2xl bg-face" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <div className="mt-3 px-3">
          <p className="text-muted">
            {role === "CANDIDATE"
              ? "받은 오퍼에서 궁금한 것을 물어보면 여기에 모여요."
              : "지원자가 말을 걸거나 오퍼를 수락하면 대화할 수 있어요."}
          </p>
          <Link href="/offers" className={`${secondaryButton} mt-4`}>
            {role === "CANDIDATE" ? "받은 오퍼 보기" : "보낸 오퍼 보기"}
          </Link>
        </div>
      ) : (
        <>
          <ul className="mt-3 grid grid-cols-1 gap-1">
            {data.items.map((chat) => (
              <li key={chat.id}>
                <Link
                  href={`/chats/${chat.id}`}
                  aria-current={chat.id === openId ? "page" : undefined}
                  className="block rounded-2xl px-3 py-3 hover:bg-face aria-[current]:bg-face"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-bold">{chat.name}</span>
                    {chat.lastMessageAt && (
                      <span className="shrink-0 text-base text-muted tabular-nums">
                        {formatRecent(chat.lastMessageAt)}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-3">
                    <span
                      className={`truncate text-base ${chat.unread ? "font-semibold" : "text-muted"}`}
                    >
                      {chat.lastMessage.sender === role && "나: "}
                      {chat.lastMessage.text}
                    </span>
                    {chat.unread > 0 && (
                      <span className="shrink-0 rounded-full bg-brand px-2 text-base font-bold text-white tabular-nums">
                        <span className="sr-only">안 읽은 메시지 </span>
                        {chat.unread > 99 ? "99+" : chat.unread}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {data.total > data.items.length && (
            <button
              type="button"
              onClick={() => setSize(size + PAGE_SIZE)}
              className={`${secondaryButton} mt-3 w-full`}
            >
              더 보기
            </button>
          )}
        </>
      )}
    </section>
  );
}

function apply(
  chat: ChatListItem,
  event: Extract<RealtimeEvent, { type: "message" | "read" }>,
  role: "CANDIDATE" | "COMPANY",
): ChatListItem {
  if (event.type === "read") {
    return event.reader === role
      ? { ...chat, unread: Math.max(0, chat.messageCount - event.number) }
      : { ...chat, otherRead: event.number };
  }
  const { message } = event;
  // 목록을 다시 읽는 사이에 이미 센 메시지다.
  if (message.number <= chat.messageCount) return chat;
  const read = chat.messageCount - chat.unread;
  return {
    ...chat,
    messageCount: message.number,
    lastMessageAt: message.createdAt,
    lastMessage: message,
    unread: message.sender === role ? 0 : message.number - read,
  };
}
