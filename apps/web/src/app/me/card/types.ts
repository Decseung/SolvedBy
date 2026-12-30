import type { CandidateDetail } from "@/lib/api";
import type { JobRole } from "@/lib/job-role";

export interface MyCard extends CandidateDetail {
  contactEmail: string;
  isPublished: boolean;
}

export interface BasicValues {
  displayName: string;
  jobRole: JobRole | "";
  headline: string;
  /** 쉼표로 구분한 입력 그대로 */
  skills: string;
  contactEmail: string;
}

export const basicValues = (card: MyCard | null): BasicValues => ({
  displayName: card?.displayName ?? "",
  jobRole: card?.jobRole ?? "",
  headline: card?.headline ?? "",
  skills: card?.skills.join(", ") ?? "",
  contactEmail: card?.contactEmail ?? "",
});

export const EMPTY_CASE = {
  title: "",
  problem: "",
  decision: "",
  result: "",
  myRole: "",
  evidenceUrl: "",
};
export type CaseValues = typeof EMPTY_CASE;
