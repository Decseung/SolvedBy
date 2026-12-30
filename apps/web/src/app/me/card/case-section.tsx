"use client";

import { useId, useState } from "react";
import type { ProblemCase } from "@/lib/api";
import { api } from "@/lib/client-api";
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

const FIELDS = [
  { name: "title", label: "어떤 경험인가요?", max: 80 },
  { name: "problem", label: "어떤 상황이었나요?", max: 1000, rows: 2 },
  { name: "decision", label: "무엇을, 왜 그렇게 했나요?", max: 1000, rows: 2 },
  {
    name: "result",
    label: "무엇이 달라졌거나, 무엇을 배웠나요?",
    max: 1000,
    rows: 2,
  },
  { name: "myRole", label: "맡은 부분", max: 500, rows: 1 },
] as const;

/** 해본 일과 해결한 일을 번갈아 보여줘서 어떤 경험이든 적어도 된다는 것을 알린다. */
const EXAMPLES = [
  {
    title: "예: 동아리 첫 전시를 열었어요",
    problem: "예: 작품은 많은데 보여줄 자리가 없었어요.",
    decision: "예: 빌리기 쉬운 학교 복도를 전시장으로 썼어요.",
    result: "예: 이틀 동안 80명이 왔고, 알리는 법을 배웠어요.",
    myRole: "예: 장소를 빌리고 포스터를 만들었어요.",
  },
  {
    title: "예: 되풀이되던 문의를 줄였어요",
    problem: "예: 같은 질문이 매일 수십 번 들어왔어요.",
    decision: "예: 자주 묻는 다섯 가지를 먼저 보여줬어요.",
    result: "예: 기다리는 사람이 눈에 띄게 줄었어요.",
    myRole: "예: 질문을 모으고 안내문을 썼어요.",
  },
];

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
                  onEdit={() => setEdit(item.id, valuesOf(item))}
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
  example?: (typeof EXAMPLES)[number];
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
      return setError("참고 링크 말고는 모두 적어 주세요.");
    }
    const url = evidenceUrl.trim();
    if (url && !/^https?:\/\//i.test(url)) {
      return setError(
        "참고 링크는 http:// 또는 https://로 시작하게 적어 주세요.",
      );
    }
    // 빈 링크는 서버 검사에 걸리므로 아예 보내지 않는다.
    run(() => onSubmit(url ? { ...rest, evidenceUrl: url } : rest));
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid min-w-0 gap-7">
        {FIELDS.map((field) => (
          <TextField
            key={field.name}
            label={field.label}
            max={field.max}
            placeholder={example[field.name]}
            rows={"rows" in field ? field.rows : undefined}
            value={values[field.name]}
            onChange={(text) => onChange({ ...values, [field.name]: text })}
          />
        ))}
        <TextField
          label="참고 링크 (선택)"
          hint="사진, 문서, 글 모두 좋아요"
          placeholder="https://"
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
      <h3 className="text-xl leading-snug font-bold tracking-[-0.03em]">
        {item.title}
      </h3>
      <p className="mt-1.5 whitespace-pre-line text-muted">{item.result}</p>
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
