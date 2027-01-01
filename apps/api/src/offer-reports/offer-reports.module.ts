import { Module } from '@nestjs/common';
import { CompanyVerificationModule } from '../company-verification/company-verification.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import {
  AdminReportsController,
  OfferReportsController,
} from './offer-reports.controller.js';
import { OfferReportsService } from './offer-reports.service.js';

@Module({
  imports: [CompanyVerificationModule, ModerationModule],
  controllers: [OfferReportsController, AdminReportsController],
  providers: [OfferReportsService],
})
export class OfferReportsModule {}
