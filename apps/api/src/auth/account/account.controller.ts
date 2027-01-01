import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseEnumPipe,
  Post,
  Put,
  Req,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { OAuthProvider } from '../../generated/prisma/enums.js';
import { AuthCookies } from '../auth-cookies.js';
import {
  FLOW_COOKIE,
  REFRESH_COOKIE,
  STRICT_LIMIT,
} from '../auth.constants.js';
import { CurrentUser } from '../auth.decorators.js';
import type { AuthRequest, AuthUser } from '../auth.types.js';
import { OAuthClient } from '../oauth/oauth-client.js';
import { OAuthService } from '../oauth/oauth.service.js';
import { AccountService } from './account.service.js';
import { ChangePasswordDto, DeleteAccountDto } from './dto/account.dto.js';

/** 로그인한 회원이 자기 로그인 방법을 관리하고 탈퇴한다. */
@Controller('auth/account')
export class AccountController {
  constructor(
    private readonly account: AccountService,
    private readonly oauth: OAuthService,
    private readonly client: OAuthClient,
    private readonly cookies: AuthCookies,
  ) {}

  @Get()
  async find(@CurrentUser() user: AuthUser) {
    const { linked, ...info } = await this.account.find(user.id);
    return {
      ...info,
      providers: Object.values(OAuthProvider).map((provider) => ({
        provider,
        isLinked: linked.includes(provider),
        isEnabled: this.client.isEnabled(provider),
      })),
    };
  }

  @Throttle(STRICT_LIMIT)
  @HttpCode(204)
  @Put('password')
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Req() req: AuthRequest,
    @Body() { currentPassword, newPassword }: ChangePasswordDto,
  ) {
    await this.account.changePassword(
      user.id,
      currentPassword,
      newPassword,
      req.cookies?.[REFRESH_COOKIE],
    );
  }

  /**
   * 소셜 계정 연결을 시작하고, 브라우저가 이동할 주소를 돌려준다.
   * 주소로 열 수 있는 GET이면 다른 사이트가 몰래 시작시킬 수 있어서 POST로만 받는다.
   */
  @Throttle(STRICT_LIMIT)
  @HttpCode(200)
  @Post('links/:provider')
  async startLink(
    @CurrentUser() user: AuthUser,
    @Param('provider', new ParseEnumPipe(OAuthProvider))
    provider: OAuthProvider,
    @Res({ passthrough: true }) res: Response,
  ) {
    const started = await this.oauth.start(provider, null, user.id);
    if (!started) {
      throw new ServiceUnavailableException('아직 연결할 수 없는 계정입니다.');
    }
    this.cookies.setOAuth(res, FLOW_COOKIE, started.flowToken);
    return { url: started.url };
  }

  @HttpCode(204)
  @Delete('links/:provider')
  unlink(
    @CurrentUser() user: AuthUser,
    @Param('provider', new ParseEnumPipe(OAuthProvider))
    provider: OAuthProvider,
  ) {
    return this.account.unlink(user.id, provider);
  }

  @Throttle(STRICT_LIMIT)
  @HttpCode(204)
  @Delete()
  async remove(
    @CurrentUser() user: AuthUser,
    @Body() { password }: DeleteAccountDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.account.remove(user.id, password);
    this.cookies.clearSession(res);
  }
}
