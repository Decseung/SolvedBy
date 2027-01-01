/** 지원자가 고르는 순서대로 적는다. */
export const REPORT_REASONS = {
  ASKS_MONEY_OR_ID: "돈이나 계좌, 신분증을 달라고 해요",
  FAKE_COMPANY: "회사나 일자리가 가짜 같아요",
  FALSE_TERMS: "적힌 조건이 실제와 달라요",
  OFFENSIVE: "불쾌하거나 차별하는 말을 해요",
  OTHER: "다른 문제가 있어요",
};
export type ReportReason = keyof typeof REPORT_REASONS;
export type ReportStatus = "OPEN" | "RESOLVED" | "DISMISSED";
