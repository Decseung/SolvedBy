import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthRequest } from './auth.types.js';

/** 운영자에서 빼면 바로 막히도록, 로그인 토큰이 아니라 DB에서 매번 확인한다. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext) {
    const { user } = context.switchToHttp().getRequest<AuthRequest>();
    const found =
      user &&
      (await this.prisma.user.findUnique({
        where: { id: user.id },
        select: { isAdmin: true },
      }));
    if (!found?.isAdmin) {
      throw new ForbiddenException('이 기능을 사용할 수 없는 계정입니다.');
    }
    return true;
  }
}
