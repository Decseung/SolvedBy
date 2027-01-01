import { Controller, Post } from '@nestjs/common';
import { CurrentUser } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { RealtimeTickets } from './realtime-tickets.js';

@Controller('realtime')
export class RealtimeController {
  constructor(private readonly tickets: RealtimeTickets) {}

  @Post('ticket')
  async issue(@CurrentUser() user: AuthUser) {
    return {
      url: this.tickets.url,
      ticket: await this.tickets.issue(user.id),
    };
  }
}
