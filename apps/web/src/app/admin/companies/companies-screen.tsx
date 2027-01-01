"use client";

import { useEffect, useId, useState } from "react";
import {
  dangerButton,
  errorMessage,
  ErrorText,
  inputClass,
  plainButton,
  primaryButton,
  secondaryButton,
  useAction,
} from "@/app/me/card/form";
import { CompanyAbout } from "@/components/company-about";
import { api } from "@/lib/client-api";
import {
  type CompanyInfo,
  RequireRole,
  useSession,
  type Verification,
} from "@/lib/session";

interface Item extends Verification {
  id: string;
  businessNumber: string;
  officialName: string;
  workEmail: string;
  isTaxChecked: boolean;
  submittedAt: string;
  emailKind: "matches" | "different" | "personal";
  /** 같은 사업자등록번호로 이미 확인된 회사들 */
  sameNumber: string[];
  company: Pick<CompanyInfo, "name" | "intro" | "location" | "website">;
}

interface Page {
  items: Item[];
  total: number;
}

const TABS = {
  PENDING: "기다리는 중",
  APPROVED: "승인",
  REJECTED: "돌려보냄",
} as const;
type Status = keyof typeof TABS;

const PAGE_SIZE = 20;

const EMAIL_KINDS = {
  matches: "홈페이지와 같은 주소",
  different: "홈페이지와 다른 주소",
  personal: "개인 이메일",
};

const dateTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "long",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function CompaniesScreen() {
  const { user } = useSession();
  return (
    <div className="mt-6">
      <RequireRole>
        {user?.isAdmin ? (
          <Companies />
        ) : (
          <p className="rounded-3xl bg-face p-6 font-semibold">
            운영자만 볼 수 있는 화면이에요.
          </p>
        )}
      </RequireRole>
    </div>
  );
}

function Companies() {
  const [status, setStatus] = useState<Status>("PENDING");
  return (
    <>
      <div role="group" aria-label="상태" className="flex flex-wrap gap-2">
        {(Object.keys(TABS) as Status[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            onClick={() => setStatus(value)}
            className="button bg-face px-4 hover:bg-face-deep aria-pressed:bg-brand-soft aria-pressed:text-brand-deep"
          >
            {TABS[value]}
          </button>
        ))}
      </div>
      <List key={status} status={status} />
    </>
  );
}

function List({ status }: { status: Status }) {
  const [data, setData] = useState<Page>();
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api<Page>(
      `/admin/company-verifications?status=${status}&page=${page}&pageSize=${PAGE_SIZE}`,
      { signal: controller.signal },
    )
      .then((found) => {
        if (controller.signal.aborted) return;
        setData(found);
        setError("");
        // 마지막 신청을 처리해 이 쪽이 비었으면 앞쪽을 본다.
        if (found.items.length === 0 && page > 1) setPage(page - 1);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      });
    return () => controller.abort();
  }, [status, page, version]);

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
        {data.total === 0 ? "신청이 없어요." : `${data.total}곳`}
      </p>
      <ul className="mt-3 grid gap-4">
        {data.items.map((item) => (
          // 기업이 내용을 바꾸면 새 신청으로 보고 적던 이유를 비운다.
          <li key={item.id + item.submittedAt}>
            <Company item={item} onReviewed={reload} />
          </li>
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

function Company({ item, onReviewed }: { item: Item; onReviewed: () => void }) {
  const id = useId();
  const { busy, error, setError, run } = useAction();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const { company, status } = item;

  const review = (approve: boolean) =>
    run(async () => {
      await api(`/admin/company-verifications/${item.id}/review`, {
        method: "PUT",
        body: {
          approve,
          submittedAt: item.submittedAt,
          ...(!approve && { reason: reason.trim() }),
        },
      });
      onReviewed();
    });

  const facts = [
    { label: "상호", text: item.officialName },
    {
      label: "사업자등록번호",
      text: item.businessNumber.replace(/^(...)(..)(.....)$/, "$1-$2-$3"),
      note: item.isTaxChecked ? "국세청 확인됨" : "국세청 확인 안 됨",
      warn: !item.isTaxChecked,
    },
    {
      label: "회사 이메일",
      text: item.workEmail,
      note: EMAIL_KINDS[item.emailKind],
      warn: item.emailKind !== "matches",
    },
  ];

  return (
    <article className="rounded-[28px] bg-face p-5 sm:p-7">
      <h2 className="text-2xl font-bold tracking-[-0.035em] break-words">
        {company.name}
      </h2>
      <p className="text-base text-muted">
        {dateTime.format(new Date(item.submittedAt))} 신청
      </p>
      <dl className="mt-4 grid gap-3 rounded-2xl bg-white p-4 sm:px-5">
        {facts.map(({ label, text, note, warn }) => (
          <div key={label}>
            <dt className="text-base text-muted">{label}</dt>
            <dd className="flex flex-wrap gap-x-3 font-semibold">
              <span className="break-all tabular-nums">{text}</span>
              {note && (
                <span className={warn ? "text-danger" : "text-brand"}>
                  {note}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {item.sameNumber.length > 0 && (
        <p className="mt-3 font-semibold">
          같은 번호로 이미 확인된 회사: {item.sameNumber.join(", ")}
        </p>
      )}
      <div className="mt-4">
        <CompanyAbout company={company} />
      </div>
      {status === "REJECTED" && item.rejectReason && (
        <p className="mt-4 whitespace-pre-line">
          <span className="font-semibold">돌려보낸 이유: </span>
          {item.rejectReason}
        </p>
      )}
      {error && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ErrorText>{error}</ErrorText>
          <button type="button" onClick={onReviewed} className={plainButton}>
            새로 불러오기
          </button>
        </div>
      )}
      {status !== "REJECTED" &&
        (rejecting ? (
          <form
            className="mt-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (!reason.trim()) return setError("이유를 적어 주세요.");
              void review(false);
            }}
          >
            <label htmlFor={id} className="font-semibold">
              돌려보내는 이유
            </label>
            <p id={`${id}-hint`} className="text-base text-muted">
              기업에 그대로 보여요.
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
                {busy ? "보내는 중…" : "돌려보내기"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setRejecting(false);
                  setError("");
                }}
                className={plainButton}
              >
                취소
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5 flex flex-wrap gap-2">
            {status === "PENDING" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void review(true)}
                className={primaryButton}
              >
                {busy ? "저장하는 중…" : "승인"}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => setRejecting(true)}
              className={secondaryButton}
            >
              {status === "APPROVED" ? "승인 취소" : "돌려보내기"}
            </button>
          </div>
        ))}
    </article>
  );
}
