import { Prisma } from '../generated/prisma/client.js';

/**
 * 목록과 거기에 딸린 정보를 같은 시점의 DB에서 읽는다.
 * Prisma는 관계를 따로 조회해서, 그사이 회원이 탈퇴하면 회사나 지원자가 비어 있을 수 있다.
 */
export const oneSnapshot = {
  isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
};
