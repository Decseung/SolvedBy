"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/lib/session";
import { useCardStates } from "./card-states";

/** 기업에만 보인다. text가 있으면 글자도 함께 보여준다. */
export function SaveButton({
  id,
  name,
  withText = false,
  className = "",
}: {
  id: string;
  name: string;
  withText?: boolean;
  className?: string;
}) {
  const { find, toggle } = useCardStates();
  const [busy, setBusy] = useState(false);
  const state = find(id);
  if (!state) return null;
  return (
    <button
      type="button"
      aria-pressed={state.isSaved}
      aria-label={withText ? undefined : `${name} 카드 저장`}
      onClick={async () => {
        // 앞 요청이 끝나기 전에 또 누르면 순서가 뒤바뀔 수 있다.
        if (busy) return;
        setBusy(true);
        await toggle(id);
        setBusy(false);
      }}
      className={`flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl hover:bg-face-deep aria-pressed:text-brand ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={`size-6 stroke-current stroke-2 ${state.isSaved ? "fill-current" : "fill-none"}`}
        strokeLinejoin="round"
      >
        <path d="M6.5 4h11v16L12 15.8 6.5 20z" />
      </svg>
      {withText && "카드 저장"}
    </button>
  );
}

const OFFER_MARKS = {
  ACCEPTED: "연락처 열림",
  PENDING: "답 기다리는 중",
  DECLINED: "거절",
  EXPIRED: "기한 지남",
  REMOVED: "내려진 오퍼",
};

/** 이미 오퍼를 보낸 카드라면 어떻게 됐는지 보여준다. */
export function OfferMark({ id }: { id: string }) {
  const offer = useCardStates().find(id)?.offer;
  if (!offer) return null;
  return (
    <span
      className={`rounded-lg px-2 font-semibold ${offer.status === "ACCEPTED" ? "bg-peach text-ink" : "bg-face-deep text-muted"}`}
    >
      {OFFER_MARKS[offer.status]}
    </span>
  );
}

export function SavedCardsLink() {
  const { user } = useSession();
  if (user?.role !== "COMPANY") return null;
  return (
    <Link
      href="/candidates/saved"
      className="ml-auto inline-flex h-11 items-center font-[650] text-brand underline-offset-4 hover:underline"
    >
      저장한 카드
    </Link>
  );
}
