"use client";

import { useState } from "react";
import { primaryButton, secondaryButton, useAction } from "@/app/me/card/form";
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
  offer: OfferTerms & { position: string; message: string; createdAt: string };
  company: Pick<CompanyInfo, "name" | "intro" | "location" | "website"> & {
    verificationStatus: Verification["status"] | null;
    /** 문제없다고 본 것을 뺀, 이 회사가 받은 신고 수 */
    reportCount: number;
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
  const [revoking, setRevoking] = useState(false);
  const { offer, company } = item;
  const status = company.verificationStatus;
  const canRevoke = status === "APPROVED" || status === "PENDING";

  const review = (body: {
    status: "RESOLVED" | "DISMISSED";
    revokeReason?: string;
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
          {company.reportCount > 1 && (
            <span className="text-danger">신고 {company.reportCount}건</span>
          )}
        </h3>
        <CompanyAbout company={company} />
        <div className="mt-4 border-t border-line pt-4">
          <p className="font-semibold break-words">{offer.position}</p>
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
        (revoking ? (
          <ReasonForm
            label="기업 확인을 취소하는 이유"
            hint="기업에 그대로 보여요. 누가 신고했는지 짐작할 수 있는 내용은 빼 주세요."
            submit="기업 확인 취소"
            busy={busy}
            setError={setError}
            onSubmit={(revokeReason) =>
              void review({ status: "RESOLVED", revokeReason })
            }
            onCancel={() => setRevoking(false)}
          />
        ) : (
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                canRevoke
                  ? setRevoking(true)
                  : void review({ status: "RESOLVED" })
              }
              className={primaryButton}
            >
              {canRevoke ? "기업 확인 취소하기" : "조치함으로 닫기"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void review({ status: "DISMISSED" })}
              className={secondaryButton}
            >
              문제없음
            </button>
          </div>
        ))}
    </article>
  );
}
