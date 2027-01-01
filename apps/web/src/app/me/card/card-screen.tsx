"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Byline } from "@/components/byline";
import { clearCardDraft, readCardDraft } from "@/lib/card-draft";
import { guideBody } from "@/lib/case-body";
import { api, ApiError } from "@/lib/client-api";
import { jobLabel } from "@/lib/job-role";
import { isVerifiedEmail, RequireRole, useSession } from "@/lib/session";
import { BasicForm } from "./basic-form";
import { CaseSection } from "./case-section";
import {
  errorMessage,
  ErrorText,
  primaryButton,
  secondaryButton,
  useAction,
} from "./form";
import { PreferenceSection } from "./preference-section";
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
  const [startedPublished, setStartedPublished] = useState(false);
  const appliedDraft = useRef("");
  // 로그인 이메일을 미리 채운다. 구글처럼 이미 확인된 주소면 인증할 것도 없다.
  const loginEmail = useSession().user?.email ?? null;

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
          ...(current ?? basicValues(null, loginEmail)),
          ...(displayName && { displayName }),
          ...(headline && { headline }),
        }));
      }
      if (headline || problem || decision || result) {
        setNewCase((current) => ({
          ...(current ?? EMPTY_CASE),
          ...(headline && { title: headline }),
          ...((problem || decision || result) && {
            body: guideBody({
              상황: problem,
              "한 일": decision,
              결과: result,
            }),
          }),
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
        setStartedPublished(saved?.isPublished ?? false);
        setLoadError("");
        applyDraft(saved);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(errorMessage(error));
      });
    return () => controller.abort();
  }, [attempt, loginEmail]);

  if (card === undefined) {
    return loadError ? (
      <div role="alert" className="max-w-[640px] rounded-3xl bg-face p-6">
        <p className="font-semibold">카드를 불러오지 못했어요.</p>
        <p className="mt-1 text-muted">{loadError}</p>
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
        className="grid max-w-[640px] gap-7"
      >
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-[86px] rounded-2xl bg-face" />
        ))}
      </div>
    );
  }

  // 주 버튼은 화면에 하나만 둔다: 기본 정보, 경험, 공개 순서로 다음 할 일에 준다.
  const basicFirst = !card || basic !== null;
  const caseFirst =
    !basicFirst && (card.isPublished || !card.cases.length || newCase !== null);
  const publication = (
    <Publication
      card={card}
      draft={basic}
      main={!basicFirst && !caseFirst}
      onSaved={setCard}
    />
  );

  return (
    <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-x-16">
      {/* 좁은 화면에서 공개 중인 카드는 맨 위에, 아직이면 다 쓴 다음에 보인다. 누르자마자 자리가 바뀌지 않게 처음 불러온 상태로 정한다. */}
      {startedPublished && publication}
      <section aria-labelledby="basic-title" className="lg:col-start-1">
        <h2 id="basic-title" className="text-2xl font-bold tracking-[-0.035em]">
          기본 정보
        </h2>
        <BasicForm
          values={basic ?? basicValues(card, loginEmail)}
          main={basicFirst}
          onChange={setBasic}
          onSaved={(saved) => {
            setCard(saved);
            setBasic(null);
          }}
        />
      </section>

      <section aria-labelledby="cases-title" className="lg:col-start-1">
        <h2 id="cases-title" className="text-2xl font-bold tracking-[-0.035em]">
          내 경험
        </h2>
        {draftSkipped && (
          <p className="mt-1">
            저장한 경험이 있어서 써보기에서 쓴 내용은 옮기지 않았어요.
          </p>
        )}
        {!card?.cases.length && (
          <p className="mt-1 text-muted">
            {card || newCase
              ? "꼭 대단한 일이 아니어도 돼요. 하나면 충분해요."
              : "기본 정보를 저장하면 이어서 쓸 수 있어요."}
          </p>
        )}
        <CaseSection
          card={card}
          newCase={newCase}
          main={caseFirst}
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
      {!startedPublished && publication}
      {card && <PreferenceSection />}
    </div>
  );
}

function Publication({
  card,
  draft,
  main,
  onSaved,
}: {
  card: MyCard | null;
  /** 저장하지 않은 기본 정보 */
  draft: BasicValues | null;
  main: boolean;
  onSaved: (card: MyCard) => void;
}) {
  const id = useId();
  const { busy, error, run } = useAction();
  const { user } = useSession();
  const published = card?.isPublished ?? false;
  // 공개 중에는 기업에 실제로 보이는 내용을, 그 전에는 쓰고 있는 내용을 보여준다.
  const shown = (!published && draft) || basicValues(card);
  const reason = !card
    ? "기본 정보와 경험을 저장하면 공개할 수 있어요."
    : card.removedReason
      ? `이유: ${card.removedReason}`
      : !published && card.cases.length === 0
        ? "경험을 하나 이상 저장해야 공개할 수 있어요."
        : !published && !isVerifiedEmail(user, card.contactEmail)
          ? "기본 정보에서 이메일을 인증하면 공개할 수 있어요."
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
    <section
      aria-label="공개 상태"
      className={`self-start rounded-[28px] p-4 transition-colors duration-500 motion-reduce:transition-none sm:p-5 lg:sticky lg:top-[88px] lg:col-start-2 lg:row-span-2 lg:row-start-1 ${published ? "bg-peach" : "bg-face"}`}
    >
      {/* 옆 입력 칸의 내용을 카드 모양으로 한 번 더 보여주는 것이라 읽어 주지 않는다. */}
      <div
        aria-hidden="true"
        className="flex min-h-[216px] flex-col rounded-3xl bg-white p-6 shadow-lift"
      >
        <p className="text-base font-semibold text-brand">
          {shown.jobRole ? jobLabel(shown.jobRole, shown.jobDetail) : "직무"}
        </p>
        <p
          className={`display mt-2 mb-6 text-[26px] ${shown.headline.trim() ? "" : "text-hint"}`}
        >
          {shown.headline.trim() || "내가 해본 일"}
        </p>
        <Byline
          name={shown.displayName.trim() || "이름"}
          className="mt-auto font-semibold"
        />
      </div>
      <p role="status" className="mt-5 px-1 text-lg font-bold">
        {card?.removedReason
          ? "운영자가 내린 카드예요."
          : published
            ? "카드를 공개하고 있어요."
            : "카드가 비공개예요."}
      </p>
      {reason && (
        <p
          id={`${id}-reason`}
          className="mt-0.5 px-1 text-base break-words whitespace-pre-line text-ink/80"
        >
          {reason}
        </p>
      )}
      {card?.removedReason && (
        <p className="mt-2 px-1 text-base text-ink/80">
          고친 뒤{" "}
          <Link href="/terms" className="underline underline-offset-4">
            이용약관
          </Link>
          의 문의 이메일로 알려 주시면 다시 살펴볼게요.
        </p>
      )}
      {published && draft && (
        <p className="mt-0.5 px-1 text-base text-ink/80">
          저장하지 않은 내용은 공개 카드에 보이지 않아요.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={toggle}
          disabled={busy || Boolean(reason)}
          aria-describedby={reason ? `${id}-reason` : undefined}
          className={
            published
              ? "button bg-white hover:bg-peach-soft disabled:text-muted"
              : main || reason
                ? primaryButton
                : secondaryButton
          }
        >
          {busy ? "바꾸는 중…" : published ? "비공개로 바꾸기" : "공개하기"}
        </button>
        {card && published && (
          <Link
            href={`/candidates/${card.id}`}
            className="button px-3 text-brand-deep underline underline-offset-4 hover:text-ink"
          >
            공개 카드 보기
          </Link>
        )}
      </div>
      {error && (
        <div className="mt-3 px-1">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </section>
  );
}
