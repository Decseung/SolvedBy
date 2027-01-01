import { api, ApiError } from "./client-api";

export interface ChatMessage {
  /** 대화 안에서의 순서. 1부터 빈 번호 없이 이어진다. */
  number: number;
  sender: "CANDIDATE" | "COMPANY";
  text: string;
  clientId: string;
  createdAt: string;
}

/** 서버가 보내는 소식. API의 realtime/realtime-hub.ts와 같아야 한다. */
export type RealtimeEvent =
  /** 연결됐다. 연결하는 동안 놓친 것은 API로 불러와야 한다. */
  | { type: "ready" }
  | { type: "ping" }
  | { type: "message"; chatId: string; message: ChatMessage }
  | {
      type: "read";
      chatId: string;
      reader: ChatMessage["sender"];
      number: number;
    }
  | { type: "changed"; chatId: string };

const SILENT_MS = 60_000;
const MAX_WAIT_MS = 30_000;
/** 서버가 입장권을 새로 받으라고 끊었을 때와, 연결이 너무 많아 끊었을 때의 코드 */
const RENEW = 4001;
const TOO_MANY = 4008;

/**
 * 새 소식을 받는 연결을 열고, 끊기면 다시 연결한다. 반환값을 부르면 그만둔다.
 * 보내는 일은 하지 않는다. 메시지는 일반 API로 보낸다.
 */
export function openRealtime(
  onEvent: (event: RealtimeEvent) => void,
  onConnected: (connected: boolean) => void,
) {
  let stopped = false;
  let socket: WebSocket | undefined;
  let connecting = false;
  let failures = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let silence: ReturnType<typeof setTimeout> | undefined;

  function waitAndConnect() {
    onConnected(false);
    // 서버가 다시 켜졌을 때 모두 한꺼번에 몰리지 않게 조금씩 다르게 기다린다.
    const wait = Math.min(1000 * 2 ** failures, MAX_WAIT_MS);
    failures += 1;
    clearTimeout(retry);
    retry = setTimeout(connect, wait * (0.5 + Math.random() / 2));
  }

  async function connect() {
    if (stopped || connecting || socket) return;
    clearTimeout(retry);
    connecting = true;
    try {
      const { url, ticket } = await api<{ url: string; ticket: string }>(
        "/realtime/ticket",
        { method: "POST" },
      );
      if (!stopped) listen(new WebSocket(url), ticket);
    } catch (error) {
      // 로그인이 끝났으면 다시 해도 소용없다.
      if (stopped || (error instanceof ApiError && error.status === 401))
        return;
      waitAndConnect();
    } finally {
      connecting = false;
    }
  }

  function listen(next: WebSocket, ticket: string) {
    socket = next;
    const lost = (code: number) => {
      if (socket !== next) return;
      socket = undefined;
      clearTimeout(silence);
      if (stopped) return;
      if (code === RENEW) void connect();
      else if (code === TOO_MANY) onConnected(false);
      else waitAndConnect();
    };
    // 인터넷이 말없이 끊기면 close가 오지 않는다. 서버의 ping도 안 오면 끊긴 것으로 본다.
    const hear = () => {
      clearTimeout(silence);
      silence = setTimeout(() => {
        next.close();
        lost(0);
      }, SILENT_MS);
    };
    hear();
    next.onopen = () => next.send(ticket);
    next.onclose = ({ code }) => lost(code);
    next.onmessage = ({ data }) => {
      if (socket !== next) return;
      hear();
      const event = JSON.parse(data as string) as RealtimeEvent;
      if (event.type === "ping") return;
      if (event.type === "ready") {
        failures = 0;
        onConnected(true);
      }
      onEvent(event);
    };
  }

  // 휴대폰을 다시 켰거나 인터넷이 돌아오면 기다리지 않고 바로 연결한다.
  const wake = () => {
    if (document.visibilityState === "visible") void connect();
  };
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
  void connect();

  return () => {
    stopped = true;
    clearTimeout(retry);
    clearTimeout(silence);
    window.removeEventListener("online", wake);
    document.removeEventListener("visibilitychange", wake);
    socket?.close();
  };
}
