import { Module } from '@nestjs/common';
import { MailSender } from './mail-sender.js';
import { OfferMailsService } from './offer-mails.service.js';

@Module({
  providers: [MailSender, OfferMailsService],
  exports: [MailSender],
})
export class MailModule {}
