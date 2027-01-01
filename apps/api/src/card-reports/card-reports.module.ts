import { Module } from '@nestjs/common';
import { ModerationModule } from '../moderation/moderation.module.js';
import {
  AdminCardReportsController,
  CardReportsController,
} from './card-reports.controller.js';
import { CardReportsService } from './card-reports.service.js';

@Module({
  imports: [ModerationModule],
  controllers: [CardReportsController, AdminCardReportsController],
  providers: [CardReportsService],
})
export class CardReportsModule {}
