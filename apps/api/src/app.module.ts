import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { CandidatesModule } from './candidates/candidates.module.js';
import { CompanyModule } from './company/company.module.js';
import { CompanyVerificationModule } from './company-verification/company-verification.module.js';
import { validateEnv } from './config/validate-env.js';
import { MailModule } from './mail/mail.module.js';
import { MyCardModule } from './my-card/my-card.module.js';
import { OfferReportsModule } from './offer-reports/offer-reports.module.js';
import { OffersModule } from './offers/offers.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot([{ limit: 120, ttl: 60_000 }]),
    PrismaModule,
    AuthModule,
    CandidatesModule,
    MyCardModule,
    CompanyModule,
    CompanyVerificationModule,
    OffersModule,
    OfferReportsModule,
    MailModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
