"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client-api";
import { type SessionUser, useSession } from "@/lib/session";
import { destination, safeNext } from "./destination";
import {
  CompanyField,
  ConsentField,
  inputClass,
  linkClass,
  NO_CONSENT,
  RoleField,
  submitClass,
  titleClass,
  withNext,
} from "./fields";
import { SocialButtons, takeReturning } from "./social";

type Mode = "login" | "signup";

const TEXT = {
  login: {
    title: "다시 만나서 반가워요",
    email: "이메일로 로그인",
    submit: "로그인",
    sending: "로그인하는 중…",
    back: "다른 방법으로 로그인",
    other: { href: "/signup", question: "처음이신가요?", label: "가입하기" },
  },
  signup: {
    title: "처음 만나서 반가워요",
    email: "이메일로 가입",
    submit: "가입하기",
    sending: "가입하는 중…",
    back: "다른 방법으로 가입",
    other: { href: "/login", question: "계정이 있나요?", label: "로그인" },
  },
};

const OAUTH_ERRORS: Record<string, string> = {
  oauth_unavailable: "아직 준비 중인 방법이에요. 다른 방법을 골라 주세요.",
  oauth_cancelled: "로그인을 취소했어요. 다시 골라 주세요.",
  oauth_failed: "로그인하지 못했어요. 다시 시도해 주세요.",
  suspended: "이용이 정지된 계정이에요. 이용약관의 문의 이메일로 알려 주세요.",
  email_exists:
    "이미 가입한 이메일이에요. 처음 가입했던 방법으로 로그인하면 내 계정에서 연결할 수 있어요.",
};

export function AccountForm({ mode }: { mode: Mode }) {
  const params = useSearchParams();
  const code = params.get("error") ?? "";
  // 주소에 적힌 글자는 화면에 내보내지 않고, 아는 값일 때만 정해 둔 문장을 보여준다.
  const notice = Object.hasOwn(OAUTH_ERRORS, code) ? OAUTH_ERRORS[code] : "";
  return (
    <Fields mode={mode} next={safeNext(params.get("next"))} notice={notice} />
  );
}

export function Fields({
  mode,
  next,
  notice = "",
}: {
  mode: Mode;
  next: string | null;
  notice?: string;
}) {
  const router = useRouter();
  const { status, user, setUser, reload } = useSession();
  const [checking, setChecking] = useState(false);
  const [role, setRole] = useState<SessionUser["role"]>("CANDIDATE");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [consent, setConsent] = useState(NO_CONSENT);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const emailRef = useRef<HTMLInputElement>(null);
  const signup = mode === "signup";
  const text = TEXT[mode];

  // 방금 로그인했든 이미 로그인한 채로 들어왔든 여기서 한 번만 이동시킨다.
  useEffect(() => {
    if (user) router.replace(destination(next, user.role));
  }, [user, next, router]);

  // 소셜 로그인은 서버가 쿠키만 주고 돌려보내므로, 로그인됐는지 직접 물어본다.
  useEffect(() => {
    if (status !== "guest" || !takeReturning() || notice) return;
    void Promise.resolve().then(async () => {
      setChecking(true);
      await reload();
      setChecking(false);
    });
  }, [status, notice, reload]);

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
          ...(signup && { role, ...consent }),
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
      <h1 className={titleClass}>{text.title}</h1>
      {user || checking ? (
        <p role="status" className="mt-6 text-muted">
          이동하는 중…
        </p>
      ) : (
        <div className="group mt-5 lg:mt-9">
          {notice && (
            <p
              role="alert"
              className="mb-4 rounded-xl bg-face px-4 py-3 text-base font-medium"
            >
              {notice}
            </p>
          )}
          <div className="group-has-[details[open]]:hidden">
            <SocialButtons signup={signup} next={next} />
            <p className="my-3 text-center text-base text-muted lg:my-4">
              또는
            </p>
          </div>
          <details
            className="group/email"
            onToggle={(event) => {
              if (event.currentTarget.open) emailRef.current?.focus();
            }}
          >
            <summary className="flex h-[54px] cursor-pointer list-none items-center justify-center gap-2.5 rounded-xl bg-face-deep font-semibold group-open/email:h-11 group-open/email:w-fit group-open/email:justify-start group-open/email:gap-1 group-open/email:bg-transparent group-open/email:pr-2 group-open/email:text-muted hover:bg-line [&::-webkit-details-marker]:hidden">
              <span className="group-open/email:hidden">{text.email}</span>
              <span className="hidden items-center gap-1 group-open/email:flex">
                <svg
                  viewBox="0 0 20 20"
                  aria-hidden="true"
                  className="size-5 fill-none stroke-current stroke-2"
                >
                  <path
                    d="M12.5 4.5 7 10l5.5 5.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                {text.back}
              </span>
            </summary>
            {/* 자바스크립트가 붙기 전에 제출해도 비밀번호가 주소에 남지 않게 post로 둔다. */}
            <form method="post" onSubmit={submit} className="mt-3 grid gap-5">
              {signup && (
                <RoleField
                  legend="어떤 계정인가요?"
                  value={role}
                  onChange={setRole}
                />
              )}
              <div>
                <label htmlFor="email" className="font-semibold">
                  이메일
                </label>
                <input
                  ref={emailRef}
                  id="email"
                  name="email"
                  type="email"
                  autoComplete={signup ? "email" : "username"}
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="password" className="font-semibold">
                  비밀번호
                </label>
                {signup && (
                  <span
                    id="password-rule"
                    className="ml-2 text-base text-muted"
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
                  className={inputClass}
                />
              </div>
              {signup && role === "COMPANY" && (
                <CompanyField value={companyName} onChange={setCompanyName} />
              )}
              {signup && <ConsentField value={consent} onChange={setConsent} />}
              {error && (
                <p role="alert" className="text-base font-medium text-danger">
                  {error}
                </p>
              )}
              <button disabled={sending} className={submitClass}>
                {sending ? text.sending : text.submit}
              </button>
              {!signup && (
                <Link
                  href="/forgot-password"
                  className={`-my-2 justify-self-center ${linkClass}`}
                >
                  비밀번호를 잊었어요
                </Link>
              )}
            </form>
          </details>
          <p className="mt-3 text-center text-base text-muted lg:mt-5">
            {text.other.question}{" "}
            <Link href={withNext(text.other.href, next)} className={linkClass}>
              {text.other.label}
            </Link>
          </p>
        </div>
      )}
    </>
  );
}
