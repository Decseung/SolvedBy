"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api, ApiError, onSessionExpired } from "./client-api";

/** 기업 확인의 진행 상태. APPROVED여야 오퍼를 보낼 수 있다. */
export interface Verification {
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectReason: string | null;
}

export interface CompanyInfo {
  id: string;
  name: string;
  /** 적지 않았으면 오퍼를 보낼 수 없다. */
  intro: string | null;
  location: string | null;
  website: string | null;
  /** 아직 신청하지 않았으면 null */
  verification: Verification | null;
}

export interface SessionUser {
  id: string;
  /** 카카오와 깃허브로 가입하면 없을 수 있다. */
  email: string | null;
  role: "CANDIDATE" | "COMPANY";
  /** 기업 확인과 신고를 처리하는 운영자인지 */
  isAdmin: boolean;
  company: CompanyInfo | null;
  /** 인증번호나 소셜 로그인으로 본인 것임을 확인한 이메일 */
  verifiedEmails: string[];
}

/** 서버처럼 대소문자와 앞뒤 공백을 무시하고 비교한다. */
export const isVerifiedEmail = (user: SessionUser | null, email: string) =>
  Boolean(user?.verifiedEmails.includes(email.trim().toLowerCase()));

type Status = "loading" | "guest" | "user" | "error";

interface Session {
  status: Status;
  user: SessionUser | null;
  setUser(user: SessionUser | null): void;
  reload(): Promise<void>;
  logout(): Promise<void>;
}

// 비로그인 방문자에게 /auth/me 401이 나지 않게 하는 표시. 토큰이나 개인정보는 담지 않는다.
const HINT = "solvedby:signed-in";

// 저장소가 막혀 있으면 알 수 없으므로 서버에 물어본다.
function mayBeSignedIn() {
  try {
    return localStorage.getItem(HINT) !== null;
  } catch {
    return true;
  }
}

function writeHint(value: string | null) {
  try {
    if (value === null) localStorage.removeItem(HINT);
    else localStorage.setItem(HINT, value);
  } catch {}
}

// 직접 로그아웃한 것과 로그인이 만료된 것을 구분해서 이동할 곳을 정한다.
let loggedOut = false;

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Pick<Session, "status" | "user">>({
    status: "loading",
    user: null,
  });
  // 늦게 도착한 조회 결과가 그 뒤의 로그인·로그아웃을 덮어쓰지 않게 한다.
  const version = useRef(0);

  const apply = useCallback((user: SessionUser | null) => {
    version.current += 1;
    if (!user) writeHint(null);
    else if (!mayBeSignedIn()) writeHint("1");
    setState({ status: user ? "user" : "guest", user });
  }, []);

  const setUser = useCallback(
    (user: SessionUser | null) => {
      if (user) {
        loggedOut = false;
        // 값을 매번 바꿔야 다른 탭이 계정이 바뀐 것을 안다.
        writeHint(String(Date.now()));
      }
      apply(user);
    },
    [apply],
  );

  const reload = useCallback(async () => {
    const started = ++version.current;
    setState((prev) =>
      prev.status === "error" ? { status: "loading", user: null } : prev,
    );
    try {
      const user = await api<SessionUser>("/auth/me");
      if (started === version.current) apply(user);
    } catch (error) {
      if (started !== version.current) return;
      if (error instanceof ApiError && error.status === 401) apply(null);
      else setState({ status: "error", user: null });
    }
  }, [apply]);

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" });
    loggedOut = true;
    apply(null);
  }, [apply]);

  useEffect(() => {
    // 저장소는 브라우저에만 있어서 첫 렌더 뒤에 확인한다.
    void Promise.resolve().then(() =>
      mayBeSignedIn() ? reload() : apply(null),
    );

    const onStorage = (event: StorageEvent) => {
      if (event.key !== HINT && event.key !== null) return;
      if (mayBeSignedIn()) void reload();
      else apply(null);
    };
    window.addEventListener("storage", onStorage);
    const unsubscribe = onSessionExpired(() => apply(null));
    return () => {
      window.removeEventListener("storage", onStorage);
      unsubscribe();
    };
  }, [apply, reload]);

  const session = useMemo(
    () => ({ ...state, setUser, reload, logout }),
    [state, setUser, reload, logout],
  );
  return <SessionContext value={session}>{children}</SessionContext>;
}

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("SessionProvider 안에서만 쓸 수 있어요.");
  return session;
}

export function RequireRole({
  role,
  children,
}: {
  role?: SessionUser["role"];
  children: React.ReactNode;
}) {
  const { status, user, reload } = useSession();
  const router = useRouter();

  useEffect(() => {
    loggedOut = false;
  }, []);

  useEffect(() => {
    if (status !== "guest") return;
    const next = window.location.pathname + window.location.search;
    router.replace(loggedOut ? "/" : `/login?next=${encodeURIComponent(next)}`);
  }, [status, router]);

  if (status === "error") {
    return (
      <div className="rounded-3xl bg-face p-6">
        <p role="alert" className="font-semibold">
          로그인 상태를 확인하지 못했어요.
        </p>
        <button
          type="button"
          onClick={() => void reload()}
          className="button mt-4 bg-white hover:bg-face-deep"
        >
          다시 시도
        </button>
      </div>
    );
  }
  if (!user) {
    return (
      <p role="status" className="text-muted">
        {status === "guest" ? "이동하는 중…" : "불러오는 중…"}
      </p>
    );
  }
  if (role && user.role !== role) {
    return (
      <div className="rounded-3xl bg-face p-6">
        <p className="font-semibold">
          {role === "CANDIDATE" ? "지원자" : "기업"} 계정으로만 볼 수 있는
          화면이에요.
        </p>
      </div>
    );
  }
  // 다른 계정으로 바뀌면 앞 사람의 입력과 목록이 남지 않게 새로 그린다.
  return <Fragment key={user.id}>{children}</Fragment>;
}
