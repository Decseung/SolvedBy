export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface Options {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

// 이 요청들의 401은 로그인이 만료됐다는 뜻이 아니라서 재발급하지 않는다.
const NO_REFRESH = [
  "/auth/login",
  "/auth/signup",
  "/auth/refresh",
  "/auth/logout",
  "/auth/oauth/pending",
  "/auth/oauth/signup",
];

const expiredListeners = new Set<() => void>();

/** 재발급까지 거절되어 로그인이 끝났을 때 알려준다. 반환값은 구독 해제 함수. */
export function onSessionExpired(listener: () => void) {
  expiredListeners.add(listener);
  return () => {
    expiredListeners.delete(listener);
  };
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  let res = await send(path, options);
  if (res.status === 401 && !NO_REFRESH.includes(path)) {
    await refreshOnce();
    res = await send(path, options);
  }
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

async function send(path: string, { method = "GET", body, signal }: Options) {
  // 재발급 쿠키의 path가 /auth라서 auth 요청만 접두사 없이 보낸다.
  const url = path.startsWith("/auth/") ? path : `/api${path}`;
  try {
    return await fetch(url, {
      method,
      signal,
      cache: "no-store",
      headers:
        // 파일을 보낼 때는 브라우저가 알맞은 값을 직접 적는다.
        body === undefined || body instanceof FormData
          ? undefined
          : { "Content-Type": "application/json" },
      body:
        body === undefined || body instanceof FormData
          ? body
          : JSON.stringify(body),
    });
  } catch (error) {
    // 호출한 쪽에서 취소한 요청은 오류 문구로 바꾸지 않는다.
    if (signal?.aborted) throw error;
    throw new ApiError(
      0,
      "서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.",
    );
  }
}

let refreshing: Promise<void> | null = null;

// 재발급 토큰은 한 번만 쓸 수 있어서, 동시에 401을 받은 요청들은 같은 재발급을 기다린다.
function refreshOnce() {
  refreshing ??= refresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function refresh() {
  const res = await send("/auth/refresh", { method: "POST" });
  if (res.ok) return;
  if (res.status === 409) {
    // 다른 탭이 먼저 재발급했다. 새 쿠키가 저장될 시간을 잠깐 준다.
    await new Promise((resolve) => setTimeout(resolve, 500));
    return;
  }
  if (res.status === 401) expiredListeners.forEach((listener) => listener());
  throw await toError(res);
}

async function toError(res: Response) {
  const data: unknown = await res.json().catch(() => null);
  const message = (data as { message?: unknown } | null)?.message;
  return new ApiError(res.status, toMessage(res.status, message));
}

function toMessage(status: number, message: unknown) {
  // 직접 쓴 안내는 한글이다. 검증 오류는 배열로 오고, 영어로 된 것은 보여주지 않는다.
  const korean = [message]
    .flat()
    .find((text) => typeof text === "string" && /[가-힣]/.test(text));
  if (korean) return korean as string;
  if (status === 429)
    return "요청이 너무 많아요. 잠시 뒤에 다시 시도해 주세요.";
  if (status >= 500)
    return "서버에 문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.";
  if (status === 413)
    return "파일이 너무 커요. 10MB보다 작은 것으로 올려 주세요.";
  if (status === 400) return "입력한 내용을 확인해 주세요.";
  return "요청을 처리하지 못했어요. 잠시 뒤에 다시 시도해 주세요.";
}
