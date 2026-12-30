"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { type SessionUser, useSession } from "@/lib/session";
import { destination, safeNext } from "./destination";

type Mode = "login" | "signup";

const TEXT = {
  login: {
    title: "로그인",
    submit: "로그인",
    sending: "로그인하는 중…",
    other: { href: "/signup", question: "처음이신가요?", label: "가입하기" },
  },
  signup: {
    title: "가입하기",
    submit: "가입하기",
    sending: "가입하는 중…",
    other: { href: "/login", question: "계정이 있나요?", label: "로그인" },
  },
};

const input = "h-11 w-full border border-[#8a8fa8] px-3 text-base";

export function AccountForm({ mode }: { mode: Mode }) {
  const next = safeNext(useSearchParams().get("next"));
  return <Fields mode={mode} next={next} />;
}

export function Fields({ mode, next }: { mode: Mode; next: string | null }) {
  const router = useRouter();
  const { user, setUser } = useSession();
  const [role, setRole] = useState<SessionUser["role"]>("CANDIDATE");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const signup = mode === "signup";
  const text = TEXT[mode];

  // 방금 로그인했든 이미 로그인한 채로 들어왔든 여기서 한 번만 이동시킨다.
  useEffect(() => {
    if (user) router.replace(destination(next, user.role));
  }, [user, next, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      const signedIn = await api<SessionUser>(`/auth/${mode}`, {
        method: "POST",
        body: {
          email,
          password,
          ...(signup && { role }),
          ...(signup && role === "COMPANY" && { companyName }),
        },
      });
      // 뒤로 돌아왔을 때 화면 상태가 남아 있을 수 있어서 비밀번호를 지운다.
      setPassword("");
      setUser(signedIn);
    } catch (failure) {
      setError((failure as Error).message);
    }
    setSending(false);
  }

  return (
    <>
      <h1 className="text-[28px] leading-tight font-bold tracking-tight">
        {text.title}
      </h1>
      {user ? (
        <p role="status" className="mt-6 text-muted">
          이동하는 중…
        </p>
      ) : (
        <>
          {/* 자바스크립트가 붙기 전에 제출해도 비밀번호가 주소에 남지 않게 post로 둔다. */}
          <form method="post" onSubmit={submit} className="mt-6 grid gap-5">
            {signup && (
              <fieldset>
                <legend className="text-[15px] font-medium">계정 종류</legend>
                <div className="flex gap-6">
                  {(
                    [
                      ["CANDIDATE", "지원자"],
                      ["COMPANY", "기업"],
                    ] as const
                  ).map(([value, label]) => (
                    <label key={value} className="flex h-11 items-center gap-2">
                      <input
                        type="radio"
                        name="role"
                        value={value}
                        checked={role === value}
                        onChange={() => setRole(value)}
                        className="size-5 accent-blue"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <div>
              <label htmlFor="email" className="text-[15px] font-medium">
                이메일
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete={signup ? "email" : "username"}
                required
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={`mt-1 ${input}`}
              />
            </div>
            <div>
              <label htmlFor="password" className="text-[15px] font-medium">
                비밀번호
              </label>
              {signup && (
                <span
                  id="password-rule"
                  className="ml-2 text-[15px] text-muted"
                >
                  10자 이상, 128자까지
                </span>
              )}
              <input
                id="password"
                name="password"
                type="password"
                autoComplete={signup ? "new-password" : "current-password"}
                required
                minLength={signup ? 10 : undefined}
                maxLength={128}
                aria-describedby={signup ? "password-rule" : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`mt-1 ${input}`}
              />
            </div>
            {signup && role === "COMPANY" && (
              <div>
                <label htmlFor="company" className="text-[15px] font-medium">
                  회사 이름
                </label>
                <span id="company-rule" className="ml-2 text-[15px] text-muted">
                  100자까지
                </span>
                <input
                  id="company"
                  name="organization"
                  autoComplete="organization"
                  required
                  // 공백만 적으면 서버에서 거절되기 전에 브라우저가 알려준다.
                  pattern=".*\S.*"
                  maxLength={100}
                  aria-describedby="company-rule"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className={`mt-1 ${input}`}
                />
              </div>
            )}
            {error && (
              <p role="alert" className="text-[15px] text-[#b3261e]">
                {error}
              </p>
            )}
            <button
              disabled={sending}
              className="h-11 bg-ink px-5 text-[15px] font-semibold text-white hover:bg-blue disabled:cursor-default disabled:bg-muted"
            >
              {sending ? text.sending : text.submit}
            </button>
          </form>
          <p className="mt-6 text-[15px] text-muted">
            {text.other.question}{" "}
            <Link
              href={
                next
                  ? `${text.other.href}?next=${encodeURIComponent(next)}`
                  : text.other.href
              }
              className="inline-flex min-h-11 items-center font-semibold text-blue underline underline-offset-4"
            >
              {text.other.label}
            </Link>
          </p>
        </>
      )}
    </>
  );
}
