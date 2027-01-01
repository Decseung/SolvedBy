"use client";

import { type ReactNode, useState } from "react";
import { plainButton, secondaryButton, useAction } from "@/app/me/card/form";
import type { ProblemCase } from "@/lib/api";
import { api } from "@/lib/client-api";
import { formatDateTime, ReviewError, ReviewScreen } from "../review";

/** card, offer, account 중 고른 탭의 것 하나만 있다. */
interface Item {
  id: string;
  at: string;
  reason: string;
  card?: { displayName: string; headline: string; cases: ProblemCase[] };
  offer?: { position: string; message: string; companyName: string };
  account?: {
    email: string | null;
    role: "CANDIDATE" | "COMPANY";
    /** 카드를 쓰지 않은 지원자면 null */
    name: string | null;
  };
}

const TABS = { CARD: "카드", OFFER: "오퍼", ACCOUNT: "계정" };

export function ModerationScreen() {
  return (
    <ReviewScreen<Item>
      tabs={TABS}
      path="/admin/moderation"
      param="kind"
      empty="조치한 것이 없어요."
      unit="건"
      keyOf={(item) => item.id + item.at}
    >
      {(item, reload) => <Moderated item={item} onRestored={reload} />}
    </ReviewScreen>
  );
}

/** 탭마다 다른 제목, 내용, 푸는 방법 */
function describe({ id, card, offer, account }: Item): {
  title: string;
  by: string;
  content?: ReactNode;
  path: string;
  button: string;
  after: string;
} {
  if (card) {
    return {
      title: card.headline,
      by: card.displayName,
      content: card.cases.map((item) => (
        <div key={item.id} className="not-first:mt-5">
          <p className="font-semibold">{item.title}</p>
          <p className="mt-1 whitespace-pre-line">
            {[item.problem, item.decision, item.result, item.myRole].join(
              "\n\n",
            )}
          </p>
          {item.evidenceUrl && <p className="mt-1">{item.evidenceUrl}</p>}
        </div>
      )),
      path: `/admin/cards/${id}/removal`,
      button: "다시 공개할 수 있게 하기",
      after: "카드 주인이 직접 다시 공개해야 보여요.",
    };
  }
  if (offer) {
    return {
      title: offer.position,
      by: offer.companyName,
      content: <p className="whitespace-pre-line">{offer.message}</p>,
      path: `/admin/offers/${id}/removal`,
      button: "다시 보이게 하기",
      after: "지원자가 다시 읽고, 기한이 남았으면 답할 수 있어요.",
    };
  }
  const isCompany = account?.role === "COMPANY";
  return {
    title: account?.name ?? "이름 없음",
    by: [isCompany ? "기업" : "지원자", account?.email]
      .filter(Boolean)
      .join(" · "),
    path: `/admin/accounts/${id}/suspension`,
    button: "정지 풀기",
    after: isCompany
      ? "다시 로그인할 수 있어요. 기업 확인은 새로 받아야 해요."
      : "다시 로그인할 수 있어요. 내린 카드는 따로 풀어야 해요.",
  };
}

function Moderated({
  item,
  onRestored,
}: {
  item: Item;
  onRestored: () => void;
}) {
  const { busy, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);
  const { title, by, content, path, button, after } = describe(item);

  const restore = () =>
    run(async () => {
      await api(path, { method: "DELETE" });
      onRestored();
    });

  return (
    <article className="rounded-[28px] bg-face p-5 break-words sm:p-7">
      <h2 className="text-2xl leading-snug font-bold tracking-[-0.035em]">
        {title}
      </h2>
      <p>{by}</p>
      <p className="mt-3 whitespace-pre-line">
        <span className="font-semibold">이유: </span>
        {item.reason}
      </p>
      <p className="text-base text-muted">{formatDateTime(item.at)} 조치</p>
      {content && (
        <details className="mt-3 rounded-2xl bg-white px-4 sm:px-5">
          <summary className="cursor-pointer py-2.5 font-semibold">
            내용 보기
          </summary>
          <div className="pt-1 pb-4">{content}</div>
        </details>
      )}
      <ReviewError error={error} onReload={onRestored} />
      {confirming ? (
        <div className="mt-5">
          <p>{after}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void restore()}
              className={secondaryButton}
            >
              {busy ? "저장하는 중…" : button}
            </button>
            <button
              type="button"
              autoFocus
              disabled={busy}
              onClick={() => setConfirming(false)}
              className={plainButton}
            >
              취소
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={`${secondaryButton} mt-5`}
        >
          조치 풀기
        </button>
      )}
    </article>
  );
}
