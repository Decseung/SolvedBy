import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Response } from 'express';
import {
  ACCESS_COOKIE,
  ACCESS_TTL_SECONDS,
  REFRESH_COOKIE,
  REFRESH_TTL_MS,
} from './auth.constants.js';
import { CurrentUser, Public } from './auth.decorators.js';
import { AuthService } from './auth.service.js';
import type { AuthRequest, AuthUser } from './auth.types.js';
import { LoginDto } from './dto/login.dto.js';
import { SignupDto } from './dto/signup.dto.js';

// 비밀번호를 계속 넣어보는 공격을 늦춘다. 같은 IP에서 1분에 10번까지.
const strictLimit = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  private readonly cookie: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService,
  ) {
    this.cookie = {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.get('NODE_ENV') === 'production',
    };
  }

  @Public()
  @Throttle(strictLimit)
  @Post('signup')
  async signup(
    @Body() dto: SignupDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, tokens } = await this.auth.signup(dto);
    this.setCookies(res, tokens);
    return user;
  }

  @Public()
  @Throttle(strictLimit)
  @HttpCode(200)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, tokens } = await this.auth.login(dto);
    this.setCookies(res, tokens);
    return user;
  }

  @Public()
  @HttpCode(204)
  @Post('refresh')
  async refresh(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.setCookies(res, await this.auth.refresh(this.refreshToken(req)));
  }

  // 로그인 시간이 지난 뒤에도 로그아웃할 수 있어야 해서 Public이다.
  @Public()
  @HttpCode(204)
  @Post('logout')
  async logout(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout(this.refreshToken(req));
    res.clearCookie(ACCESS_COOKIE, { ...this.cookie, path: '/' });
    res.clearCookie(REFRESH_COOKIE, { ...this.cookie, path: '/auth' });
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  private refreshToken(req: AuthRequest) {
    const token: unknown = req.cookies?.[REFRESH_COOKIE];
    return typeof token === 'string' ? token : undefined;
  }

  private setCookies(
    res: Response,
    { access, refresh }: { access: string; refresh: string },
  ) {
    res.cookie(ACCESS_COOKIE, access, {
      ...this.cookie,
      path: '/',
      maxAge: ACCESS_TTL_SECONDS * 1000,
    });
    // 재발급 토큰은 /auth 요청에만 실려 가게 해서 노출을 줄인다.
    res.cookie(REFRESH_COOKIE, refresh, {
      ...this.cookie,
      path: '/auth',
      maxAge: REFRESH_TTL_MS,
    });
  }
}
