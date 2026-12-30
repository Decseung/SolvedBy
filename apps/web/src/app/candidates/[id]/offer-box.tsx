"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ApiError } from "@/lib/client-api";
import { useSession } from "@/lib/session";

const primary =
  "inline-flex min-h-11 items-center bg-ink px-5 text-[15px] font-semibold text-white hover:bg-blue disabled:bg-muted";

export function OfferBox({ candidateId }: { candidateId: string }) {
  const { status, user, reload } = useSession();

  if (status === "loading") return <div className="mt-6 h-11" />;
  if (status === "error") {
    return (
      <div role="alert" className="mt-6 max-w-[460px] text-[15px]">
        <p>로그인 상태를 확인하지 못해서 오퍼를 보낼 수 없어요.</p>
        <button
          type="button"
          onClick={() => reload()}
          className="mt-2 h-11 border border-[#8a8fa8] px-4 font-medium hover:border-ink hover:bg-mist"
        >
          다시 시도
        </button>
      </div>
    );
  }
  if (!user) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/candidates/${candidateId}`)}`}
        className={`mt-6 ${primary}`}
      >
        기업으로 로그인하고 오퍼 보내기
      </Link>
    );
  }
  if (user.role !== "COMPANY") return null;
  // 다른 카드나 다른 계정에 입력과 결과가 남지 않게 한다.
  return (
    <OfferForm key={`${user.id}:${candidateId}`} candidateId={candidateId} />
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

  if (done) {
    return (
      <div role="status" className="mt-6 max-w-[460px] bg-mist p-5">
        <p className="font-semibold">
          {done === "sent"
            ? "오퍼를 보냈어요."
            : "이 지원자에게는 이미 오퍼를 보냈어요."}
        </p>
        <Link
          href="/offers"
          className="inline-flex min-h-11 items-center text-base font-semibold text-blue underline underline-offset-4"
        >
          보낸 오퍼 보기
        </Link>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-labelledby="offer-title"
      className="mt-8 grid max-w-[460px] gap-4"
    >
      <h2 id="offer-title" className="text-[22px] font-bold tracking-tight">
        오퍼 보내기
      </h2>
      <div className="grid gap-1">
        <label htmlFor="offer-position" className="text-[15px] font-medium">
          제안하는 직무
        </label>
        <p id="offer-position-hint" className="text-[15px] text-muted">
          {position.length}/80자
        </p>
        <input
          id="offer-position"
          required
          maxLength={80}
          value={position}
          onChange={(event) => setPosition(event.target.value)}
          aria-describedby="offer-position-hint"
          className="h-11 w-full border border-[#8a8fa8] px-3 text-base"
        />
      </div>
      <div className="grid gap-1">
        <label htmlFor="offer-message" className="text-[15px] font-medium">
          메시지
        </label>
        <p id="offer-message-hint" className="text-[15px] text-muted">
          10자 이상, {message.length}/2000자
        </p>
        <textarea
          id="offer-message"
          required
          minLength={10}
          maxLength={2000}
          rows={7}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          aria-describedby="offer-message-hint"
          className="w-full border border-[#8a8fa8] px-3 py-2.5 text-base"
        />
      </div>
      {error && (
        <p role="alert" className="text-base text-[#b3261e]">
          {error}
        </p>
      )}
      <button disabled={sending} className={`justify-self-start ${primary}`}>
        {sending ? "보내는 중…" : "오퍼 보내기"}
      </button>
    </form>
  );
}
