import type { Prisma } from '../generated/prisma/client.js';

/** 기업 회원이 보는 자기 회사 정보 */
export const companyFields = {
  id: true,
  name: true,
  intro: true,
  location: true,
  website: true,
  verification: { select: { status: true, rejectReason: true } },
} satisfies Prisma.CompanySelect;
