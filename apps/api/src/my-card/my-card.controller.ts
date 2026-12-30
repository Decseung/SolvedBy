import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { UserRole } from '../generated/prisma/enums.js';
import { SaveCardDto } from './dto/save-card.dto.js';
import { SaveCaseDto } from './dto/save-case.dto.js';
import { SetPublicationDto } from './dto/set-publication.dto.js';
import { MyCardService } from './my-card.service.js';

// 주소에 카드 번호를 받지 않는다. 항상 로그인한 사람의 카드만 다룬다.
@Roles(UserRole.CANDIDATE)
@Controller('me/card')
export class MyCardController {
  constructor(private readonly myCard: MyCardService) {}

  @Get()
  find(@CurrentUser() user: AuthUser) {
    return this.myCard.find(user.id);
  }

  @Put()
  save(@CurrentUser() user: AuthUser, @Body() dto: SaveCardDto) {
    return this.myCard.save(user.id, dto);
  }

  @Put('publication')
  setPublication(
    @CurrentUser() user: AuthUser,
    @Body() dto: SetPublicationDto,
  ) {
    return this.myCard.setPublication(user.id, dto.isPublished);
  }

  @Post('cases')
  addCase(@CurrentUser() user: AuthUser, @Body() dto: SaveCaseDto) {
    return this.myCard.addCase(user.id, dto);
  }

  @Put('cases/:id')
  updateCase(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveCaseDto,
  ) {
    return this.myCard.updateCase(user.id, id, dto);
  }

  @Delete('cases/:id')
  removeCase(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.myCard.removeCase(user.id, id);
  }
}
