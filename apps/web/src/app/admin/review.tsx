"use client";

import { type ReactNode, useEffect, useId, useState } from "react";
import {
  dangerButton,
  errorMessage,
  ErrorText,
  inputClass,
  plainButton,
  secondaryButton,
} from "@/app/me/card/form";
import type { ProblemCase } from "@/lib/api";
import { api } from "@/lib/client-api";
import { RequireRole, useSession } from "@/lib/session";

const PAGE_SIZE = 20;

const dateTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "long",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));

interface ListProps<T> {
  /** 목록 API의 주소 */
  path: string;
  /** 누른 탭을 API에 넘기는 이름 */
  param?: string;
  empty: string;
  unit: string;
  /** 내용이 바뀌면 달라지는 값. 새로 그려서 적던 이유를 비운다. */
  keyOf: (item: T) => string;
  children: (item: T, reload: () => void) => ReactNode;
}

/** 운영자가 상태별로 나눠 보고 하나씩 처리하는 목록. 첫 번째 상태부터 보여준다. */
export function ReviewScreen<T>({
  tabs,
  top,
  ...list
}: ListProps<T> & {
  tabs: Record<string, string>;
  /** 탭 위에 둘 것 */
  top?: ReactNode;
}) {
  const { user } = useSession();
  const [status, setStatus] = useState(Object.keys(tabs)[0]);
  return (
    <div className="mt-6">
      <RequireRole>
        {user?.isAdmin ? (
          <>
            {top}
            <div
              role="group"
              aria-label="상태"
              className="flex flex-wrap gap-2"
            >
              {Object.entries(tabs).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={status === value}
                  onClick={() => setStatus(value)}
                  className="button bg-face px-4 hover:bg-face-deep aria-pressed:bg-brand-soft aria-pressed:text-brand-deep"
                >
                  {label}
                </button>
              ))}
            </div>
            <List key={status} status={status} {...list} />
          </>
        ) : (
          <p className="rounded-3xl bg-face p-6 font-semibold">
            운영자만 볼 수 있는 화면이에요.
          </p>
        )}
      </RequireRole>
    </div>
  );
}

function List<T>({
  status,
  path,
  param = "status",
  empty,
  unit,
  keyOf,
  children,
}: ListProps<T> & { status: string }) {
  const [data, setData] = useState<{ items: T[]; total: number }>();
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api<{ items: T[]; total: number }>(
      `${path}?${param}=${status}&page=${page}&pageSize=${PAGE_SIZE}`,
      { signal: controller.signal },
    )
      .then((found) => {
        if (controller.signal.aborted) return;
        setData(found);
        setError("");
        // 마지막 것을 처리해 이 쪽이 비었으면 앞쪽을 본다.
        if (found.items.length === 0 && page > 1) setPage(page - 1);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      });
    return () => controller.abort();
  }, [path, param, status, page, version]);

  const reload = () => setVersion((current) => current + 1);

  if (error) {
    return (
      <div className="mt-6">
        <ErrorText>{error}</ErrorText>
        <button
          type="button"
          onClick={reload}
          className={`${secondaryButton} mt-3`}
        >
          다시 시도
        </button>
      </div>
    );
  }
  if (!data) {
    return (
      <p role="status" className="mt-6 text-muted">
        불러오는 중…
      </p>
    );
  }
  const pages = Math.ceil(data.total / PAGE_SIZE);
  return (
    <>
      <p role="status" className="mt-6 text-muted">
        {data.total === 0 ? empty : `${data.total}${unit}`}
      </p>
      <ul className="mt-3 grid gap-4">
        {data.items.map((item) => (
          <li key={keyOf(item)}>{children(item, reload)}</li>
        ))}
      </ul>
      {pages > 1 && (
        <nav aria-label="쪽" className="mt-6 flex items-center gap-3">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            className={secondaryButton}
          >
            이전
          </button>
          <span className="tabular-nums">
            {page} / {pages}
          </span>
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

/** 카드에 적은 경험을 모두 보여준다. */
export function CardCases({ cases }: { cases: ProblemCase[] }) {
  return cases.map((item) => (
    <div key={item.id} className="not-first:mt-5">
      <p className="font-semibold">{item.title}</p>
      <p className="mt-1 whitespace-pre-line">
        {[item.problem, item.decision, item.result, item.myRole].join("\n\n")}
      </p>
      {item.evidenceUrl && <p className="mt-1">{item.evidenceUrl}</p>}
    </div>
  ));
}

/** 처리하지 못했을 때의 문구. 내용이 바뀐 경우가 많아서 새로 불러오게 한다. */
export function ReviewError({
  error,
  onReload,
}: {
  error: string;
  onReload: () => void;
}) {
  if (!error) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <ErrorText>{error}</ErrorText>
      <button type="button" onClick={onReload} className={plainButton}>
        새로 불러오기
      </button>
    </div>
  );
}

/** 상대에게 보여줄 이유를 적고 돌려보내거나 조치한다. */
export function ReasonForm({
  label,
  hint,
  submit,
  busy,
  setError,
  onSubmit,
  onCancel,
}: {
  label: string;
  hint: string;
  submit: string;
  busy: boolean;
  setError: (error: string) => void;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [reason, setReason] = useState("");
  return (
    <form
      className="mt-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!reason.trim()) return setError("이유를 적어 주세요.");
        onSubmit(reason.trim());
      }}
    >
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <p id={`${id}-hint`} className="text-base text-muted">
        {hint}
      </p>
      <textarea
        id={id}
        autoFocus
        rows={2}
        maxLength={200}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        aria-describedby={`${id}-hint`}
        className={`${inputClass} bg-white py-3`}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button disabled={busy} className={dangerButton}>
          {busy ? "보내는 중…" : submit}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setError("");
            onCancel();
          }}
          className={plainButton}
        >
          취소
        </button>
      </div>
    </form>
  );
}
