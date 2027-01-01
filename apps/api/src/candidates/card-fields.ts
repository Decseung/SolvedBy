import type { Prisma } from '../generated/prisma/client.js';

// 공개해도 되는 항목만 고른다. contactEmail은 일부러 넣지 않았다.
export const publicCard = {
  id: true,
  displayName: true,
  jobRole: true,
  jobDetail: true,
  headline: true,
  skills: true,
  createdAt: true,
} satisfies Prisma.CandidateSelect;

/** 목록에서는 대표 경험의 결과 한 줄만 보여준다. */
export const cardSummary = {
  ...publicCard,
  cases: {
    orderBy: { position: 'asc' },
    take: 1,
    select: { result: true },
  },
} satisfies Prisma.CandidateSelect;

export const toCardItem = ({
  cases,
  ...card
}: Prisma.CandidateGetPayload<{ select: typeof cardSummary }>) => ({
  ...card,
  result: cases[0]?.result ?? null,
});
