import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { PageDto } from '../common/page.dto.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CardStatesDto } from './dto/card-states.dto.js';
import { SavedCardsService } from './saved-cards.service.js';

/** 기업이 카드를 저장하고, 카드마다 저장과 오퍼 상태를 본다. */
@Roles(UserRole.COMPANY)
@Controller('me/company')
export class SavedCardsController {
  constructor(private readonly savedCards: SavedCardsService) {}

  @Get('saved-cards')
  findAll(@CurrentUser() user: AuthUser, @Query() page: PageDto) {
    return this.savedCards.findAll(user.id, page);
  }

  @HttpCode(204)
  @Put('saved-cards/:candidateId')
  save(
    @CurrentUser() user: AuthUser,
    @Param('candidateId', ParseUUIDPipe) candidateId: string,
  ) {
    return this.savedCards.save(user.id, candidateId);
  }

  @HttpCode(204)
  @Delete('saved-cards/:candidateId')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('candidateId', ParseUUIDPipe) candidateId: string,
  ) {
    return this.savedCards.remove(user.id, candidateId);
  }

  @Get('card-states')
  findStates(@CurrentUser() user: AuthUser, @Query() { ids }: CardStatesDto) {
    return this.savedCards.findStates(user.id, ids);
  }
}
