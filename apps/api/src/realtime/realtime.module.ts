import { Module } from '@nestjs/common';
import { RealtimeHub } from './realtime-hub.js';
import { RealtimeTickets } from './realtime-tickets.js';
import { RealtimeController } from './realtime.controller.js';
import { RealtimeGateway } from './realtime.gateway.js';

@Module({
  controllers: [RealtimeController],
  providers: [RealtimeHub, RealtimeTickets, RealtimeGateway],
  exports: [RealtimeHub],
})
export class RealtimeModule {}
