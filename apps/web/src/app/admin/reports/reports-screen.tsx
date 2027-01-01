"use client";

import { useState } from "react";
import {
  plainButton,
  primaryButton,
  secondaryButton,
  useAction,
} from "@/app/me/card/form";
import { CompanyAbout } from "@/components/company-about";
import { api } from "@/lib/client-api";
import { type OfferTerms, termList } from "@/lib/offer-terms";
import {
  REPORT_REASONS,
  type ReportReason,
  type ReportStatus,
} from "@/lib/report-reason";
import type { CompanyInfo, Verification } from "@/lib/session";
import {
  formatDateTime,
  ReasonForm,
  ReviewError,
  ReviewScreen,
} from "../review";

interface Item {
  id: string;
  reason: ReportReason;
  detail: string | null;
  status: ReportStatus;
  reportedAt: string;
  offer: OfferTerms & {
    position: string;
    message: string;
    createdAt: string;
    isRemoved: boolean;
  };
  company: Pick<CompanyInfo, "name" | "intro" | "location" | "website"> & {
    verificationStatus: Verification["status"] | null;
    /** 문제없다고 본 것을 뺀, 이 회사가 받은 신고 수 */
    reportCount: number;
    isSuspended: boolean;
  };
}

const TABS = {
  OPEN: "기다리는 중",
  RESOLVED: "조치함",
  DISMISSED: "문제없음",
};

const VERIFICATION = {
  APPROVED: "확인된 기업",
  PENDING: "기업 확인 기다리는 중",
  REJECTED: "기업 확인 취소됨",
};

const ACTIONS = {
  REMOVE_OFFER: {
    label: "오퍼 내리기",
    reason: "오퍼를 내리는 이유",
    hint: "이 오퍼만 지원자에게 보이지 않게 돼요.",
  },
  REVOKE: {
    label: "기업 확인 취소",
    reason: "기업 확인을 취소하는 이유",
    hint: "다시 확인받을 때까지 오퍼를 보낼 수 없고, 보낸 오퍼도 수락할 수 없어요.",
  },
  SUSPEND: {
    label: "계정 정지",
    reason: "계정을 정지하는 이유",
    hint: "이 오퍼를 내리고, 기업이 로그인할 수 없게 돼요.",
  },
};
type Action = keyof typeof ACTIONS;

export function ReportsScreen() {
  return (
    <ReviewScreen<Item>
      tabs={TABS}
      path="/admin/offer-reports"
      empty="신고가 없어요."
      unit="건"
      keyOf={(item) => item.id + item.reportedAt}
    >
      {(item, reload) => <Report item={item} onReviewed={reload} />}
    </ReviewScreen>
  );
}

function Report({ item, onReviewed }: { item: Item; onReviewed: () => void }) {
  const { busy, error, setError, run } = useAction();
  const [action, setAction] = useState<Action>();
  const { offer, company } = item;
  const status = company.verificationStatus;
  const canRevoke = status === "APPROVED" || status === "PENDING";
  const actions: Action[] = [
    ...(offer.isRemoved ? [] : ["REMOVE_OFFER" as const]),
    ...(canRevoke ? ["REVOKE" as const] : []),
    ...(company.isSuspended ? [] : ["SUSPEND" as const]),
  ];

  const review = (body: {
    status: "RESOLVED" | "DISMISSED";
    action?: Action;
    reason?: string;
  }) =>
    run(async () => {
      await api(`/admin/offer-reports/${item.id}/review`, {
        method: "PUT",
        body: { ...body, reportedAt: item.reportedAt },
      });
      onReviewed();
    });

  return (
    <article className="rounded-[28px] bg-face p-5 sm:p-7">
      <h2 className="text-2xl leading-snug font-bold tracking-[-0.035em]">
        {REPORT_REASONS[item.reason]}
      </h2>
      <p className="text-base text-muted">
        {formatDateTime(item.reportedAt)} 신고
      </p>
      {item.detail && (
        <p className="mt-3 break-words whitespace-pre-line">{item.detail}</p>
      )}
      <section className="mt-4 rounded-2xl bg-white p-4 sm:px-5">
        <h3 className="flex flex-wrap gap-x-3 font-semibold">
          <span className="break-words">{company.name}</span>
          <span className={status === "APPROVED" ? "text-brand" : "text-muted"}>
            {status ? VERIFICATION[status] : "기업 확인 안 함"}
          </span>
          {company.isSuspended && (
            <span className="text-danger">정지한 계정</span>
          )}
          {company.reportCount > 1 && (
            <span className="text-danger">신고 {company.reportCount}건</span>
          )}
        </h3>
        <CompanyAbout company={company} />
        <div className="mt-4 border-t border-line pt-4">
          <p className="font-semibold break-words">{offer.position}</p>
          {offer.isRemoved && (
            <p className="text-base text-danger">내린 오퍼</p>
          )}
          <p className="text-base text-muted">
            {termList(offer)
              .map(({ text }) => text)
              .join(" · ")}
          </p>
          <p className="mt-2 break-words whitespace-pre-line">
            {offer.message}
          </p>
        </div>
      </section>
      <ReviewError error={error} onReload={onReviewed} />
      {item.status === "OPEN" &&
        (action ? (
          <ReasonForm
            key={action}
            label={ACTIONS[action].reason}
            hint={`${ACTIONS[action].hint} 이유는 기업에 그대로 보여요. 누가 신고했는지 짐작할 수 있는 내용은 빼 주세요.`}
            submit={ACTIONS[action].label}
            busy={busy}
            setError={setError}
            onSubmit={(reason) =>
              void review({ status: "RESOLVED", action, reason })
            }
            onCancel={() => setAction(undefined)}
          />
        ) : (
          <div className="mt-5 flex flex-wrap gap-2">
            {actions.map((value, index) => (
              <button
                key={value}
                type="button"
                disabled={busy}
                onClick={() => setAction(value)}
                className={index === 0 ? primaryButton : secondaryButton}
              >
                {ACTIONS[value].label}
              </button>
            ))}
            {/* 다른 신고를 처리하면서 이미 조치했으면 그대로 닫을 수 있다. */}
            {(offer.isRemoved || !canRevoke) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void review({ status: "RESOLVED" })}
                className={secondaryButton}
              >
                조치함으로 닫기
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void review({ status: "DISMISSED" })}
              className={plainButton}
            >
              문제없음
            </button>
          </div>
        ))}
    </article>
  );
}
