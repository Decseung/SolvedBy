"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { api } from "@/lib/client-api";
import { inputClass, linkClass, submitClass, titleClass } from "../fields";

/** 가입한 이메일로 재설정 링크를 보낸다. 가입한 이메일인지는 화면에서도 알려주지 않는다. */
export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      await api("/auth/password-resets", { method: "POST", body: { email } });
      setSent(true);
    } catch (failure) {
      setError((failure as Error).message);
    }
    setSending(false);
  }

  if (sent) {
    return (
      <div role="status">
        <h1 className={titleClass}>메일을 확인해 주세요</h1>
        <p className="mt-3 break-all font-semibold">{email}</p>
        <p className="mt-1 text-muted">
          가입한 이메일이면 곧 도착해요. 안 보이면 스팸함도 봐 주세요.
        </p>
        <button
          type="button"
          onClick={() => setSent(false)}
          className={`mt-4 ${linkClass}`}
        >
          다시 보내기
        </button>
      </div>
    );
  }
  return (
    <>
      <h1 className={titleClass}>비밀번호를 잊으셨나요?</h1>
      <p className="mt-2 text-muted">새로 정할 수 있는 링크를 보내드려요.</p>
      <form method="post" onSubmit={submit} className="mt-6 grid gap-5 lg:mt-8">
        <div>
          <label htmlFor="email" className="font-semibold">
            가입한 이메일
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClass}
          />
        </div>
        {error && (
          <p role="alert" className="text-base font-medium text-danger">
            {error}
          </p>
        )}
        <button disabled={sending} className={submitClass}>
          {sending ? "보내는 중…" : "링크 받기"}
        </button>
      </form>
      <p className="mt-3 text-center lg:mt-5">
        <Link href="/login" className={linkClass}>
          로그인으로 돌아가기
        </Link>
      </p>
    </>
  );
}
