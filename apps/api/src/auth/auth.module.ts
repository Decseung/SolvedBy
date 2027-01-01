import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import type { NextFunction, Request, Response } from 'express';
import { AccountController } from './account/account.controller.js';
import { AccountService } from './account/account.service.js';
import { AuthCookies } from './auth-cookies.js';
import { ACCESS_TTL_SECONDS } from './auth.constants.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { MailModule } from '../mail/mail.module.js';
import { EmailCodesController } from './email-codes/email-codes.controller.js';
import { EmailCodesService } from './email-codes/email-codes.service.js';
import { ExpiredRecordsService } from './expired-records.service.js';
import { OAuthClient } from './oauth/oauth-client.js';
import { OAUTH_PROVIDERS, oauthProviders } from './oauth/oauth-providers.js';
import { OAuthRedirects } from './oauth/oauth-redirects.js';
import { OAuthTokens } from './oauth/oauth-tokens.js';
import { OAuthController } from './oauth/oauth.controller.js';
import { OAuthService } from './oauth/oauth.service.js';
import { PasswordResetsController } from './password-resets/password-resets.controller.js';
import { PasswordResetsService } from './password-resets/password-resets.service.js';
import { RolesGuard } from './roles.guard.js';

@Module({
  imports: [
    MailModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { algorithm: 'HS256', expiresIn: ACCESS_TTL_SECONDS },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [
    AuthController,
    AccountController,
    EmailCodesController,
    PasswordResetsController,
    OAuthController,
  ],
  // 모든 API는 기본적으로 로그인이 필요하고, @Public()을 붙인 곳만 열린다.
  // 적은 순서대로 실행된다: 누구인지 확인한 다음 역할을 검사한다.
  providers: [
    AuthService,
    AccountService,
    AuthCookies,
    EmailCodesService,
    PasswordResetsService,
    ExpiredRecordsService,
    OAuthService,
    OAuthClient,
    OAuthTokens,
    OAuthRedirects,
    { provide: OAUTH_PROVIDERS, useValue: oauthProviders },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule implements NestModule {
  // 횟수 제한에 걸린 응답까지 포함하려고 가드보다 먼저 실행되는 미들웨어를 쓴다.
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply((_req: Request, res: Response, next: NextFunction) => {
        res.setHeader('Cache-Control', 'no-store');
        // 콜백 주소의 code가 다음 화면에 Referer로 넘어가지 않게 한다.
        res.setHeader('Referrer-Policy', 'no-referrer');
        next();
      })
      .forRoutes(OAuthController);
  }
}
