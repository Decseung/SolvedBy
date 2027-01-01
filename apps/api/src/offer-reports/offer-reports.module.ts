import { Module } from '@nestjs/common';
import { CompanyVerificationModule } from '../company-verification/company-verification.module.js';
import {
  AdminReportsController,
  OfferReportsController,
} from './offer-reports.controller.js';
import { OfferReportsService } from './offer-reports.service.js';

@Module({
  imports: [CompanyVerificationModule],
  controllers: [OfferReportsController, AdminReportsController],
  providers: [OfferReportsService],
})
export class OfferReportsModule {}
