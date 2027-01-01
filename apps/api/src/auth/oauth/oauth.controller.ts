import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseFilters,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { OAuthProvider } from '../../generated/prisma/enums.js';
import { AuthCookies } from '../auth-cookies.js';
import { STRICT_LIMIT } from '../auth.constants.js';
import { Public } from '../auth.decorators.js';
import { AuthService } from '../auth.service.js';
import { AccountTypeDto } from '../dto/account-type.dto.js';
import { OAuthRedirectFilter } from './oauth-redirect.filter.js';
import { OAuthRedirects } from './oauth-redirects.js';
import { OAUTH_TTL_SECONDS, OAuthTokens } from './oauth-tokens.js';
import { OAuthService } from './oauth.service.js';
import { safeNext } from './safe-next.js';

export const FLOW_COOKIE = 'oauth_flow';
export const PENDING_COOKIE = 'oauth_pending';

@Public()
@Controller('auth/oauth')
export class OAuthController {
  constructor(
    private readonly oauth: OAuthService,
    private readonly auth: AuthService,
    private readonly tokens: OAuthTokens,
    private readonly cookies: AuthCookies,
    private readonly redirects: OAuthRedirects,
  ) {}

  // ':provider'보다 위에 있어야 'pending'을 provider 이름으로 읽지 않는다.
  @Get('pending')
  async pending(@Req() req: Request) {
    const { provider, email } = await this.requirePending(req);
    return { provider, email };
  }

  @Throttle(STRICT_LIMIT)
  @Post('signup')
  async signup(
    @Req() req: Request,
    @Body() dto: AccountTypeDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const account = await this.requirePending(req);
    const { user, tokens } = await this.auth.signupWithSocial(account, dto);
    this.clear(res, PENDING_COOKIE);
    this.cookies.setSession(res, tokens);
    return user;
  }

  @Throttle(STRICT_LIMIT)
  @UseFilters(OAuthRedirectFilter)
  @Get(':provider')
  async start(
    @Param('provider', new ParseEnumPipe(OAuthProvider))
    provider: OAuthProvider,
    @Query('next') nextParam: unknown,
    @Res() res: Response,
  ) {
    const next = safeNext(nextParam);
    const started = await this.oauth.start(provider, next);
    if (!started) {
      return res.redirect(this.redirects.login(next, 'oauth_unavailable'));
    }
    this.set(res, FLOW_COOKIE, started.flowToken);
    res.redirect(started.url);
  }

  @Throttle(STRICT_LIMIT)
  @UseFilters(OAuthRedirectFilter)
  @Get(':provider/callback')
  async callback(
    @Param('provider') provider: string,
    @Query() query: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const flow = await this.tokens.flow.read(req.cookies?.[FLOW_COOKIE]);
    // 성공하든 실패하든 state는 한 번만 쓴다.
    this.clear(res, FLOW_COOKIE);
    const next = flow?.next ?? null;

    const result = await this.oauth.finish(provider, flow, query);
    if (result.type === 'signup') {
      this.set(res, PENDING_COOKIE, result.pendingToken);
      return res.redirect(this.redirects.signup(next));
    }
    // 예전에 하다 만 가입이 남아 다른 계정으로 이어지지 않게 한다.
    this.clear(res, PENDING_COOKIE);
    if (result.type === 'error') {
      return res.redirect(this.redirects.login(next, result.error));
    }
    this.cookies.setSession(res, result.tokens);
    res.redirect(this.redirects.login(next));
  }

  private async requirePending(req: Request) {
    const account = await this.tokens.pending.read(
      req.cookies?.[PENDING_COOKIE],
    );
    if (!account) {
      throw new UnauthorizedException('시간이 지났어요. 다시 로그인해 주세요.');
    }
    return account;
  }

  // 이 쿠키들은 /auth/oauth 요청에만 실려 간다.
  private set(res: Response, name: string, value: string) {
    res.cookie(name, value, {
      ...this.cookies.options,
      path: '/auth/oauth',
      maxAge: OAUTH_TTL_SECONDS * 1000,
    });
  }

  private clear(res: Response, name: string) {
    res.clearCookie(name, { ...this.cookies.options, path: '/auth/oauth' });
  }
}
