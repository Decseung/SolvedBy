import { Body, Controller, HttpCode, Post, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthCookies } from '../auth-cookies.js';
import { STRICT_LIMIT } from '../auth.constants.js';
import { Public } from '../auth.decorators.js';
import {
  RequestPasswordResetDto,
  ResetPasswordDto,
} from './dto/password-reset.dto.js';
import { PasswordResetsService } from './password-resets.service.js';

/** 비밀번호를 잊어서 로그인하지 못하는 사람이 쓴다. */
@Public()
@Throttle(STRICT_LIMIT)
@Controller('auth/password-resets')
export class PasswordResetsController {
  constructor(
    private readonly resets: PasswordResetsService,
    private readonly cookies: AuthCookies,
  ) {}

  /** 가입한 이메일인지 알 수 없게 언제나 같은 응답을 바로 돌려준다. */
  @HttpCode(204)
  @Post()
  request(@Body() { email }: RequestPasswordResetDto) {
    this.resets.request(email);
  }

  @HttpCode(204)
  @Post('confirm')
  async confirm(
    @Body() { token, password }: ResetPasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.resets.confirm(token, password);
    // 이 브라우저에 남은 로그인도 지우고 새 비밀번호로 다시 들어오게 한다.
    this.cookies.clearSession(res);
  }
}
