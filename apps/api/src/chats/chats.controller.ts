import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { PageDto } from '../common/page.dto.js';
import {
  CloseChatDto,
  FindMessagesDto,
  ReadMessagesDto,
  SendMessageDto,
} from './chat.dto.js';
import { ChatsService } from './chats.service.js';
import {
  AnswerCoffeeChatDto,
  RequestCoffeeChatDto,
} from './coffee-chat.dto.js';
import { CoffeeChatsService } from './coffee-chats.service.js';

/** 오퍼마다 대화가 하나 있어서 대화 번호는 오퍼 번호와 같다. */
@Controller('chats')
export class ChatsController {
  constructor(
    private readonly chats: ChatsService,
    private readonly coffeeChats: CoffeeChatsService,
  ) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() page: PageDto) {
    return this.chats.findAll(user, page);
  }

  @Get('unread')
  countUnread(@CurrentUser() user: AuthUser) {
    return this.chats.countUnread(user);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.chats.findOne(user, id);
  }

  @Get(':id/messages')
  findMessages(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: FindMessagesDto,
  ) {
    return this.chats.findMessages(user, id, query);
  }

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post(':id/messages')
  send(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.chats.send(user, id, dto);
  }

  @HttpCode(204)
  @Put(':id/read')
  async read(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { number }: ReadMessagesDto,
  ) {
    await this.chats.read(user, id, number);
  }

  @Put(':id/closed')
  close(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { isClosed }: CloseChatDto,
  ) {
    return this.chats.close(user, id, isClosed);
  }

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post(':id/coffee-chats')
  requestCoffeeChat(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestCoffeeChatDto,
  ) {
    return this.coffeeChats.request(user, id, dto);
  }

  @Put(':id/coffee-chats/:coffeeChatId')
  answerCoffeeChat(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('coffeeChatId', ParseUUIDPipe) coffeeChatId: string,
    @Body() dto: AnswerCoffeeChatDto,
  ) {
    return this.coffeeChats.answer(user, id, coffeeChatId, dto);
  }
}
