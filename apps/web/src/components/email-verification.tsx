"use client";

import { useEffect, useId, useRef, useState } from "react";
import { api } from "@/lib/client-api";
import { type SessionUser, useSession } from "@/lib/session";

const RESEND_SECONDS = 60;
const sub =
  "button bg-face-deep hover:bg-line disabled:cursor-default disabled:text-muted disabled:active:transform-none";

/**
 * 이메일로 인증번호를 받고 확인한다. 다른 폼 안에 놓이기도 해서 form을 쓰지 않는다.
 * 이메일이 바뀌면 앞 번호를 쓸 수 없으니 key={email}로 새로 그린다.
 */
export function EmailVerification({
  email,
  main = false,
  onVerified,
}: {
  email: string;
  /** 지금 화면에서 가장 먼저 할 일인지 */
  main?: boolean;
  onVerified?: () => void;
}) {
  const id = useId();
  const { setUser } = useSession();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"send" | "verify">();
  const [wait, setWait] = useState(0);
  const [error, setError] = useState("");
  const codeRef = useRef<HTMLInputElement>(null);
  const button = main
    ? "button bg-brand text-white hover:bg-brand-deep disabled:cursor-default disabled:bg-muted"
    : sub;

  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  useEffect(() => {
    if (sent) codeRef.current?.focus();
  }, [sent]);

  async function run(kind: "send" | "verify", action: () => Promise<void>) {
    if (busy) return;
    setBusy(kind);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError((cause as Error).message);
    }
    setBusy(undefined);
  }

  const send = () =>
    run("send", async () => {
      await api("/auth/email-codes", { method: "POST", body: { email } });
      setSent(true);
      setCode("");
      setWait(RESEND_SECONDS);
      codeRef.current?.focus();
    });

  const verify = () =>
    run("verify", async () => {
      if (code.length !== 6) throw new Error("숫자 6자리를 적어 주세요.");
      const user = await api<SessionUser>("/auth/email-codes/verify", {
        method: "POST",
        body: { email, code },
      });
      onVerified?.();
      setUser(user);
    });

  return (
    <div>
      {sent ? (
        <>
          <label htmlFor={id} className="font-semibold">
            인증번호
          </label>
          <p id={`${id}-hint`} role="status" className="text-base text-muted">
            메일로 보냈어요. 10분 안에 적어 주세요.
          </p>
          <div className="mt-2 flex gap-2">
            <input
              ref={codeRef}
              id={id}
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-describedby={`${id}-hint`}
              value={code}
              onChange={(event) =>
                // 메일에서 복사하면 공백이 섞일 수 있어서 숫자만 남긴다.
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                // 바깥 폼이 저장되지 않게 한다.
                event.preventDefault();
                void verify();
              }}
              className="h-[52px] w-full min-w-0 max-w-[200px] rounded-2xl bg-face px-4 text-xl font-semibold tracking-[0.2em] tabular-nums focus-visible:bg-white focus-visible:outline-offset-0"
            />
            <button
              type="button"
              onClick={() => void verify()}
              disabled={Boolean(busy)}
              className={`${button} min-h-[52px] shrink-0`}
            >
              {busy === "verify" ? "확인 중…" : "확인"}
            </button>
          </div>
          <button
            type="button"
            onClick={() => void send()}
            disabled={Boolean(busy) || wait > 0}
            className="mt-1 min-h-11 text-base font-semibold text-brand underline underline-offset-4 tabular-nums disabled:text-muted disabled:no-underline"
          >
            {busy === "send"
              ? "보내는 중…"
              : wait > 0
                ? `${wait}초 뒤에 다시 받을 수 있어요`
                : "인증번호 다시 받기"}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => void send()}
          disabled={Boolean(busy)}
          className={button}
        >
          {busy === "send" ? "보내는 중…" : "인증번호 받기"}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-base font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
