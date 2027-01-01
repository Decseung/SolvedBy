import type { Request } from 'express';
import type { UserRole } from '../generated/prisma/enums.js';

export interface AuthUser {
  id: string;
  role: UserRole;
}

export interface AccessPayload {
  sub: string;
  role: UserRole;
}

export interface SessionTokens {
  access: string;
  refresh: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}
