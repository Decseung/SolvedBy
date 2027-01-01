import type { CandidateDetail } from "@/lib/api";
import { type CaseBody, guideBody } from "@/lib/case-body";
import type { JobRole } from "@/lib/job-role";

export interface MyCard extends CandidateDetail {
  contactEmail: string;
  isPublished: boolean;
  /** 운영자가 내렸으면 그 이유. 풀어 줄 때까지 공개할 수 없다. */
  removedReason: string | null;
}

export interface BasicValues {
  displayName: string;
  jobRole: JobRole | "";
  /** 세부 직무 코드. 고르지 않았으면 빈 문자열 */
  jobDetail: string;
  headline: string;
  /** 쉼표로 구분한 입력 그대로 */
  skills: string;
  contactEmail: string;
}

export const basicValues = (
  card: MyCard | null,
  /** 카드가 없을 때 미리 채울 이메일 */
  email: string | null = null,
): BasicValues => ({
  displayName: card?.displayName ?? "",
  jobRole: card?.jobRole ?? "",
  jobDetail: card?.jobDetail ?? "",
  headline: card?.headline ?? "",
  skills: card?.skills.join(", ") ?? "",
  contactEmail: card?.contactEmail ?? email ?? "",
});

export interface CaseValues {
  title: string;
  body: CaseBody;
}
export const EMPTY_CASE: CaseValues = { title: "", body: guideBody() };
