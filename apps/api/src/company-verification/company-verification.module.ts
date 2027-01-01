import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import {
  AdminVerificationsController,
  CompanyVerificationController,
} from './company-verification.controller.js';
import { CompanyVerificationService } from './company-verification.service.js';
import { TaxOfficeClient } from './tax-office-client.js';

@Module({
  imports: [MailModule],
  controllers: [CompanyVerificationController, AdminVerificationsController],
  providers: [CompanyVerificationService, TaxOfficeClient],
  exports: [CompanyVerificationService],
})
export class CompanyVerificationModule {}
