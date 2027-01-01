"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Fragment,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import {
  dangerButton,
  errorMessage,
  ErrorText,
  plainButton,
  secondaryButton,
  useAction,
} from "@/app/me/card/form";
import {
  type Chat,
  type ChatDetail,
  formatDay,
  formatTime,
  tellUnreadChanged,
} from "@/lib/chat";
import { api, ApiError } from "@/lib/client-api";
import type { ChatMessage } from "@/lib/realtime";
import { type SessionUser, useSession } from "@/lib/session";
import { useLive } from "../chats-frame";
import { CoffeeChatForm, CoffeeChatPanel } from "./coffee-chat";

type Role = SessionUser["role"];
interface Page {
  items: ChatMessage[];
  hasMore: boolean;
}
/** 아직 저장됐다는 답을 받지 못한 메시지 */
interface Pending {
  clientId: string;
  text: string;
  error?: string;
}

export function ChatRoom() {
  const { id } = useParams<{ id: string }>();
  const { user } = useSession();
  if (!user) return null;
  // 다른 대화로 옮기면 앞 대화의 내용과 쓰던 글이 남지 않게 새로 만든다.
  return <Room key={id} id={id} role={user.role} />;
}

/** 번호가 같으면 하나로 합친다. API와 실시간 연결 양쪽으로 같은 메시지가 올 수 있다. */
function merge(current: ChatMessage[], added: ChatMessage[]) {
  const all = new Map(current.map((message) => [message.number, message]));
  for (const message of added) all.set(message.number, message);
  return [...all.values()].sort((a, b) => a.number - b.number);
}

function Room({ id, role }: { id: string; role: Role }) {
  const { subscribe, isOffline } = useLive();
  const [chat, setChat] = useState<ChatDetail>();
  const [isAsking, setIsAsking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const [loadError, setLoadError] = useState<{ text: string; gone: boolean }>();
  const older = useAction();
  /** 빠짐없이 받은 마지막 번호와, 읽었다고 알린 마지막 번호 */
  const last = useRef(0);
  const readUpTo = useRef(0);
  /** 메시지를 누른 순서대로 하나씩 보낸다. */
  const queue = useRef<Promise<void>>(Promise.resolve());
  const loading = useRef<Promise<void>>(undefined);

  const add = useCallback((items: ChatMessage[]) => {
    if (items.length === 0) return;
    setMessages((current) => merge(current, items));
    const ids = new Set(items.map(({ clientId }) => clientId));
    setPending((current) => current.filter((one) => !ids.has(one.clientId)));
  }, []);

  /** 처음에는 최근 대화를, 그다음부터는 마지막으로 받은 메시지 다음만 가져온다. */
  const sync = useCallback(
    (signal?: AbortSignal) => {
      const run = async () => {
        try {
          const first = last.current === 0;
          const [nextChat, page] = await Promise.all([
            api<ChatDetail>(`/chats/${id}`, { signal }),
            api<Page>(
              `/chats/${id}/messages${first ? "" : `?after=${last.current}`}`,
              { signal },
            ),
          ]);
          let current = page;
          for (;;) {
            if (signal?.aborted) return;
            last.current = current.items.at(-1)?.number ?? last.current;
            add(current.items);
            if (first || !current.hasMore) break;
            current = await api<Page>(
              `/chats/${id}/messages?after=${last.current}`,
              { signal },
            );
          }
          if (signal?.aborted) return;
          if (first) {
            setHasOlder(page.hasMore);
            readUpTo.current = nextChat.messageCount - nextChat.unread;
          }
          setChat(nextChat);
          setLoadError(undefined);
        } catch (cause) {
          if (signal?.aborted) return;
          setLoadError({
            text: errorMessage(cause),
            gone: cause instanceof ApiError && cause.status === 404,
          });
        }
      };
      // 겹쳐서 부르면 차례로 한다.
      const next = (loading.current ?? Promise.resolve()).then(run);
      loading.current = next;
      return next;
    },
    [id, add],
  );

  useEffect(() => {
    const controller = new AbortController();
    void sync(controller.signal);
    return () => controller.abort();
  }, [sync]);

  useEffect(
    () =>
      subscribe((event) => {
        // 연결하는 동안 놓친 것을 채운다.
        if (event.type === "ready") return void sync();
        if (event.type === "ping" || event.chatId !== id) return;
        if (event.type === "changed") return void sync();
        if (event.type === "read") {
          if (event.reader !== role) {
            setChat(
              (current) =>
                current && {
                  ...current,
                  otherRead: Math.max(current.otherRead, event.number),
                },
            );
          }
          return;
        }
        // 번호가 건너뛰었으면 중간에 놓친 것이 있다.
        if (event.message.number > last.current + 1) return void sync();
        last.current = Math.max(last.current, event.message.number);
        add([event.message]);
      }),
    [subscribe, sync, add, id, role],
  );

  const newest = messages.at(-1)?.number ?? 0;
  const markRead = useEffectEvent(() => {
    // 탭을 보고 있을 때만 읽은 것으로 친다.
    if (
      !chat ||
      newest <= readUpTo.current ||
      document.visibilityState !== "visible"
    ) {
      return;
    }
    const before = readUpTo.current;
    readUpTo.current = newest;
    api(`/chats/${id}/read`, { method: "PUT", body: { number: newest } }).then(
      tellUnreadChanged,
      () => {
        // 다음에 다시 알린다.
        readUpTo.current = before;
      },
    );
  });
  const isLoaded = chat !== undefined;
  useEffect(() => {
    markRead();
    const onVisible = () => markRead();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [newest, isLoaded]);

  function deliver({ clientId, text }: Pending) {
    setPending((current) => [
      ...current.filter((one) => one.clientId !== clientId),
      { clientId, text },
    ]);
    queue.current = queue.current.then(async () => {
      try {
        const message = await api<ChatMessage>(`/chats/${id}/messages`, {
          method: "POST",
          body: { clientId, text },
        });
        if (message.number === last.current + 1) {
          last.current = message.number;
        } else if (message.number > last.current) {
          void sync();
        }
        add([message]);
      } catch (cause) {
        setPending((current) =>
          current.map((one) =>
            one.clientId === clientId
              ? { ...one, error: errorMessage(cause) }
              : one,
          ),
        );
        // 그사이 거절했거나 대화를 끝냈을 수 있다.
        if (cause instanceof ApiError && cause.status === 409) void sync();
      }
    });
  }

  const loadOlder = () =>
    older.run(async () => {
      const page = await api<Page>(
        `/chats/${id}/messages?before=${messages[0].number}`,
      );
      add(page.items);
      setHasOlder(page.hasMore);
    });

  if (loadError && (!chat || loadError.gone)) {
    return (
      <div role="alert" className="page-x w-full pt-8">
        <p className="font-semibold">
          {loadError.gone ? "볼 수 없는 대화예요." : loadError.text}
        </p>
        {loadError.gone ? (
          <Link href="/chats" className={`${secondaryButton} mt-4`}>
            대화 목록 보기
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => void sync()}
            className={`${secondaryButton} mt-4`}
          >
            다시 불러오기
          </button>
        )}
      </div>
    );
  }
  if (!chat) {
    return (
      <p role="status" className="m-auto text-muted">
        대화를 불러오는 중…
      </p>
    );
  }

  const onCoffeeChat = (next: ChatDetail) => {
    setChat(next);
    setIsAsking(false);
    // 요청하거나 답한 것도 메시지로 남는다.
    void sync();
  };

  const lastMine = messages.findLast(({ sender }) => sender === role);
  return (
    <section
      aria-label={`${chat.name} 대화`}
      className="flex min-w-0 flex-1 flex-col lg:border-l lg:border-line"
    >
      <RoomHeader chat={chat} role={role} onChanged={setChat} />
      {isOffline && (
        <p
          role="status"
          className="bg-peach-soft px-4 py-2 text-center text-base"
        >
          연결이 끊겼어요. 다시 연결하는 중…
        </p>
      )}
      {chat.coffeeChat && (
        <CoffeeChatPanel
          key={`${chat.coffeeChat.id}-${chat.coffeeChat.status}`}
          chatId={id}
          coffeeChat={chat.coffeeChat}
          onDone={onCoffeeChat}
        />
      )}
      {/* 거꾸로 쌓는 상자는 맨 아래에서 시작하고, 위에 지난 대화를 더해도 보던 자리가 움직이지 않는다. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
        <div className="mb-auto w-full">
          {hasOlder ? (
            <div className="text-center">
              <button
                type="button"
                disabled={older.busy}
                onClick={loadOlder}
                className={plainButton}
              >
                {older.busy ? "불러오는 중…" : "지난 대화 보기"}
              </button>
              <ErrorText>{older.error}</ErrorText>
            </div>
          ) : (
            <Intro chat={chat} role={role} />
          )}
          <div role="log" aria-label="주고받은 메시지">
            {messages.map((message, index) => (
              <Fragment key={message.number}>
                {(index === 0 ||
                  formatDay(messages[index - 1].createdAt) !==
                    formatDay(message.createdAt)) && (
                  <p className="mt-6 mb-3 text-center text-base text-muted">
                    {formatDay(message.createdAt)}
                  </p>
                )}
                <Bubble
                  message={message}
                  next={messages[index + 1]}
                  isMine={message.sender === role}
                  name={chat.name}
                  isRead={
                    message === lastMine && chat.otherRead >= message.number
                  }
                />
              </Fragment>
            ))}
          </div>
          {pending.map((one) => (
            <div key={one.clientId} className="mt-1.5 flex flex-col items-end">
              <p className={`${bubble} bg-brand text-white opacity-60`}>
                {one.text}
              </p>
              {one.error ? (
                <div role="alert" className="text-right text-base">
                  <p className="mt-1 text-danger">{one.error}</p>
                  <button
                    type="button"
                    onClick={() => deliver(one)}
                    className={plainButton}
                  >
                    다시 보내기
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPending((current) =>
                        current.filter((item) => item !== one),
                      )
                    }
                    className={plainButton}
                  >
                    지우기
                  </button>
                </div>
              ) : (
                <p className="mt-0.5 text-base text-muted">보내는 중…</p>
              )}
            </div>
          ))}
        </div>
      </div>
      {chat.blocked ? (
        <Blocked chat={chat} role={role} onChanged={setChat} />
      ) : (
        <>
          {isAsking && !chat.coffeeChat && (
            <CoffeeChatForm
              chatId={id}
              until={chat.coffeeChatUntil}
              onDone={onCoffeeChat}
              onCancel={() => setIsAsking(false)}
            />
          )}
          {/* 요청을 쓰는 동안에는 숨기기만 해서 쓰던 메시지를 지우지 않는다. */}
          <Composer
            isHidden={isAsking && !chat.coffeeChat}
            name={chat.name}
            onSend={(text) => deliver({ clientId: crypto.randomUUID(), text })}
            onAskCoffeeChat={
              chat.coffeeChat || isAsking ? undefined : () => setIsAsking(true)
            }
          />
        </>
      )}
    </section>
  );
}

const bubble =
  "max-w-[85%] rounded-3xl px-4 py-2.5 break-words whitespace-pre-wrap sm:max-w-[70%]";

function Bubble({
  message,
  next,
  isMine,
  name,
  isRead,
}: {
  message: ChatMessage;
  next?: ChatMessage;
  isMine: boolean;
  name: string;
  isRead: boolean;
}) {
  const at = formatTime(message.createdAt);
  // 이어서 보낸 메시지는 마지막에만 시각을 적는다.
  const showTime =
    !next ||
    next.sender !== message.sender ||
    formatTime(next.createdAt) !== at;
  return (
    <div
      className={`mt-1.5 flex flex-col ${isMine ? "items-end" : "items-start"}`}
    >
      <p className={`${bubble} ${isMine ? "bg-brand text-white" : "bg-face"}`}>
        <span className="sr-only">{isMine ? "나" : name}: </span>
        {message.text}
      </p>
      {(showTime || isRead) && (
        <p className="mt-0.5 mb-2 px-1 text-base text-muted tabular-nums">
          {isRead && "읽음 · "}
          {at}
        </p>
      )}
    </div>
  );
}

function Intro({ chat, role }: { chat: ChatDetail; role: Role }) {
  if (role === "COMPANY") return null;
  return (
    <div className="mx-auto max-w-[460px] rounded-2xl bg-face px-4 py-3.5 text-base">
      {chat.status === "PENDING" && (
        <p className="font-semibold">
          수락하지 않아도 물어볼 수 있어요. 연락처는 아직 열리지 않아요.
        </p>
      )}
      <p className="text-muted">
        돈이나 계좌, 신분증을 달라고 하면{" "}
        <Link href="/offers" className="underline underline-offset-4">
          받은 오퍼
        </Link>
        에서 신고해 주세요.
      </p>
    </div>
  );
}

function RoomHeader({
  chat,
  role,
  onChanged,
}: {
  chat: ChatDetail;
  role: Role;
  onChanged: (chat: ChatDetail) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const { busy, error, run } = useAction();
  const canClose = !chat.blocked && chat.messageCount > 0;
  return (
    <header className="border-b border-line px-2 py-2 sm:px-6">
      <div className="flex items-center gap-1">
        <Link
          href="/chats"
          aria-label="대화 목록으로"
          className="flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-face lg:hidden"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-6 fill-none stroke-current stroke-[2.2]"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m14.5 5-7 7 7 7" />
          </svg>
        </Link>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg leading-snug font-bold">
            {chat.name}
          </h2>
          <p className="truncate text-base text-muted">{chat.position}</p>
        </div>
        <Link
          href={
            role === "CANDIDATE" || chat.status === "ACCEPTED"
              ? "/offers"
              : `/offers?group=${chat.status === "PENDING" ? "waiting" : "closed"}`
          }
          className={`${plainButton} shrink-0 px-3`}
        >
          오퍼
        </Link>
        {canClose && !confirming && (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className={`${plainButton} shrink-0 px-3`}
          >
            끝내기
          </button>
        )}
      </div>
      {canClose && confirming && (
        <div className="px-2 pt-1 pb-2">
          <p>
            대화를 끝낼까요? 둘 다 메시지를 보낼 수 없고, 나만 다시 열 수
            있어요.{chat.coffeeChat && " 커피챗도 취소돼요."}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  onChanged(await setClosed(chat.id, true));
                  setConfirming(false);
                })
              }
              className={dangerButton}
            >
              {busy ? "끝내는 중…" : "대화 끝내기"}
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => setConfirming(false)}
              className={plainButton}
            >
              취소
            </button>
          </div>
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </header>
  );
}

const setClosed = (id: string, isClosed: boolean) =>
  api<ChatDetail>(`/chats/${id}/closed`, { method: "PUT", body: { isClosed } });

const REASONS: Record<NonNullable<Chat["blocked"]>, string> = {
  CLOSED_BY_ME: "내가 끝낸 대화예요.",
  CLOSED_BY_OTHER: "상대가 대화를 끝냈어요.",
  DECLINED: "거절한 오퍼라 더 대화할 수 없어요.",
  EXPIRED: "답할 기한이 지나서 대화가 끝났어요.",
  UNAVAILABLE: "지금은 대화할 수 없어요.",
  CANDIDATE_FIRST: "지원자가 먼저 말을 걸면 답할 수 있어요.",
};

/** 보낼 수 없을 때 입력 칸 대신 이유를 보여준다. */
function Blocked({
  chat,
  role,
  onChanged,
}: {
  chat: ChatDetail;
  role: Role;
  onChanged: (chat: ChatDetail) => void;
}) {
  const { busy, error, run } = useAction();
  const { blocked } = chat;
  if (!blocked) return null;
  return (
    <div className="border-t border-line px-4 py-4 text-center">
      <p role="status" className="font-semibold">
        {blocked === "DECLINED" && role === "COMPANY"
          ? "지원자가 오퍼를 거절했어요."
          : REASONS[blocked]}
      </p>
      {blocked === "CLOSED_BY_ME" && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => onChanged(await setClosed(chat.id, false)))
          }
          className={`${secondaryButton} mt-3`}
        >
          {busy ? "여는 중…" : "다시 열기"}
        </button>
      )}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

function Composer({
  isHidden,
  name,
  onSend,
  onAskCoffeeChat,
}: {
  isHidden: boolean;
  name: string;
  onSend: (text: string) => void;
  /** 이미 진행 중인 커피챗이 있으면 없다 */
  onAskCoffeeChat?: () => void;
}) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  function submit() {
    if (!text.trim()) return;
    onSend(text.trim());
    setText("");
    ref.current?.focus();
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className={`${isHidden ? "hidden" : "flex"} items-end gap-2 border-t border-line px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6`}
    >
      {onAskCoffeeChat && (
        <button
          type="button"
          aria-label="커피챗 요청"
          onClick={onAskCoffeeChat}
          className={`${secondaryButton} shrink-0 gap-2 px-3.5`}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-6 fill-none stroke-current stroke-2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3v2.5M12.5 3v2.5" />
          </svg>
          <span className="max-sm:hidden">커피챗</span>
        </button>
      )}
      <textarea
        ref={ref}
        rows={1}
        maxLength={2000}
        aria-label={`${name}에 보낼 메시지`}
        placeholder="메시지"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          // 한글을 조합하는 중의 Enter는 글자를 마치는 것이라 보내지 않는다.
          if (
            event.key !== "Enter" ||
            event.shiftKey ||
            event.nativeEvent.isComposing ||
            // 휴대폰 자판의 Enter는 줄을 바꾸는 데 쓴다.
            window.matchMedia("(pointer: coarse)").matches
          ) {
            return;
          }
          event.preventDefault();
          submit();
        }}
        className="field-sizing-content max-h-40 min-h-[52px] min-w-0 flex-1 resize-none rounded-3xl bg-face px-4 py-3 placeholder:text-hint focus-visible:bg-white focus-visible:outline-offset-0"
      />
      <button
        disabled={!text.trim()}
        className="button shrink-0 bg-brand text-white hover:bg-brand-deep disabled:cursor-default disabled:bg-face-deep disabled:text-muted"
      >
        보내기
      </button>
    </form>
  );
}
