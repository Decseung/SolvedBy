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

const button =
  "flex h-11 items-center border border-[#8a8fa8] px-4 font-medium hover:border-ink hover:bg-mist";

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
      <h1 className="text-[28px] leading-tight font-bold tracking-tight">
        {received ? "받은 오퍼" : "보낸 오퍼"}
      </h1>
      <p className="mt-1 text-base text-muted">
        {received
          ? "수락한 기업에만 연락 이메일이 공개돼요."
          : "지원자가 수락하면 연락처가 보여요. 비공개로 바뀐 카드는 열리지 않을 수 있어요."}
      </p>
      {notice && (
        <p role="alert" className="mt-5 text-base text-[#b3261e]">
          {notice}
        </p>
      )}
      {error ? (
        <div role="alert" className="mt-8 bg-mist p-6">
          <p className="font-semibold">오퍼를 불러오지 못했어요.</p>
          <p className="mt-1 text-base">{error}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-5 h-11 bg-ink px-5 text-[15px] font-semibold text-white hover:bg-blue"
          >
            다시 불러오기
          </button>
        </div>
      ) : !data ? (
        <div role="status" aria-label="오퍼를 불러오는 중" className="mt-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="border-t border-line py-5">
              <div className="h-7 w-3/5 bg-mist" />
              <div className="mt-2.5 h-16 bg-mist" />
            </div>
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <Empty received={received} total={data.total} />
      ) : (
        <>
          <ul className="mt-6 border-t border-line">
            {data.items.map((offer) => (
              <li key={offer.id} className="border-b border-line py-6">
                {"company" in offer ? (
                  <ReceivedOfferItem
                    offer={offer}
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
                  <SentOfferItem offer={offer} />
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
  const [href, label, text] =
    total > 0
      ? ["/offers", "첫 페이지 보기", "이 페이지에는 오퍼가 없어요."]
      : received
        ? ["/me/card", "내 카드 보기", "아직 받은 오퍼가 없어요."]
        : ["/candidates", "지원자 보기", "아직 보낸 오퍼가 없어요."];
  return (
    <div className="mt-8 bg-mist p-6">
      <p className="font-semibold">{text}</p>
      <Link
        href={href}
        className="mt-1 inline-flex min-h-11 items-center text-base font-semibold text-blue underline underline-offset-4"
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
      className="mt-6 flex items-center justify-between text-[15px] tabular-nums"
    >
      <p className="text-muted">
        {total}건 중 {first}–{last}
      </p>
      <div className="flex gap-2">
        {page > 1 && (
          <Link href={href(page - 1)} className={button}>
            이전
          </Link>
        )}
        {last < total && (
          <Link href={href(page + 1)} className={button}>
            다음
          </Link>
        )}
      </div>
    </nav>
  );
}
