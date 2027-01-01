import "server-only";
import type { CaseBody } from "./case-body";
import type { JobRole } from "./job-role";
import type { PhotoInfo } from "./photo";

export interface CandidateCard {
  id: string;
  displayName: string;
  jobRole: JobRole;
  /** 세부 직무 코드. 고르지 않았으면 null */
  jobDetail: string | null;
  headline: string;
  skills: string[];
  createdAt: string;
}

export interface CandidateListItem extends CandidateCard {
  /** 첫 경험의 글 한 토막 */
  excerpt: string | null;
  /** 가장 앞에 있는 사진 */
  cover: PhotoInfo | null;
}

export interface ProblemCase {
  id: string;
  title: string;
  body: CaseBody;
  excerpt: string;
}

export interface CandidateDetail extends CandidateCard {
  cases: ProblemCase[];
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

const request = (path: string) =>
  fetch(new URL(path, process.env.API_URL), {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });

export async function getCandidates(query: {
  jobRole?: JobRole;
  jobDetail?: string;
  skill?: string;
  page?: number;
  pageSize?: number;
}): Promise<Page<CandidateListItem>> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, String(value));
  }
  const res = await request(`/candidates?${params}`);
  if (!res.ok) throw new Error(`지원자 목록 조회 실패: ${res.status}`);
  return res.json();
}

/** 없거나 비공개인 카드, 형식이 틀린 번호는 null */
export async function getCandidate(
  id: string,
): Promise<CandidateDetail | null> {
  const res = await request(`/candidates/${encodeURIComponent(id)}`);
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`지원자 조회 실패: ${res.status}`);
  return res.json();
}
