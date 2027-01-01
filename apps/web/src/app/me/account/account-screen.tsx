"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  isProvider,
  type Provider,
  ProviderLogo,
  PROVIDERS,
} from "@/app/(account)/social";
import {
  dangerButton,
  errorMessage,
  ErrorText,
  inputClass,
  plainButton,
  primaryButton,
  secondaryButton,
  useAction,
} from "@/app/me/card/form";
import { EmailVerification } from "@/components/email-verification";
import { api } from "@/lib/client-api";
import { RequireRole, type SessionUser, useSession } from "@/lib/session";

interface Account {
  email: string | null;
  hasPassword: boolean;
  providers: { provider: Provider; isLinked: boolean; isEnabled: boolean }[];
}

const LINK_ERRORS: Record<string, string> = {
  oauth_cancelled: "연결을 취소했어요.",
  oauth_failed: "연결하지 못했어요. 다시 시도해 주세요.",
  link_taken: "다른 회원이 쓰고 있는 계정이라 연결할 수 없어요.",
  link_exists: "이미 다른 계정이 연결돼 있어요. 먼저 연결을 끊어 주세요.",
};

const section = "border-t border-line py-8";
const heading = "text-2xl font-bold tracking-[-0.035em]";

export function AccountScreen() {
  const { user } = useSession();
  return (
    <div className="mt-8">
      <RequireRole>{user && <Settings user={user} />}</RequireRole>
      <p className="flex flex-wrap gap-x-5 text-base text-muted">
        {[
          ["/terms", "이용약관"],
          ["/privacy", "개인정보 처리방침"],
        ].map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-brand"
          >
            {label}
          </Link>
        ))}
      </p>
    </div>
  );
}

function Settings({ user }: { user: SessionUser }) {
  const [account, setAccount] = useState<Account>();
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api<Account>("/auth/account", { signal: controller.signal })
      .then((found) => {
        if (controller.signal.aborted) return;
        setAccount(found);
        setError("");
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      });
    return () => controller.abort();
  }, [version]);

  const reload = () => setVersion((current) => current + 1);

  return (
    <>
      <LoginInfo user={user} />
      {error ? (
        <div role="alert" className="rounded-3xl bg-face p-6">
          <p className="font-semibold">계정 정보를 불러오지 못했어요.</p>
          <p className="mt-1 text-muted">{error}</p>
          <button
            type="button"
            onClick={reload}
            className={`${primaryButton} mt-4`}
          >
            다시 시도
          </button>
        </div>
      ) : !account ? (
        <div
          role="status"
          aria-label="계정 정보를 불러오는 중"
          className="h-[280px] rounded-3xl bg-face"
        />
      ) : (
        <>
          {account.hasPassword && <Password email={account.email} />}
          <Links account={account} onChanged={reload} />
          <Leave user={user} hasPassword={account.hasPassword} />
        </>
      )}
    </>
  );
}

function LoginInfo({ user }: { user: SessionUser }) {
  const { logout } = useSession();
  const { busy, error, run } = useAction();
  return (
    <div className="pb-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="text-base text-muted">
            {user.role === "COMPANY" ? "기업 계정" : "지원자 계정"}
          </p>
          <p className="text-lg font-semibold break-all">
            {user.email ?? "등록된 이메일이 없어요"}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(logout)}
          className={secondaryButton}
        >
          {busy ? "나가는 중…" : "로그아웃"}
        </button>
      </div>
      {user.isAdmin && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/admin/companies" className={secondaryButton}>
            기업 확인 처리하기
          </Link>
          <Link href="/admin/reports" className={secondaryButton}>
            신고 처리하기
          </Link>
          <Link href="/admin/moderation" className={secondaryButton}>
            조치한 것 보기
          </Link>
        </div>
      )}
      {user.isAdmin && user.email && user.verifiedEmails.length === 0 && (
        <div className="mt-6">
          <p className="mb-3">
            이메일을 인증하면 새 신고와 기업 확인 신청을 메일로 알려드려요.
          </p>
          <EmailVerification email={user.email} />
        </div>
      )}
      {error && (
        <div className="mt-3">
          <ErrorText>{`로그아웃하지 못했어요. ${error}`}</ErrorText>
        </div>
      )}
    </div>
  );
}

function PasswordInput({
  label,
  hint,
  autoComplete,
  minLength,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {hint && (
        <span id={`${id}-hint`} className="ml-2 text-base text-muted">
          {hint}
        </span>
      )}
      <input
        id={id}
        type="password"
        required
        minLength={minLength}
        maxLength={128}
        autoComplete={autoComplete}
        aria-describedby={hint ? `${id}-hint` : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      />
    </div>
  );
}

function Password({ email }: { email: string | null }) {
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [done, setDone] = useState(false);

  function close() {
    setOpen(false);
    setCurrent("");
    setNext("");
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    run(async () => {
      await api("/auth/account/password", {
        method: "PUT",
        body: { currentPassword: current, newPassword: next },
      });
      close();
      setDone(true);
    });
  }

  return (
    <section aria-labelledby="password-title" className={section}>
      <h2 id="password-title" className={heading}>
        비밀번호
      </h2>
      <p role="status" className="mt-2 font-semibold text-brand empty:hidden">
        {done ? "비밀번호를 바꿨어요. 다른 기기에서는 로그아웃했어요." : ""}
      </p>
      {open ? (
        <form method="post" onSubmit={submit} className="mt-5">
          {/* 비밀번호 관리 프로그램이 어느 계정인지 알 수 있게 한다. */}
          <input
            type="text"
            autoComplete="username"
            value={email ?? ""}
            readOnly
            hidden
          />
          <fieldset disabled={busy} className="grid min-w-0 gap-5">
            <PasswordInput
              label="지금 비밀번호"
              autoComplete="current-password"
              value={current}
              onChange={setCurrent}
            />
            <PasswordInput
              label="새 비밀번호"
              hint="10자 이상, 128자까지"
              autoComplete="new-password"
              minLength={10}
              value={next}
              onChange={setNext}
            />
            <ErrorText>{error}</ErrorText>
            <div className="flex flex-wrap gap-2">
              <button className={primaryButton}>
                {busy ? "바꾸는 중…" : "비밀번호 바꾸기"}
              </button>
              <button type="button" onClick={close} className={plainButton}>
                취소
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            setDone(false);
            setOpen(true);
          }}
          className={`${secondaryButton} mt-4`}
        >
          비밀번호 바꾸기
        </button>
      )}
    </section>
  );
}

function Links({
  account,
  onChanged,
}: {
  account: Account;
  onChanged: () => void;
}) {
  const params = useSearchParams();
  const { busy, error, run } = useAction();
  const [touched, setTouched] = useState(false);
  const shown = account.providers.filter((p) => p.isLinked || p.isEnabled);
  const linkedCount = account.providers.filter((p) => p.isLinked).length;
  if (shown.length === 0) return null;

  // 주소에 적힌 글자는 그대로 내보내지 않고, 아는 값일 때만 정해 둔 문장을 보여준다.
  const code = params.get("error") ?? "";
  const linked = params.get("linked");
  const failure = Object.hasOwn(LINK_ERRORS, code) ? LINK_ERRORS[code] : "";
  const success =
    isProvider(linked) &&
    account.providers.some((p) => p.provider === linked && p.isLinked)
      ? `${PROVIDERS[linked]} 계정을 연결했어요.`
      : "";

  const link = (provider: Provider) =>
    run(async () => {
      setTouched(true);
      const { url } = await api<{ url: string }>(
        `/auth/account/links/${provider}`,
        { method: "POST" },
      );
      window.location.assign(url);
    });
  const unlink = (provider: Provider) =>
    run(async () => {
      setTouched(true);
      await api(`/auth/account/links/${provider}`, { method: "DELETE" });
      onChanged();
    });

  return (
    <section aria-labelledby="links-title" className={section}>
      <h2 id="links-title" className={heading}>
        소셜 로그인
      </h2>
      <p className="mt-1 text-muted">
        연결해 두면 그 계정으로도 로그인할 수 있어요.
      </p>
      {!touched && success && (
        <p role="status" className="mt-3 font-semibold text-brand">
          {success}
        </p>
      )}
      {(error || (!touched && failure)) && (
        <div className="mt-3">
          <ErrorText>{error || failure}</ErrorText>
        </div>
      )}
      <ul className="mt-4 grid gap-2">
        {shown.map(({ provider, isLinked }) => {
          const only = isLinked && !account.hasPassword && linkedCount === 1;
          return (
            <li
              key={provider}
              className="flex min-h-[68px] flex-wrap items-center gap-x-3 rounded-2xl bg-face py-2 pr-2 pl-4"
            >
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-xl ${provider === "kakao" ? "bg-[#fee500]" : "bg-white"}`}
              >
                <ProviderLogo provider={provider} />
              </span>
              <span className="font-semibold">{PROVIDERS[provider]}</span>
              {only ? (
                <span className="ml-auto pr-3 text-base text-muted">
                  하나뿐인 로그인 방법
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => (isLinked ? unlink : link)(provider)}
                  aria-label={`${PROVIDERS[provider]} ${isLinked ? "연결 끊기" : "연결하기"}`}
                  className={`${isLinked ? plainButton : "button bg-white px-4 hover:bg-face-deep"} ml-auto`}
                >
                  {isLinked ? "연결 끊기" : "연결하기"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Leave({
  user,
  hasPassword,
}: {
  user: SessionUser;
  hasPassword: boolean;
}) {
  const { logout } = useSession();
  const { busy, error, setError, run } = useAction();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const titleRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (open) titleRef.current?.focus();
  }, [open]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    run(async () => {
      await api("/auth/account", {
        method: "DELETE",
        body: hasPassword ? { password } : {},
      });
      // 서버에서는 이미 지워졌다. 화면도 로그아웃 상태로 바꾸고 첫 화면으로 보낸다.
      await logout();
    });
  }

  return (
    <section aria-labelledby="leave-title" className={section}>
      <h2 id="leave-title" className={heading}>
        탈퇴
      </h2>
      {open ? (
        <form
          method="post"
          onSubmit={submit}
          className="mt-4 rounded-3xl bg-face p-5 sm:p-6"
        >
          <p
            ref={titleRef}
            tabIndex={-1}
            className="font-semibold outline-none"
          >
            {user.role === "COMPANY"
              ? "회사 소개와 보낸 오퍼가 모두 지워져요. 수락한 지원자의 연락처도 볼 수 없어요."
              : "내 카드와 받은 오퍼가 모두 지워져요."}{" "}
            되돌릴 수 없어요.
          </p>
          <fieldset disabled={busy} className="mt-4 grid min-w-0 gap-4">
            {hasPassword && (
              <PasswordInput
                label="비밀번호"
                autoComplete="current-password"
                value={password}
                onChange={setPassword}
              />
            )}
            <ErrorText>{error}</ErrorText>
            <div className="flex flex-wrap gap-2">
              <button className={dangerButton}>
                {busy ? "지우는 중…" : "모두 지우고 탈퇴"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setPassword("");
                  setError("");
                }}
                className={secondaryButton}
              >
                취소
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`${secondaryButton} mt-4`}
        >
          탈퇴하기
        </button>
      )}
    </section>
  );
}
