import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { STRICT_LIMIT } from '../auth.constants.js';
import { CurrentUser } from '../auth.decorators.js';
import { AuthService } from '../auth.service.js';
import type { AuthUser } from '../auth.types.js';
import { SendEmailCodeDto, VerifyEmailCodeDto } from './dto/email-code.dto.js';
import { EmailCodesService } from './email-codes.service.js';

/** 로그인한 회원이 이메일 주인인지 인증번호로 확인한다. */
@Throttle(STRICT_LIMIT)
@Controller('auth/email-codes')
export class EmailCodesController {
  constructor(
    private readonly codes: EmailCodesService,
    private readonly auth: AuthService,
  ) {}

  @HttpCode(204)
  @Post()
  send(@CurrentUser() user: AuthUser, @Body() { email }: SendEmailCodeDto) {
    return this.codes.send(user.id, email);
  }

  /** 바뀐 내 정보를 돌려줘서 화면이 다시 묻지 않아도 되게 한다. */
  @HttpCode(200)
  @Post('verify')
  async verify(
    @CurrentUser() user: AuthUser,
    @Body() { email, code }: VerifyEmailCodeDto,
  ) {
    await this.codes.verify(user, email, code);
    return this.auth.me(user.id);
  }
}
