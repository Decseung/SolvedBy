import { Module } from '@nestjs/common';
import { AdminMailsService } from './admin-mails.service.js';
import { MailSender } from './mail-sender.js';
import { OfferMailsService } from './offer-mails.service.js';

@Module({
  providers: [MailSender, OfferMailsService, AdminMailsService],
  exports: [MailSender],
})
export class MailModule {}
