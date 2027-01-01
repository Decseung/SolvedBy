"use client";

import { useCardStates } from "@/app/candidates/card-states";
import { Report } from "@/components/report";
import { CARD_REPORT_REASONS } from "@/lib/report-reason";

/**
 * 기업에만 보인다. 오퍼 상자는 스크롤을 따라다녀서 그 안에 두면 펼친 폼의 아래쪽에 닿지 못한다.
 */
export function ReportCard({ id, name }: { id: string; name: string }) {
  const { find, setReport } = useCardStates();
  const state = find(id);
  if (!state) return null;
  return (
    <div className="-mt-8 max-w-[560px] min-w-0">
      <Report
        path={`/candidates/${id}/report`}
        reasons={CARD_REPORT_REASONS}
        label="이 카드 신고"
        hint={`누가 신고했는지 ${name} 님에게 알리지 않아요.`}
        report={state.report}
        onReported={(report) => setReport(id, report)}
      />
    </div>
  );
}
