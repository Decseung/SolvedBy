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

/** 목록에서는 첫 경험의 글 한 토막과 가장 앞에 있는 사진만 보여준다. */
export const cardSummary = {
  ...publicCard,
  cases: {
    orderBy: { position: 'asc' },
    take: 1,
    select: { excerpt: true },
  },
  photos: {
    where: { caseId: { not: null } },
    orderBy: [{ case: { position: 'asc' } }, { position: 'asc' }],
    take: 1,
    select: { id: true, width: true, height: true },
  },
} satisfies Prisma.CandidateSelect;

export const toCardItem = ({
  cases,
  photos,
  ...card
}: Prisma.CandidateGetPayload<{ select: typeof cardSummary }>) => ({
  ...card,
  excerpt: cases[0]?.excerpt || null,
  cover: photos[0] ?? null,
});
