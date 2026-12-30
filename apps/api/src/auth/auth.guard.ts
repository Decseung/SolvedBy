import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ACCESS_COOKIE } from './auth.constants.js';
import { IS_PUBLIC } from './auth.decorators.js';
import type { AccessPayload, AuthRequest } from './auth.types.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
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
      return true;
    } catch {
      throw new UnauthorizedException('로그인이 필요합니다.');
    }
  }
}
