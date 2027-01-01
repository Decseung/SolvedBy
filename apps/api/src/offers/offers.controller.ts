import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { PageDto } from '../common/page.dto.js';
import { UserRole } from '../generated/prisma/enums.js';
import { FindSentOffersDto } from './dto/find-sent-offers.dto.js';
import { OpenPreferenceDto, RespondOfferDto } from './dto/respond-offer.dto.js';
import { SendOfferDto } from './dto/send-offer.dto.js';
import { OffersService } from './offers.service.js';

@Controller('offers')
export class OffersController {
  constructor(private readonly offers: OffersService) {}

  @Roles(UserRole.COMPANY)
  @Post()
  send(@CurrentUser() user: AuthUser, @Body() dto: SendOfferDto) {
    return this.offers.send(user.id, dto);
  }

  @Roles(UserRole.COMPANY)
  @Get('sent')
  findSent(@CurrentUser() user: AuthUser, @Query() query: FindSentOffersDto) {
    return this.offers.findSent(user.id, query);
  }

  @Roles(UserRole.CANDIDATE)
  @Get('received')
  findReceived(@CurrentUser() user: AuthUser, @Query() page: PageDto) {
    return this.offers.findReceived(user.id, page);
  }

  @Roles(UserRole.CANDIDATE)
  @Put(':id/response')
  respond(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RespondOfferDto,
  ) {
    return this.offers.respond(user.id, id, dto);
  }

  /** 수락한 오퍼의 기업에 희망 조건을 열거나 닫는다. */
  @Roles(UserRole.CANDIDATE)
  @Put(':id/preference')
  openPreference(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { isOpen }: OpenPreferenceDto,
  ) {
    return this.offers.openPreference(user.id, id, isOpen);
  }
}
