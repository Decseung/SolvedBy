"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  errorMessage,
  ErrorText,
  primaryButton,
  secondaryButton,
} from "@/app/me/card/form";
import type { CandidateListItem, Page } from "@/lib/api";
import { api } from "@/lib/client-api";
import { CardGrid } from "../card-grid";

const PAGE_SIZE = 12;

export function SavedCards() {
  const [cards, setCards] = useState<CandidateListItem[]>([]);
  const [total, setTotal] = useState<number>();
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api<Page<CandidateListItem>>(
      `/me/company/saved-cards?page=${page}&pageSize=${PAGE_SIZE}`,
      { signal: controller.signal },
    )
      .then((found) => {
        if (controller.signal.aborted) return;
        setCards(found.items);
        setTotal(found.total);
        setError("");
        // 저장을 취소해 이 쪽이 비었으면 앞쪽을 본다.
        if (found.items.length === 0 && page > 1) setPage(page - 1);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      });
    return () => controller.abort();
  }, [page, version]);

  if (error) {
    return (
      <>
        <ErrorText>{error}</ErrorText>
        <button
          type="button"
          onClick={() => setVersion((current) => current + 1)}
          className={`${secondaryButton} mt-3`}
        >
          다시 시도
        </button>
      </>
    );
  }
  if (total === undefined) {
    return (
      <p role="status" className="text-muted">
        불러오는 중…
      </p>
    );
  }
  if (total === 0) {
    return (
      <div className="rounded-3xl bg-face px-6 py-12 md:px-12 md:py-20">
        <h2 className="display text-2xl md:text-[32px]">
          아직 저장한 카드가 없어요
        </h2>
        <p className="mt-3 text-muted">
          마음에 드는 카드에서 책갈피를 누르면 여기에 모여요.
        </p>
        <Link href="/candidates" className={`${primaryButton} mt-7`}>
          카드 둘러보기
        </Link>
      </div>
    );
  }
  const pages = Math.ceil(total / PAGE_SIZE);
  return (
    <>
      <CardGrid items={cards} />
      {pages > 1 && (
        <nav
          aria-label="페이지"
          className="mt-10 flex items-center justify-center gap-5 text-base tabular-nums"
        >
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            className={secondaryButton}
          >
            이전
          </button>
          <p className="text-muted">
            <span className="font-[650] text-ink">{page}</span> / {pages}쪽
          </p>
          <button
            type="button"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
            className={secondaryButton}
          >
            다음
          </button>
        </nav>
      )}
    </>
  );
}
