import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { ChatMailsService } from './chat-mails.service.js';
import { ChatsController } from './chats.controller.js';
import { ChatsService } from './chats.service.js';
import { CoffeeChatMailsService } from './coffee-chat-mails.service.js';
import { CoffeeChatsService } from './coffee-chats.service.js';

@Module({
  imports: [MailModule, RealtimeModule],
  controllers: [ChatsController],
  providers: [
    ChatsService,
    CoffeeChatsService,
    ChatMailsService,
    CoffeeChatMailsService,
  ],
})
export class ChatsModule {}
