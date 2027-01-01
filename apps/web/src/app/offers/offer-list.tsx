"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { useSession } from "@/lib/session";
import {
  ReceivedOfferItem,
  SentOfferItem,
  type ReceivedOffer,
  type SentOffer,
} from "./offer-item";

interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export function OfferList() {
  const { user } = useSession();
  const value = Number(useSearchParams().get("page"));
  const page =
    Number.isInteger(value) && value >= 1 && value <= 10_000 ? value : 1;
  if (!user) return null;
  // 계정이나 페이지가 바뀌면 이전 목록이 잠깐이라도 보이지 않게 새로 만든다.
  return (
    <Offers
      key={`${user.id}:${page}`}
      received={user.role === "CANDIDATE"}
      page={page}
    />
  );
}

function Offers({ received, page }: { received: boolean; page: number }) {
  const [data, setData] = useState<Page<ReceivedOffer | SentOffer>>();
  /** 남은 기간을 세는 기준. 목록을 받은 시각이다. */
  const [now, setNow] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);
  // 확인 상자는 목록 전체에서 하나만 연다.
  const [confirming, setConfirming] = useState<{
    id: string;
    accept: boolean;
  }>();
  const path = `/offers/${received ? "received" : "sent"}?page=${page}`;

  useEffect(() => {
    const controller = new AbortController();
    api<Page<ReceivedOffer | SentOffer>>(path, { signal: controller.signal })
      .then((next) => {
        if (controller.signal.aborted) return;
        setData(next);
        setNow(Date.now());
        setError("");
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message);
      });
    return () => controller.abort();
  }, [path, version]);

  function retry() {
    setError("");
    setVersion((current) => current + 1);
  }

  function replace(next: ReceivedOffer) {
    setNotice("");
    setData(
      (current) =>
        current && {
          ...current,
          items: current.items.map((item) =>
            item.id === next.id ? next : item,
          ),
        },
    );
  }

  return (
    <>
      <h1 className="display text-[34px] sm:text-[44px]">
        {received ? "받은 오퍼" : "보낸 오퍼"}
      </h1>
      <p className="mt-2 text-muted">
        {received
          ? "수락한 기업에만 연락처가 열려요."
          : "지원자가 수락하면 연락처가 열려요. 비공개로 바뀐 카드는 볼 수 없어요."}
      </p>
      {notice && (
        <p role="alert" className="mt-6 font-medium text-danger">
          {notice}
        </p>
      )}
      {error ? (
        <div role="alert" className="mt-8 rounded-3xl bg-face p-6">
          <p className="font-semibold">오퍼를 불러오지 못했어요.</p>
          <p className="mt-1 text-muted">{error}</p>
          <button
            type="button"
            onClick={retry}
            className="button mt-5 bg-brand text-white hover:bg-brand-deep"
          >
            다시 불러오기
          </button>
        </div>
      ) : !data ? (
        <div
          role="status"
          aria-label="오퍼를 불러오는 중"
          className="mt-8 grid gap-4"
        >
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[220px] rounded-[28px] bg-face" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <Empty received={received} total={data.total} />
      ) : (
        <>
          <ul className="mt-8 grid gap-4">
            {data.items.map((offer) => (
              <li key={offer.id}>
                {"company" in offer ? (
                  <ReceivedOfferItem
                    offer={offer}
                    now={now}
                    confirming={
                      confirming?.id === offer.id
                        ? confirming.accept
                        : undefined
                    }
                    onConfirm={(accept) =>
                      setConfirming(
                        accept === undefined
                          ? undefined
                          : { id: offer.id, accept },
                      )
                    }
                    onAnswered={replace}
                    onConflict={(message) => {
                      setNotice(message);
                      setVersion((current) => current + 1);
                    }}
                  />
                ) : (
                  <SentOfferItem offer={offer} now={now} />
                )}
              </li>
            ))}
          </ul>
          <Pager {...data} />
        </>
      )}
    </>
  );
}

function Empty({ received, total }: { received: boolean; total: number }) {
  const [href, label, text, next] =
    total > 0
      ? ["/offers", "첫 페이지 보기", "이 페이지에는 오퍼가 없어요.", ""]
      : received
        ? [
            "/me/card",
            "내 카드 보기",
            "아직 받은 오퍼가 없어요.",
            "카드를 공개해 두면 기업이 읽고 먼저 제안해요.",
          ]
        : [
            "/candidates",
            "카드 둘러보기",
            "아직 보낸 오퍼가 없어요.",
            "지원자가 해본 일을 읽고 먼저 제안해 보세요.",
          ];
  return (
    <div className="mt-8 rounded-[28px] bg-face px-6 py-14 text-center">
      <p className="text-xl font-bold tracking-[-0.03em]">{text}</p>
      {next && <p className="mt-1 text-muted">{next}</p>}
      <Link
        href={href}
        className="button mt-6 bg-brand text-white hover:bg-brand-deep"
      >
        {label}
      </Link>
    </div>
  );
}

function Pager({ items, total, page, pageSize }: Page<unknown>) {
  if (total <= pageSize) return null;
  const first = (page - 1) * pageSize + 1;
  const last = first + items.length - 1;
  const href = (next: number) =>
    next > 1 ? `/offers?page=${next}` : "/offers";
  return (
    <nav
      aria-label="페이지"
      className="mt-8 flex items-center justify-between text-base tabular-nums"
    >
      <p className="text-muted">
        {total}건 중 {first}–{last}
      </p>
      <div className="flex gap-2">
        {page > 1 && (
          <Link
            href={href(page - 1)}
            className="button bg-face-deep hover:bg-line"
          >
            이전
          </Link>
        )}
        {last < total && (
          <Link
            href={href(page + 1)}
            className="button bg-face-deep hover:bg-line"
          >
            다음
          </Link>
        )}
      </div>
    </nav>
  );
}
