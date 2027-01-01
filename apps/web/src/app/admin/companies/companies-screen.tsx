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
import type { CompanyInfo, Verification } from "@/lib/session";
import {
  formatDateTime,
  ReasonForm,
  ReviewError,
  ReviewScreen,
} from "../review";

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
  /** 문제없다고 본 것을 뺀, 받은 신고 수 */
  reportCount: number;
  userId: string;
  isSuspended: boolean;
  company: Pick<CompanyInfo, "name" | "intro" | "location" | "website">;
}

const TABS = {
  PENDING: "기다리는 중",
  APPROVED: "승인",
  REJECTED: "돌려보냄",
};

const EMAIL_KINDS = {
  matches: "홈페이지와 같은 주소",
  different: "홈페이지와 다른 주소",
  personal: "개인 이메일",
};

export function CompaniesScreen() {
  return (
    <ReviewScreen<Item>
      tabs={TABS}
      path="/admin/company-verifications"
      empty="신청이 없어요."
      unit="곳"
      // 기업이 내용을 바꾸면 새 신청으로 본다.
      keyOf={(item) => item.id + item.submittedAt}
    >
      {(item, reload) => <Company item={item} onReviewed={reload} />}
    </ReviewScreen>
  );
}

function Company({ item, onReviewed }: { item: Item; onReviewed: () => void }) {
  const { busy, error, setError, run } = useAction();
  const [asking, setAsking] = useState<"reject" | "suspend">();
  const { company, status } = item;

  const review = (body: { approve: boolean; reason?: string }) =>
    run(async () => {
      await api(`/admin/company-verifications/${item.id}/review`, {
        method: "PUT",
        body: { ...body, submittedAt: item.submittedAt },
      });
      onReviewed();
    });

  const suspend = (reason: string) =>
    run(async () => {
      await api(`/admin/accounts/${item.userId}/suspension`, {
        method: "PUT",
        body: { reason },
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
        {formatDateTime(item.submittedAt)} 신청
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
      {item.reportCount > 0 && (
        <p className="mt-3 font-semibold text-danger">
          받은 신고 {item.reportCount}건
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
      {item.isSuspended && (
        <p className="mt-4 font-semibold text-danger">정지한 계정이에요.</p>
      )}
      <ReviewError error={error} onReload={onReviewed} />
      {!item.isSuspended &&
        (asking ? (
          <ReasonForm
            key={asking}
            label={
              asking === "suspend" ? "계정을 정지하는 이유" : "돌려보내는 이유"
            }
            hint={
              asking === "suspend"
                ? "기업에 그대로 보여요. 로그인할 수 없고 기업 확인도 취소돼요."
                : "기업에 그대로 보여요."
            }
            submit={asking === "suspend" ? "계정 정지" : "돌려보내기"}
            busy={busy}
            setError={setError}
            onSubmit={(reason) =>
              void (asking === "suspend"
                ? suspend(reason)
                : review({ approve: false, reason }))
            }
            onCancel={() => setAsking(undefined)}
          />
        ) : (
          <div className="mt-5 flex flex-wrap gap-2">
            {status === "PENDING" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void review({ approve: true })}
                className={primaryButton}
              >
                {busy ? "저장하는 중…" : "승인"}
              </button>
            )}
            {status !== "REJECTED" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setAsking("reject")}
                className={secondaryButton}
              >
                {status === "APPROVED" ? "승인 취소" : "돌려보내기"}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => setAsking("suspend")}
              className={plainButton}
            >
              계정 정지
            </button>
          </div>
        ))}
    </article>
  );
}
