import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { CandidatesModule } from './candidates/candidates.module.js';
import { CardReportsModule } from './card-reports/card-reports.module.js';
import { ChatsModule } from './chats/chats.module.js';
import { CompanyModule } from './company/company.module.js';
import { CompanyVerificationModule } from './company-verification/company-verification.module.js';
import { validateEnv } from './config/validate-env.js';
import { MailModule } from './mail/mail.module.js';
import { ModerationModule } from './moderation/moderation.module.js';
import { JobPreferenceModule } from './job-preference/job-preference.module.js';
import { MyCardModule } from './my-card/my-card.module.js';
import { OfferReportsModule } from './offer-reports/offer-reports.module.js';
import { OffersModule } from './offers/offers.module.js';
import { PhotosModule } from './photos/photos.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { SavedCardsModule } from './saved-cards/saved-cards.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot([{ limit: 120, ttl: 60_000 }]),
    PrismaModule,
    AuthModule,
    CandidatesModule,
    JobPreferenceModule,
    MyCardModule,
    PhotosModule,
    CompanyModule,
    CompanyVerificationModule,
    OffersModule,
    OfferReportsModule,
    ChatsModule,
    CardReportsModule,
    ModerationModule,
    SavedCardsModule,
    MailModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
