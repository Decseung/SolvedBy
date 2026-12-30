"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { clearCardDraft, readCardDraft } from "@/lib/card-draft";
import { api, ApiError } from "@/lib/client-api";
import { RequireRole } from "@/lib/session";
import { BasicForm } from "./basic-form";
import { CaseSection } from "./case-section";
import {
  errorMessage,
  ErrorText,
  primaryButton,
  secondaryButton,
  useAction,
} from "./form";
import {
  basicValues,
  EMPTY_CASE,
  type BasicValues,
  type CaseValues,
  type MyCard,
} from "./types";

export function CardScreen() {
  return (
    <RequireRole role="CANDIDATE">
      <CardEditor />
    </RequireRole>
  );
}

function CardEditor() {
  /** undefined는 아직 불러오기 전, null은 카드 없음 */
  const [card, setCard] = useState<MyCard | null>();
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  // null이면 고친 것이 없어서 저장된 값을 그대로 보여준다.
  const [basic, setBasic] = useState<BasicValues | null>(null);
  const [newCase, setNewCase] = useState<CaseValues | null>(null);
  const [draftSkipped, setDraftSkipped] = useState(false);
  const appliedDraft = useRef("");

  // 다른 화면에 다녀오면 다시 실행되므로, 그사이 랜딩에서 새로 쓴 초안도 여기서 받는다.
  useEffect(() => {
    const controller = new AbortController();

    /** 저장된 내용은 건드리지 않고 빈 곳만 초안으로 채운다. */
    function applyDraft(saved: MyCard | null) {
      const draft = readCardDraft();
      setDraftSkipped(Boolean(draft && saved?.cases.length));
      if (!draft || saved?.cases.length) return;
      const text = JSON.stringify(draft);
      if (appliedDraft.current === text) return;
      appliedDraft.current = text;

      const { displayName, headline, problem, decision, result } = draft;
      if (!saved && (displayName || headline)) {
        setBasic((current) => ({
          ...(current ?? basicValues(null)),
          ...(displayName && { displayName }),
          ...(headline && { headline }),
        }));
      }
      if (headline || problem || decision || result) {
        setNewCase((current) => ({
          ...(current ?? EMPTY_CASE),
          ...(headline && { title: headline }),
          ...(problem && { problem }),
          ...(decision && { decision }),
          ...(result && { result }),
        }));
      }
    }

    api<MyCard>("/me/card", { signal: controller.signal })
      .catch((error) => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      })
      .then((saved) => {
        if (controller.signal.aborted) return;
        setCard(saved);
        setLoadError("");
        applyDraft(saved);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(errorMessage(error));
      });
    return () => controller.abort();
  }, [attempt]);

  if (card === undefined) {
    return loadError ? (
      <div role="alert" className="mt-8 max-w-[640px] bg-mist p-6">
        <p className="font-semibold">카드를 불러오지 못했어요.</p>
        <p className="mt-1 text-base">{loadError}</p>
        <button
          type="button"
          onClick={() => {
            setLoadError("");
            setAttempt(attempt + 1);
          }}
          className={`${primaryButton} mt-4`}
        >
          다시 시도
        </button>
      </div>
    ) : (
      <div
        role="status"
        aria-label="카드를 불러오는 중"
        className="mt-8 grid max-w-[640px] gap-5"
      >
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-[72px] bg-mist" />
        ))}
      </div>
    );
  }

  return (
    <div className="mt-8 grid max-w-[640px] gap-10">
      <Publication card={card} dirty={basic !== null} onSaved={setCard} />

      <section aria-labelledby="basic-title">
        <h2 id="basic-title" className="text-[22px] font-bold tracking-tight">
          기본 정보
        </h2>
        {!card && (
          <p className="mt-1 text-base text-muted">
            아직 카드가 없어요. 기본 정보부터 저장해 주세요.
          </p>
        )}
        <BasicForm
          values={basic ?? basicValues(card)}
          onChange={setBasic}
          onSaved={(saved) => {
            setCard(saved);
            setBasic(null);
          }}
        />
      </section>

      <section
        aria-labelledby="cases-title"
        className="border-t border-line pt-8"
      >
        <h2 id="cases-title" className="text-[22px] font-bold tracking-tight">
          해결 사례
        </h2>
        {draftSkipped && (
          <p className="mt-1 text-base">
            저장한 해결 사례가 있어서 써보기에서 쓴 내용은 옮기지 않았어요.
          </p>
        )}
        {!card?.cases.length && (
          <p className="mt-1 text-base text-muted">
            아직 저장한 사례가 없어요.
          </p>
        )}
        <CaseSection
          card={card}
          newCase={newCase}
          onNewCaseChange={setNewCase}
          onSaved={setCard}
          onAdded={(saved) => {
            setCard(saved);
            setNewCase(null);
            setDraftSkipped(false);
            clearCardDraft();
            appliedDraft.current = "";
          }}
        />
      </section>
    </div>
  );
}

function Publication({
  card,
  dirty,
  onSaved,
}: {
  card: MyCard | null;
  dirty: boolean;
  onSaved: (card: MyCard) => void;
}) {
  const id = useId();
  const { busy, error, run } = useAction();
  const published = card?.isPublished ?? false;
  const reason = !card
    ? "기본 정보와 해결 사례를 저장하면 공개할 수 있어요."
    : !published && card.cases.length === 0
      ? "해결 사례를 하나 이상 저장해야 공개할 수 있어요."
      : "";

  const toggle = () =>
    run(async () => {
      onSaved(
        await api<MyCard>("/me/card/publication", {
          method: "PUT",
          body: { isPublished: !published },
        }),
      );
    });

  return (
    <section aria-label="공개 상태" className="bg-mist p-5">
      <p role="status" className="font-semibold">
        {published ? "카드를 공개하고 있어요." : "카드가 비공개예요."}
      </p>
      {reason && (
        <p id={`${id}-reason`} className="mt-1 text-[15px] text-muted">
          {reason}
        </p>
      )}
      {published && dirty && (
        <p className="mt-1 text-[15px] text-muted">
          저장하지 않은 내용은 공개 카드에 보이지 않아요.
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          type="button"
          onClick={toggle}
          disabled={busy || Boolean(reason)}
          aria-describedby={reason ? `${id}-reason` : undefined}
          className={published ? `${secondaryButton} bg-white` : primaryButton}
        >
          {busy ? "바꾸는 중…" : published ? "비공개로 바꾸기" : "공개하기"}
        </button>
        {card && published && (
          <Link
            href={`/candidates/${card.id}`}
            className="inline-flex min-h-11 items-center font-semibold text-blue underline underline-offset-4 hover:text-ink"
          >
            공개 카드 보기
          </Link>
        )}
      </div>
      {error && (
        <div className="mt-3">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </section>
  );
}
