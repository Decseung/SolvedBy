import { createHash } from 'node:crypto';

/** 무작위로 만든 긴 토큰은 맞힐 수 없어서, 비밀번호와 달리 빠른 해시로도 충분하다. */
export const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');
