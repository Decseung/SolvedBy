/** 랜딩 "써보기"에서 쓴 내용을 내 카드 화면으로 넘긴다. */
export interface CardDraft {
  displayName?: string;
  headline?: string;
  problem?: string;
  decision?: string;
  result?: string;
}

const KEY = "solvedby:card-draft";

// 저장소가 막힌 브라우저에서는 초안 없이 그대로 동작한다.
export function saveCardDraft(draft: CardDraft) {
  try {
    if (Object.keys(draft).length === 0) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch {}
}

export function readCardDraft(): CardDraft | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}

export function clearCardDraft() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}
