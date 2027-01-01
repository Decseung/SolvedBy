"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useState } from "react";
import type { ProblemCase } from "@/lib/api";
import { cleanBody, isUnwritten } from "@/lib/case-body";
import { api } from "@/lib/client-api";
import { photoUrl } from "@/lib/photo";
import {
  dangerButton,
  ErrorText,
  plainButton,
  primaryButton,
  secondaryButton,
  TextField,
  useAction,
} from "./form";
import { EMPTY_CASE, type CaseValues, type MyCard } from "./types";

const MAX_CASES = 10;

/** 해본 일과 해결한 일을 번갈아 보여줘서 어떤 경험이든 적어도 된다는 것을 알린다. */
const EXAMPLES = [
  "예: 동아리 첫 전시를 열었어요",
  "예: 되풀이되던 문의를 줄였어요",
];

// 에디터는 커서 이 화면에서만, 카드를 불러온 뒤에 받는다.
const BodyEditor = dynamic(
  () => import("./body-editor").then((module) => module.BodyEditor),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="에디터를 불러오는 중"
        className="h-[420px] rounded-3xl bg-face"
      />
    ),
  },
);

export function CaseSection({
  card,
  newCase,
  main,
  onNewCaseChange,
  onSaved,
  onAdded,
}: {
  card: MyCard | null;
  newCase: CaseValues | null;
  /** 지금 화면에서 가장 먼저 할 일인지 */
  main: boolean;
  onNewCaseChange: (values: CaseValues | null) => void;
  onSaved: (card: MyCard) => void;
  onAdded: (card: MyCard) => void;
}) {
  // 다른 부분을 저장해도 고치던 내용이 남도록 경험별로 따로 들고 있는다.
  const [edits, setEdits] = useState<Record<string, CaseValues>>({});
  const cases = card?.cases ?? [];

  // 길게 쓴 글을 저장하지 않고 창을 닫으면 물어본다.
  const isWriting =
    Object.keys(edits).length > 0 ||
    Boolean(newCase && (newCase.title || !isUnwritten(newCase.body)));
  useEffect(() => {
    if (!isWriting) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isWriting]);

  const setEdit = (id: string, values: CaseValues | null) =>
    setEdits((current) => {
      const next = { ...current };
      if (values) next[id] = values;
      else delete next[id];
      return next;
    });

  return (
    <>
      {cases.length > 0 && (
        <ul className="mt-6 grid gap-3">
          {cases.map((item) => (
            <li
              key={item.id}
              className={`rounded-3xl p-5 sm:p-6 ${edits[item.id] ? "border border-line" : "bg-face"}`}
            >
              {edits[item.id] ? (
                <CaseForm
                  values={edits[item.id]}
                  onChange={(values) => setEdit(item.id, values)}
                  submitLabel="수정한 내용 저장"
                  main={main && !newCase}
                  onSubmit={async (body) => {
                    onSaved(
                      await api<MyCard>(`/me/card/cases/${item.id}`, {
                        method: "PUT",
                        body,
                      }),
                    );
                    setEdit(item.id, null);
                  }}
                  onCancel={() => setEdit(item.id, null)}
                />
              ) : (
                <CaseItem
                  item={item}
                  onEdit={() =>
                    setEdit(item.id, { title: item.title, body: item.body })
                  }
                  onDeleted={onSaved}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {cases.length >= MAX_CASES ? (
        <p className="mt-4 text-base text-muted">
          경험은 {MAX_CASES}개까지 쓸 수 있어요.
        </p>
      ) : (card && cases.length === 0) || newCase ? (
        <div className="mt-6">
          <CaseForm
            values={newCase ?? EMPTY_CASE}
            onChange={onNewCaseChange}
            submitLabel="경험 저장"
            example={EXAMPLES[cases.length % EXAMPLES.length]}
            main={main}
            blocked={card ? "" : "기본 정보를 먼저 저장해 주세요."}
            onSubmit={async (body) => {
              onAdded(
                await api<MyCard>("/me/card/cases", { method: "POST", body }),
              );
            }}
            onCancel={
              cases.length > 0 ? () => onNewCaseChange(null) : undefined
            }
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onNewCaseChange(EMPTY_CASE)}
          className={`${secondaryButton} mt-5`}
        >
          {card ? "경험 추가" : "미리 쓰기"}
        </button>
      )}
    </>
  );
}

function CaseForm({
  values,
  onChange,
  submitLabel,
  main,
  example = EXAMPLES[0],
  blocked = "",
  onSubmit,
  onCancel,
}: {
  values: CaseValues;
  onChange: (values: CaseValues) => void;
  submitLabel: string;
  main: boolean;
  example?: string;
  /** 지금 저장할 수 없는 이유 */
  blocked?: string;
  onSubmit: (body: CaseValues) => Promise<void>;
  onCancel?: () => void;
}) {
  const id = useId();
  const { busy, error, setError, run } = useAction();

  const [uploading, setUploading] = useState(false);

  function change(next: CaseValues) {
    setError("");
    onChange(next);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const body = cleanBody(values.body);
    if (!values.title.trim()) return setError("어떤 경험인지 적어 주세요.");
    if (body.content.length === 0) {
      return setError("내용을 적거나 사진을 넣어 주세요.");
    }
    run(() => onSubmit({ title: values.title, body }));
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid min-w-0 gap-7">
        <TextField
          label="어떤 경험인가요?"
          max={80}
          placeholder={example}
          value={values.title}
          onChange={(title) => change({ ...values, title })}
        />
        <BodyEditor
          label="글과 사진"
          value={values.body}
          onChange={(body) => change({ ...values, body })}
          disabled={busy}
          canAddPhoto={!blocked}
          onUploading={setUploading}
        />
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={Boolean(blocked) || uploading}
            aria-describedby={blocked ? `${id}-blocked` : undefined}
            className={main ? primaryButton : secondaryButton}
          >
            {busy ? "저장하는 중…" : submitLabel}
          </button>
          {onCancel && (
            <button type="button" onClick={onCancel} className={plainButton}>
              취소
            </button>
          )}
        </div>
        {blocked && (
          <p id={`${id}-blocked`} className="text-base text-muted">
            {blocked}
          </p>
        )}
      </fieldset>
    </form>
  );
}

function CaseItem({
  item,
  onEdit,
  onDeleted,
}: {
  item: ProblemCase;
  onEdit: () => void;
  onDeleted: (card: MyCard) => void;
}) {
  const photo = item.body.content.find((node) => node.type === "photo");
  const [confirming, setConfirming] = useState(false);
  const { busy, error, setError, run } = useAction();

  const remove = () =>
    run(async () => {
      onDeleted(
        await api<MyCard>(`/me/card/cases/${item.id}`, { method: "DELETE" }),
      );
    });

  return (
    <>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-xl leading-snug font-bold tracking-[-0.03em]">
            {item.title}
          </h3>
          <p className="mt-1.5 line-clamp-3 text-muted">{item.excerpt}</p>
        </div>
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl(String(photo.attrs?.id), "small", "owner")}
            alt=""
            className="size-20 shrink-0 rounded-2xl bg-face-deep object-cover sm:size-24"
          />
        )}
      </div>
      {confirming ? (
        <div className="mt-4 rounded-2xl bg-white p-4 sm:p-5">
          <p className="font-semibold">
            이 경험을 삭제할까요? 되돌릴 수 없어요.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={remove}
              className={dangerButton}
            >
              {busy ? "삭제하는 중…" : "삭제하기"}
            </button>
            <button
              type="button"
              autoFocus
              disabled={busy}
              onClick={() => {
                setConfirming(false);
                setError("");
              }}
              className={secondaryButton}
            >
              취소
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 -mb-2 -ml-4 flex flex-wrap">
          <button
            type="button"
            onClick={onEdit}
            aria-label={`${item.title} 수정`}
            className={plainButton}
          >
            수정
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`${item.title} 삭제`}
            className={plainButton}
          >
            삭제
          </button>
        </div>
      )}
      {error && (
        <div className="mt-3">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </>
  );
}
