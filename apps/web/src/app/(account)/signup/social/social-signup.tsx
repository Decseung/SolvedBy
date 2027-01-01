"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/client-api";
import { type SessionUser, useSession } from "@/lib/session";
import { destination, safeNext } from "../../destination";
import {
  CompanyField,
  ConsentField,
  linkClass,
  NO_CONSENT,
  RoleField,
  submitClass,
  titleClass as title,
  withNext,
} from "../../fields";
import {
  isProvider,
  ProviderLogo,
  PROVIDERS,
  takeReturning,
} from "../../social";

interface Pending {
  provider: string;
  email: string | null;
}

export function SocialSignupLoading() {
  return (
    <>
      <h1 className={title}>거의 다 됐어요</h1>
      <div role="status" aria-label="불러오는 중" className="mt-6 grid gap-5">
        <div className="h-[54px] rounded-xl bg-face" />
        <div className="h-[110px] rounded-xl bg-face" />
        <div className="h-[54px] rounded-xl bg-face" />
      </div>
    </>
  );
}

/** 소셜 계정으로 처음 온 사람이 지원자인지 기업인지 고르고 가입을 마친다. */
export function SocialSignup() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const { user, setUser } = useSession();
  const [pending, setPending] = useState<Pending>();
  const [expired, setExpired] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [role, setRole] = useState<SessionUser["role"] | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [consent, setConsent] = useState(NO_CONSENT);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [duplicate, setDuplicate] = useState(false);

  useEffect(() => {
    if (user) router.replace(destination(next, user.role));
  }, [user, next, router]);

  useEffect(() => {
    // 로그인 화면이 아니라 여기로 돌아왔으니, 로그인 화면이 나중에 헛되이 확인하지 않게 한다.
    takeReturning();
    const controller = new AbortController();
    api<Pending>("/auth/oauth/pending", { signal: controller.signal })
      .then((found) => {
        if (!controller.signal.aborted) setPending(found);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 401) setExpired(true);
        else setLoadError((cause as Error).message);
      });
    return () => controller.abort();
  }, [attempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!role) return;
    setSending(true);
    setError("");
    setDuplicate(false);
    try {
      setUser(
        await api<SessionUser>("/auth/oauth/signup", {
          method: "POST",
          body: {
            role,
            ...consent,
            ...(role === "COMPANY" && { companyName }),
          },
        }),
      );
    } catch (cause) {
      const status = cause instanceof ApiError ? cause.status : 0;
      if (status === 401) setExpired(true);
      else {
        setDuplicate(status === 409);
        setError((cause as Error).message);
      }
    }
    setSending(false);
  }

  if (user) {
    return (
      <>
        <h1 className={title}>거의 다 됐어요</h1>
        <p role="status" className="mt-6 text-muted">
          이동하는 중…
        </p>
      </>
    );
  }
  if (expired) {
    return (
      <div role="alert">
        <h1 className={title}>시간이 조금 지났어요</h1>
        <p className="mt-2 text-muted">
          안전을 위해 처음부터 다시 시작해 주세요.
        </p>
        <Link
          href={withNext("/signup", next)}
          className={`mt-6 ${submitClass}`}
        >
          다시 시작하기
        </Link>
      </div>
    );
  }
  if (loadError) {
    return (
      <div role="alert">
        <h1 className={title}>불러오지 못했어요</h1>
        <p className="mt-2 text-muted">{loadError}</p>
        <button
          type="button"
          onClick={() => {
            setLoadError("");
            setAttempt(attempt + 1);
          }}
          className={`mt-6 ${submitClass}`}
        >
          다시 시도
        </button>
      </div>
    );
  }
  if (!pending) return <SocialSignupLoading />;

  const provider = isProvider(pending.provider) ? pending.provider : null;
  return (
    <>
      <h1 className={title}>거의 다 됐어요</h1>
      {provider && (
        <p className="mt-2 flex items-center gap-2 text-base text-muted">
          <span
            className={`grid size-7 shrink-0 place-items-center rounded-lg ${provider === "kakao" ? "bg-[#fee500]" : "text-ink"}`}
          >
            <ProviderLogo provider={provider} className="scale-75" />
          </span>
          <span className="min-w-0 break-all">
            {pending.email ?? `${PROVIDERS[provider]} 계정으로 가입해요`}
          </span>
        </p>
      )}
      <form method="post" onSubmit={submit} className="mt-6 grid gap-5 lg:mt-8">
        <RoleField
          legend="어떻게 쓰실 건가요?"
          value={role}
          onChange={setRole}
        />
        {role === "COMPANY" && (
          <CompanyField value={companyName} onChange={setCompanyName} />
        )}
        <ConsentField value={consent} onChange={setConsent} />
        {error && (
          <p role="alert" className="text-base font-medium text-danger">
            {error}
          </p>
        )}
        <button disabled={sending} className={submitClass}>
          {sending ? "가입하는 중…" : "시작하기"}
        </button>
      </form>
      {duplicate && (
        <p className="mt-3 text-center">
          <Link href={withNext("/login", next)} className={linkClass}>
            처음 가입했던 방법으로 로그인
          </Link>
        </p>
      )}
    </>
  );
}
