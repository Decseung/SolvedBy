import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthCookies } from './auth-cookies.js';
import { REFRESH_COOKIE, STRICT_LIMIT } from './auth.constants.js';
import { CurrentUser, Public } from './auth.decorators.js';
import { AuthService } from './auth.service.js';
import type { AuthRequest, AuthUser } from './auth.types.js';
import { LoginDto } from './dto/login.dto.js';
import { SignupDto } from './dto/signup.dto.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cookies: AuthCookies,
  ) {}

  @Public()
  @Throttle(STRICT_LIMIT)
  @Post('signup')
  async signup(
    @Body() dto: SignupDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, tokens } = await this.auth.signup(dto);
    this.cookies.setSession(res, tokens);
    return user;
  }

  @Public()
  @Throttle(STRICT_LIMIT)
  @HttpCode(200)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, tokens } = await this.auth.login(dto);
    this.cookies.setSession(res, tokens);
    return user;
  }

  @Public()
  @HttpCode(204)
  @Post('refresh')
  async refresh(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.cookies.setSession(
      res,
      await this.auth.refresh(this.refreshToken(req)),
    );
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
    this.cookies.clearSession(res);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  private refreshToken(req: AuthRequest) {
    const token: unknown = req.cookies?.[REFRESH_COOKIE];
    return typeof token === 'string' ? token : undefined;
  }
}
