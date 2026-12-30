import { Prisma } from '../generated/prisma/client.js';

/** DB의 unique 제약에 걸린 오류인지 확인한다. */
export const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';
