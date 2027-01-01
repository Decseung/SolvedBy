"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EmailVerification } from "@/components/email-verification";
import { Tick } from "@/components/logo";
import { api, ApiError } from "@/lib/client-api";
import { isVerifiedEmail, useSession } from "@/lib/session";

const box = "rounded-[28px] p-6 md:p-8";
const floating = `${box} bg-white shadow-lift`;
const heading = "text-2xl font-bold tracking-[-0.04em]";
const primary =
  "button w-full bg-brand text-white hover:bg-brand-deep disabled:bg-hint";
const field =
  "mt-2 w-full rounded-2xl bg-face px-4 text-base focus-visible:bg-white";

export function OfferBox({ candidateId }: { candidateId: string }) {
  const { status, user, reload } = useSession();

  if (status === "loading") {
    return <div className="h-[204px] rounded-[28px] bg-face" />;
  }
  if (status === "error") {
    return (
      <div role="alert" className={`${box} bg-face`}>
        <p className="font-[650]">
          로그인 상태를 확인하지 못해서 오퍼를 보낼 수 없어요.
        </p>
        <button
          type="button"
          onClick={() => reload()}
          className="button mt-5 bg-face-deep hover:bg-line"
        >
          다시 시도
        </button>
      </div>
    );
  }
  if (!user) {
    return (
      <section aria-labelledby="offer-title" className={floating}>
        <h2 id="offer-title" className={heading}>
          오퍼 보내기
        </h2>
        <p className="mt-2 text-base text-muted">
          기업 계정으로 로그인하면 보낼 수 있어요.
        </p>
        <Link
          href={`/login?next=${encodeURIComponent(`/candidates/${candidateId}`)}`}
          className={`mt-6 ${primary}`}
        >
          기업으로 로그인
        </Link>
      </section>
    );
  }
  if (user.role !== "COMPANY") return null;
  if (!user.email || !isVerifiedEmail(user, user.email)) {
    return <VerifyFirst key={user.id} loginEmail={user.email} />;
  }
  // 다른 카드나 다른 계정에 입력과 결과가 남지 않게 한다.
  return (
    <OfferForm key={`${user.id}:${candidateId}`} candidateId={candidateId} />
  );
}

/** 답을 알릴 이메일이 확인되지 않은 기업은 인증부터 한다. */
function VerifyFirst({ loginEmail }: { loginEmail: string | null }) {
  const [value, setValue] = useState(loginEmail ?? "");
  const email = value.trim();
  return (
    <section aria-labelledby="offer-title" className={floating}>
      <h2 id="offer-title" className={heading}>
        이메일을 인증해 주세요
      </h2>
      <p id="offer-email-hint" className="mt-2 mb-6 text-base text-muted">
        지원자가 답하면 이 이메일로 알려드려요. 로그인 이메일로도 써요.
      </p>
      <label htmlFor="offer-email" className="text-base font-[650]">
        이메일
      </label>
      <input
        id="offer-email"
        type="email"
        autoComplete="email"
        maxLength={254}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        aria-describedby="offer-email-hint"
        className={`mb-4 h-[52px] ${field}`}
      />
      <EmailVerification key={email} email={email} main />
    </section>
  );
}

function OfferForm({ candidateId }: { candidateId: string }) {
  const [position, setPosition] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<"sent" | "duplicate">();
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = {
      candidateId,
      position: position.trim(),
      message: message.trim(),
    };
    if (!body.position) return setError("제안하는 직무를 적어 주세요.");
    if (body.message.length < 10) {
      return setError("메시지를 10자 이상 적어 주세요.");
    }
    setSending(true);
    setError("");
    try {
      await api("/offers", { method: "POST", body });
      setDone("sent");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setDone("duplicate");
      } else {
        setError((cause as Error).message);
      }
    } finally {
      setSending(false);
    }
  }

  if (done) return <Done sent={done === "sent"} />;

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-labelledby="offer-title"
      className={floating}
    >
      <h2 id="offer-title" className={heading}>
        오퍼 보내기
      </h2>
      <div className="mt-6">
        <div className="flex items-baseline justify-between gap-3 text-base">
          <label htmlFor="offer-position" className="font-[650]">
            제안하는 직무
          </label>
          <p id="offer-position-hint" className="text-muted tabular-nums">
            {position.length}/80자
          </p>
        </div>
        <input
          id="offer-position"
          required
          maxLength={80}
          value={position}
          onChange={(event) => setPosition(event.target.value)}
          aria-describedby="offer-position-hint"
          className={`h-[52px] ${field}`}
        />
      </div>
      <div className="mt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-base">
          <label htmlFor="offer-message" className="font-[650]">
            메시지
          </label>
          <p id="offer-message-hint" className="text-muted tabular-nums">
            10자 이상, {message.length}/2000자
          </p>
        </div>
        <textarea
          id="offer-message"
          required
          minLength={10}
          maxLength={2000}
          rows={5}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          aria-describedby="offer-message-hint"
          className={`block resize-y py-3 ${field}`}
        />
      </div>
      {error && (
        <p role="alert" className="mt-4 text-base text-danger">
          {error}
        </p>
      )}
      <button disabled={sending} className={`mt-6 ${primary}`}>
        {sending ? "보내는 중…" : "오퍼 보내기"}
      </button>
    </form>
  );
}

function Done({ sent }: { sent: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  // 긴 폼이 사라지면서 결과가 화면 밖으로 밀리지 않게 초점을 옮긴다.
  useEffect(() => ref.current?.focus(), []);

  return (
    <div
      ref={ref}
      role="status"
      tabIndex={-1}
      className={`scroll-mt-24 outline-none ${box} ${sent ? "bg-peach" : "bg-face"}`}
    >
      {sent && <Tick className="mb-5 size-11" />}
      <p className={heading}>
        {sent ? "오퍼를 보냈어요" : "이미 오퍼를 보냈어요"}
      </p>
      <p className={`mt-2 text-base ${sent ? "" : "text-muted"}`}>
        {sent
          ? "상대는 14일 안에 답할 수 있어요."
          : "한 사람에게는 한 번만 보낼 수 있어요."}
      </p>
      <Link
        href="/offers"
        className={`button mt-6 ${sent ? "bg-white hover:bg-peach-soft" : "bg-face-deep hover:bg-line"}`}
      >
        보낸 오퍼 보기
      </Link>
    </div>
  );
}
