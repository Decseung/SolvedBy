import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import { AdminOnly } from '../auth/auth.decorators.js';
import { FindModeratedDto, ReasonDto } from './dto/moderation.dto.js';
import { ModerationService } from './moderation.service.js';

const Id = () => Param('id', ParseUUIDPipe);

/** PUT은 조치하고, DELETE는 그 조치를 푼다. */
@AdminOnly()
@Controller('admin')
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get('moderation')
  findAll(@Query() query: FindModeratedDto) {
    return this.moderation.findAll(query);
  }

  @HttpCode(204)
  @Put('cards/:id/removal')
  removeCard(@Id() id: string, @Body() { reason }: ReasonDto) {
    return this.moderation.removeCard(id, reason);
  }

  @HttpCode(204)
  @Delete('cards/:id/removal')
  restoreCard(@Id() id: string) {
    return this.moderation.restoreCard(id);
  }

  /** 카드를 내리면서 주인의 계정도 정지한다. 공개 카드에는 계정 번호가 없어서 카드 번호로 받는다. */
  @HttpCode(204)
  @Put('cards/:id/suspension')
  suspendOwner(@Id() id: string, @Body() { reason }: ReasonDto) {
    return this.moderation.removeCard(id, reason, true);
  }

  @HttpCode(204)
  @Put('offers/:id/removal')
  removeOffer(@Id() id: string, @Body() { reason }: ReasonDto) {
    return this.moderation.removeOffer(id, reason);
  }

  @HttpCode(204)
  @Delete('offers/:id/removal')
  restoreOffer(@Id() id: string) {
    return this.moderation.restoreOffer(id);
  }

  @HttpCode(204)
  @Put('accounts/:id/suspension')
  suspend(@Id() id: string, @Body() { reason }: ReasonDto) {
    return this.moderation.suspendAccount(id, reason);
  }

  @HttpCode(204)
  @Delete('accounts/:id/suspension')
  unsuspend(@Id() id: string) {
    return this.moderation.unsuspendAccount(id);
  }
}
