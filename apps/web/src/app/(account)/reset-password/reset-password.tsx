"use client";

import Link from "next/link";
import { type FormEvent, useState, useSyncExternalStore } from "react";
import { api, ApiError } from "@/lib/client-api";
import { useSession } from "@/lib/session";
import { inputClass, submitClass, titleClass } from "../fields";

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

/** 메일의 링크로 들어와 새 비밀번호를 정한다. 링크의 값은 서버 기록에 남지 않게 # 뒤에 있다. */
export function ResetPassword() {
  // 서버는 # 뒤를 볼 수 없어서 브라우저에서 읽기 전에는 null이다.
  const token = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => null,
  );
  if (token === null) {
    return <h1 className={titleClass}>새 비밀번호를 정해 주세요</h1>;
  }
  // 같은 탭에서 새 링크를 열면 앞 링크의 결과가 남지 않게 새로 그린다.
  return <ResetForm key={token} token={token} />;
}

function ResetForm({ token }: { token: string }) {
  const { setUser } = useSession();
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [sending, setSending] = useState(false);
  const [state, setState] = useState<"form" | "done" | "gone">(
    token ? "form" : "gone",
  );
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      await api("/auth/password-resets/confirm", {
        method: "POST",
        body: { token, password },
      });
      setPassword("");
      // 서버가 모든 로그인을 끊었으므로 화면도 로그아웃 상태로 맞춘다.
      setUser(null);
      setState("done");
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 410) {
        setState("gone");
      } else setError((failure as Error).message);
    }
    setSending(false);
  }

  if (state === "done") {
    return (
      <div role="status">
        <h1 className={titleClass}>비밀번호를 바꿨어요</h1>
        <p className="mt-2 text-muted">
          안전을 위해 모든 기기에서 로그아웃했어요.
        </p>
        <Link href="/login" className={`mt-6 ${submitClass}`}>
          새 비밀번호로 로그인
        </Link>
      </div>
    );
  }
  if (state === "gone") {
    return (
      <div role="alert">
        <h1 className={titleClass}>쓸 수 없는 링크예요</h1>
        <p className="mt-2 text-muted">
          링크는 30분 동안 한 번만 쓸 수 있어요.
        </p>
        <Link href="/forgot-password" className={`mt-6 ${submitClass}`}>
          링크 다시 받기
        </Link>
      </div>
    );
  }
  return (
    <>
      <h1 className={titleClass}>새 비밀번호를 정해 주세요</h1>
      <form method="post" onSubmit={submit} className="mt-6 grid gap-5 lg:mt-8">
        <div>
          <label htmlFor="password" className="font-semibold">
            새 비밀번호
          </label>
          <span id="password-rule" className="ml-2 text-base text-muted">
            10자 이상, 128자까지
          </span>
          <input
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="new-password"
            autoCapitalize="none"
            spellCheck={false}
            required
            minLength={10}
            maxLength={128}
            aria-describedby="password-rule"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={inputClass}
          />
          {/* 한 번 더 적게 하는 대신 눈으로 확인하게 한다. */}
          <label className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-2 text-base">
            <input
              type="checkbox"
              checked={visible}
              onChange={(event) => setVisible(event.target.checked)}
              className="size-5 accent-brand"
            />
            비밀번호 보기
          </label>
        </div>
        {error && (
          <p role="alert" className="text-base font-medium text-danger">
            {error}
          </p>
        )}
        <button disabled={sending} className={submitClass}>
          {sending ? "바꾸는 중…" : "비밀번호 바꾸기"}
        </button>
      </form>
    </>
  );
}
