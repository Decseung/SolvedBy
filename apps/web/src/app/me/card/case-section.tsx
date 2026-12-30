"use client";

import { useId, useState } from "react";
import type { ProblemCase } from "@/lib/api";
import { api } from "@/lib/client-api";
import {
  ErrorText,
  primaryButton,
  secondaryButton,
  TextField,
  useAction,
} from "./form";
import { EMPTY_CASE, type CaseValues, type MyCard } from "./types";

const MAX_CASES = 10;

const FIELDS = [
  { name: "title", label: "제목", max: 80 },
  { name: "problem", label: "어떤 문제였나요?", max: 1000, rows: 4 },
  { name: "decision", label: "왜 그렇게 풀었나요?", max: 1000, rows: 4 },
  { name: "result", label: "무엇이 달라졌나요?", max: 1000, rows: 4 },
  { name: "myRole", label: "맡은 일", max: 500, rows: 3 },
] as const;

const valuesOf = (item: ProblemCase): CaseValues => ({
  title: item.title,
  problem: item.problem,
  decision: item.decision,
  result: item.result,
  myRole: item.myRole,
  evidenceUrl: item.evidenceUrl ?? "",
});

export function CaseSection({
  card,
  newCase,
  onNewCaseChange,
  onSaved,
  onAdded,
}: {
  card: MyCard | null;
  newCase: CaseValues | null;
  onNewCaseChange: (values: CaseValues | null) => void;
  onSaved: (card: MyCard) => void;
  onAdded: (card: MyCard) => void;
}) {
  // 다른 부분을 저장해도 고치던 내용이 남도록 사례별로 따로 들고 있는다.
  const [edits, setEdits] = useState<Record<string, CaseValues>>({});
  const cases = card?.cases ?? [];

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
        <ul className="mt-5 border-t border-line">
          {cases.map((item) => (
            <li key={item.id} className="border-b border-line py-5">
              {edits[item.id] ? (
                <CaseForm
                  values={edits[item.id]}
                  onChange={(values) => setEdit(item.id, values)}
                  submitLabel="수정한 내용 저장"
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
                  onEdit={() => setEdit(item.id, valuesOf(item))}
                  onDeleted={onSaved}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {cases.length >= MAX_CASES ? (
        <p className="mt-4 text-[15px] text-muted">
          해결 사례는 {MAX_CASES}개까지 쓸 수 있어요.
        </p>
      ) : cases.length === 0 || newCase ? (
        <div className="mt-5">
          <CaseForm
            values={newCase ?? EMPTY_CASE}
            onChange={onNewCaseChange}
            submitLabel="사례 저장"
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
          사례 추가
        </button>
      )}
    </>
  );
}

function CaseForm({
  values,
  onChange,
  submitLabel,
  blocked = "",
  onSubmit,
  onCancel,
}: {
  values: CaseValues;
  onChange: (values: CaseValues) => void;
  submitLabel: string;
  /** 지금 저장할 수 없는 이유 */
  blocked?: string;
  onSubmit: (body: Partial<CaseValues>) => Promise<void>;
  onCancel?: () => void;
}) {
  const id = useId();
  const { busy, error, setError, run } = useAction();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const { evidenceUrl, ...rest } = values;
    if (FIELDS.some(({ name }) => !rest[name].trim())) {
      return setError("근거 주소 말고는 모두 적어 주세요.");
    }
    const url = evidenceUrl.trim();
    if (url && !/^https?:\/\//i.test(url)) {
      return setError(
        "근거 주소는 http:// 또는 https://로 시작하게 적어 주세요.",
      );
    }
    // 빈 근거 주소는 서버 검사에 걸리므로 아예 보내지 않는다.
    run(() => onSubmit(url ? { ...rest, evidenceUrl: url } : rest));
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid min-w-0 gap-5">
        {FIELDS.map((field) => (
          <TextField
            key={field.name}
            label={field.label}
            max={field.max}
            rows={"rows" in field ? field.rows : undefined}
            value={values[field.name]}
            onChange={(text) => onChange({ ...values, [field.name]: text })}
          />
        ))}
        <TextField
          label="근거 주소 (선택)"
          type="url"
          value={values.evidenceUrl}
          onChange={(evidenceUrl) => onChange({ ...values, evidenceUrl })}
          max={500}
          required={false}
        />
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={Boolean(blocked)}
            aria-describedby={blocked ? `${id}-blocked` : undefined}
            className={primaryButton}
          >
            {busy ? "저장하는 중…" : submitLabel}
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className={secondaryButton}
            >
              취소
            </button>
          )}
        </div>
        {blocked && (
          <p id={`${id}-blocked`} className="text-[15px] text-muted">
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
      <h3 className="font-serif text-[21px] leading-snug font-semibold tracking-[-0.03em]">
        {item.title}
      </h3>
      <p className="mt-1.5 text-base whitespace-pre-line">{item.result}</p>
      {confirming ? (
        <div className="mt-3 bg-mist p-4">
          <p className="text-base font-medium">
            이 사례를 삭제할까요? 되돌릴 수 없어요.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={remove}
              className={primaryButton}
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
              className={`${secondaryButton} bg-white`}
            >
              취소
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onEdit}
            aria-label={`${item.title} 수정`}
            className={secondaryButton}
          >
            수정
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`${item.title} 삭제`}
            className={secondaryButton}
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
