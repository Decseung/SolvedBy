import { Module } from '@nestjs/common';
import { OffersModule } from '../offers/offers.module.js';
import { SavedCardsController } from './saved-cards.controller.js';
import { SavedCardsService } from './saved-cards.service.js';

@Module({
  imports: [OffersModule],
  controllers: [SavedCardsController],
  providers: [SavedCardsService],
})
export class SavedCardsModule {}
