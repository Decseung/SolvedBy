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
import { RespondOfferDto } from './dto/respond-offer.dto.js';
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
    @Body() { accept }: RespondOfferDto,
  ) {
    return this.offers.respond(user.id, id, accept);
  }
}
