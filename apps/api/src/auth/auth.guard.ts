import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import { ACCESS_COOKIE } from './auth.constants.js';
import { IS_PUBLIC } from './auth.decorators.js';
import type { AccessPayload, AuthRequest } from './auth.types.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const token: unknown = request.cookies?.[ACCESS_COOKIE];
    if (typeof token !== 'string') {
      throw new UnauthorizedException('로그인이 필요합니다.');
    }
    try {
      const { sub, role } = await this.jwt.verifyAsync<AccessPayload>(token);
      request.user = { id: sub, role };
    } catch {
      throw new UnauthorizedException('로그인이 필요합니다.');
    }
    // 정지하면 이미 받은 출입증이 남아 있어도 바로 막는다.
    const user = await this.prisma.user.findUnique({
      where: { id: request.user.id },
      select: { suspendedAt: true },
    });
    if (user?.suspendedAt) {
      throw new UnauthorizedException('이용이 정지된 계정입니다.');
    }
    return true;
  }
}
