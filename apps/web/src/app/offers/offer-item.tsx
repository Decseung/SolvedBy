"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Byline } from "@/components/byline";
import { api, ApiError } from "@/lib/client-api";

interface Offer {
  id: string;
  position: string;
  message: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "EXPIRED";
  createdAt: string;
  expiresAt: string;
}

export interface ReceivedOffer extends Offer {
  company: { name: string };
}

export interface SentOffer extends Offer {
  candidate: { id: string; displayName: string; headline: string };
  contactEmail: string | null;
}

const day = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "long",
  day: "numeric",
});
const formatDay = (iso: string) => day.format(new Date(iso));

const primary =
  "h-11 bg-ink px-5 text-[15px] font-semibold text-white hover:bg-blue disabled:bg-muted";
const secondary =
  "h-11 border border-[#8a8fa8] px-4 font-medium hover:border-ink hover:bg-mist disabled:text-muted";

export function ReceivedOfferItem({
  offer,
  confirming,
  onConfirm,
  onAnswered,
  onConflict,
}: {
  offer: ReceivedOffer;
  /** 확인 중인 답(true는 수락). 이 오퍼를 확인 중이 아니면 undefined */
  confirming: boolean | undefined;
  onConfirm: (accept: boolean | undefined) => void;
  onAnswered: (offer: ReceivedOffer) => void;
  onConflict: (message: string) => void;
}) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const acceptRef = useRef<HTMLButtonElement>(null);
  const declineRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);

  async function respond(accept: boolean) {
    setSending(true);
    setError("");
    try {
      const next = await api<ReceivedOffer>(`/offers/${offer.id}/response`, {
        method: "PUT",
        body: { accept },
      });
      // 누른 버튼이 사라지므로 결과 문장으로 초점을 옮긴다.
      flushSync(() => onAnswered(next));
      statusRef.current?.focus();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        onConfirm(undefined);
        onConflict(cause.message);
      } else {
        setError((cause as Error).message);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <article>
      <h2 className="font-serif text-[22px] leading-snug font-semibold tracking-[-0.03em]">
        {offer.position}
      </h2>
      <p className="mt-1 text-[15px] text-muted">
        <span className="font-semibold text-ink">{offer.company.name}</span>,{" "}
        {formatDay(offer.createdAt)}에 받음
      </p>
      <p className="mt-3 text-base whitespace-pre-line">{offer.message}</p>
      <p ref={statusRef} tabIndex={-1} className="mt-4 text-base font-semibold">
        {offer.status === "PENDING" &&
          `${formatDay(offer.expiresAt)}까지 답할 수 있어요.`}
        {offer.status === "ACCEPTED" &&
          "수락했어요. 이 기업에 연락 이메일이 공개됐어요."}
        {offer.status === "DECLINED" && "거절했어요."}
        {offer.status === "EXPIRED" && "답할 기한이 지났어요."}
      </p>
      {offer.status === "PENDING" &&
        (confirming !== undefined ? (
          <div className="mt-3 bg-mist p-4">
            <p className="text-base">
              {confirming
                ? `수락하면 내 연락 이메일이 ${offer.company.name}에 공개돼요. 되돌릴 수 없어요.`
                : `거절하면 되돌릴 수 없고, ${offer.company.name}에서 다시 제안할 수 없어요.`}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={sending}
                onClick={() => respond(confirming)}
                className={primary}
              >
                {sending
                  ? "저장하는 중…"
                  : confirming
                    ? "연락처 공개하고 수락"
                    : "거절하기"}
              </button>
              <button
                type="button"
                autoFocus
                disabled={sending}
                onClick={() => {
                  flushSync(() => onConfirm(undefined));
                  (confirming ? acceptRef : declineRef).current?.focus();
                }}
                className={secondary}
              >
                취소
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              ref={acceptRef}
              type="button"
              disabled={sending}
              onClick={() => onConfirm(true)}
              className={primary}
            >
              수락
            </button>
            <button
              ref={declineRef}
              type="button"
              disabled={sending}
              onClick={() => onConfirm(false)}
              className={secondary}
            >
              거절
            </button>
          </div>
        ))}
      {error && (
        <p role="alert" className="mt-3 text-base text-[#b3261e]">
          {error}
        </p>
      )}
    </article>
  );
}

export function SentOfferItem({ offer }: { offer: SentOffer }) {
  const { candidate, contactEmail } = offer;
  return (
    <article>
      <h2 className="font-serif text-[22px] leading-snug font-semibold tracking-[-0.03em]">
        <Link
          href={`/candidates/${candidate.id}`}
          className="inline-block min-h-11 py-1.5 hover:text-blue hover:underline"
        >
          {candidate.headline}
        </Link>
      </h2>
      <Byline name={candidate.displayName} className="text-[15px]" />
      <p className="mt-3 text-base font-semibold">{offer.position}</p>
      <p className="mt-1 text-base whitespace-pre-line">{offer.message}</p>
      <p className="mt-3 text-[15px] text-muted">
        {formatDay(offer.createdAt)}에 보냄
      </p>
      <p className="mt-1 text-base font-semibold">
        {offer.status === "PENDING" &&
          `답을 기다리는 중이에요. 기한은 ${formatDay(offer.expiresAt)}까지예요.`}
        {offer.status === "ACCEPTED" && "지원자가 수락했어요."}
        {offer.status === "DECLINED" && "지원자가 거절했어요."}
        {offer.status === "EXPIRED" && "답 없이 기한이 지났어요."}
      </p>
      {contactEmail && (
        <p className="text-base">
          연락처{" "}
          <a
            href={`mailto:${encodeURIComponent(contactEmail).replace("%40", "@")}`}
            className="inline-flex min-h-11 items-center font-semibold break-all text-blue underline underline-offset-4"
          >
            {contactEmail}
          </a>
        </p>
      )}
    </article>
  );
}
