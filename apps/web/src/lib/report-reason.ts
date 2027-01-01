/** 오퍼를 신고하는 이유. 지원자가 고르는 순서대로 적는다. */
export const OFFER_REPORT_REASONS = {
  ASKS_MONEY_OR_ID: "돈이나 계좌, 신분증을 달라고 해요",
  FAKE_COMPANY: "회사나 일자리가 가짜 같아요",
  FALSE_TERMS: "적힌 조건이 실제와 달라요",
  OFFENSIVE: "불쾌하거나 차별하는 말을 해요",
  OTHER: "다른 문제가 있어요",
};

/** 카드를 신고하는 이유. 기업이 고르는 순서대로 적는다. */
export const CARD_REPORT_REASONS = {
  FALSE_EXPERIENCE: "해본 일이 사실이 아닌 것 같아요",
  COPIED: "다른 사람의 글이나 작업을 가져왔어요",
  PRIVATE_INFO: "개인정보나 회사의 비밀이 들어 있어요",
  OFFENSIVE: "불쾌하거나 차별하는 말을 해요",
  SPAM: "구직과 상관없는 광고예요",
  OTHER: "다른 문제가 있어요",
};

export type ReportStatus = "OPEN" | "RESOLVED" | "DISMISSED";
