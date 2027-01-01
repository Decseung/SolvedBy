"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  dangerButton,
  ErrorText,
  inputClass,
  plainButton,
  useAction,
} from "@/app/me/card/form";
import { api } from "@/lib/client-api";
import {
  REPORT_REASONS,
  type ReportReason,
  type ReportStatus,
} from "@/lib/report-reason";

export interface OfferReport {
  status: ReportStatus;
}

const RESULT = {
  OPEN: "신고했어요. 운영자가 확인하고 있어요.",
  RESOLVED: "신고를 확인하고 조치했어요.",
  DISMISSED: "신고를 확인했지만 문제를 찾지 못했어요.",
};

/** 받은 오퍼를 신고하고, 신고한 뒤에는 어떻게 됐는지 보여준다. */
export function ReportOffer({
  offerId,
  companyName,
  report,
  onReported,
}: {
  offerId: string;
  companyName: string;
  report: OfferReport | null;
  onReported: (report: OfferReport) => void;
}) {
  const id = useId();
  const { busy, error, setError, run } = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>();
  const [detail, setDetail] = useState("");
  const openRef = useRef<HTMLButtonElement>(null);
  const resultRef = useRef<HTMLParagraphElement>(null);

  function close() {
    setOpen(false);
    setReason(undefined);
    setDetail("");
    setError("");
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!reason) return setError("어떤 문제인지 골라 주세요.");
    const text = detail.trim();
    if (reason === "OTHER" && !text)
      return setError("어떤 일이 있었는지 적어 주세요.");
    run(async () => {
      const next = await api<OfferReport>(`/offers/${offerId}/report`, {
        method: "PUT",
        body: { reason, ...(text && { detail: text }) },
      });
      flushSync(() => {
        close();
        onReported(next);
      });
      resultRef.current?.focus();
    });
  }

  return (
    <div className="mt-5 border-t border-line pt-3">
      {report && (
        <p ref={resultRef} tabIndex={-1} className="py-2 font-semibold">
          {RESULT[report.status]}
        </p>
      )}
      {open ? (
        <form noValidate onSubmit={submit} className="pt-2">
          <fieldset disabled={busy} className="min-w-0">
            <legend className="font-bold">어떤 문제가 있나요?</legend>
            <p className="text-base text-muted">
              누가 신고했는지 {companyName}에 알리지 않아요.
            </p>
            <div className="mt-2">
              {(Object.keys(REPORT_REASONS) as ReportReason[]).map((value) => (
                <label
                  key={value}
                  className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5"
                >
                  <input
                    type="radio"
                    name={`${id}-reason`}
                    checked={reason === value}
                    onChange={() => {
                      setReason(value);
                      setError("");
                    }}
                    className="size-5 shrink-0 accent-brand"
                  />
                  {REPORT_REASONS[value]}
                </label>
              ))}
            </div>
            <label
              htmlFor={`${id}-detail`}
              className="mt-3 block font-semibold"
            >
              어떤 일이 있었나요?{reason !== "OTHER" && " (선택)"}
            </label>
            <textarea
              id={`${id}-detail`}
              rows={3}
              maxLength={500}
              value={detail}
              onChange={(event) => setDetail(event.target.value)}
              className={`${inputClass} field-sizing-content resize-none border border-line py-3`}
            />
            <div className="mt-3 empty:hidden">
              <ErrorText>{error}</ErrorText>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={dangerButton}>
                {busy ? "보내는 중…" : "신고하기"}
              </button>
              <button
                type="button"
                onClick={() => {
                  flushSync(close);
                  openRef.current?.focus();
                }}
                className={plainButton}
              >
                취소
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        report?.status !== "OPEN" && (
          <button
            ref={openRef}
            type="button"
            onClick={() => setOpen(true)}
            className={`${plainButton} -ml-4`}
          >
            {report ? "다시 신고" : "이 오퍼 신고"}
          </button>
        )
      )}
    </div>
  );
}
