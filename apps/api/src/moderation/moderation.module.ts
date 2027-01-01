import { Module } from '@nestjs/common';
import { CompanyVerificationModule } from '../company-verification/company-verification.module.js';
import { MailModule } from '../mail/mail.module.js';
import { ModerationController } from './moderation.controller.js';
import { ModerationService } from './moderation.service.js';

@Module({
  imports: [CompanyVerificationModule, MailModule],
  controllers: [ModerationController],
  providers: [ModerationService],
  exports: [ModerationService],
})
export class ModerationModule {}
