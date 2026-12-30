import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { UserRole } from '../generated/prisma/enums.js';
import type { AuthRequest } from './auth.types.js';

export const IS_PUBLIC = 'isPublic';

/** 로그인하지 않아도 쓸 수 있는 API에 붙인다. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** 로그인한 사용자를 꺼낸다. */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthRequest>().user,
);

export const ROLES = 'roles';

/** 적어 둔 역할의 회원만 쓸 수 있게 한다. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES, roles);
