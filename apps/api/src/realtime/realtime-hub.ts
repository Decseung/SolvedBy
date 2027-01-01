import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { WebSocket } from 'ws';
import type { UserRole } from '../generated/prisma/enums.js';

export interface ChatMessageView {
  number: number;
  sender: UserRole;
  text: string;
  clientId: string;
  createdAt: Date;
}

/** 서버가 화면으로 보내는 소식. 웹의 lib/chat.ts와 같아야 한다. */
export type RealtimeEvent =
  | { type: 'message'; chatId: string; message: ChatMessageView }
  | { type: 'read'; chatId: string; reader: UserRole; number: number }
  /** 오퍼에 답했거나 대화를 끝내서 상태를 다시 읽어야 한다 */
  | { type: 'changed'; chatId: string };

const PING_MS = 25_000;
const MAX_PER_USER = 10;

/**
 * 지금 연결된 화면을 회원별로 기억하고 소식을 보낸다.
 * 이 서버에 연결된 화면만 안다. 서버를 여러 대로 늘리면 서버끼리 소식을 전하는 길을 여기에 붙인다.
 */
@Injectable()
export class RealtimeHub implements OnModuleDestroy {
  private readonly sockets = new Map<string, Set<WebSocket>>();
  private readonly answered = new WeakSet<WebSocket>();
  private readonly timer = setInterval(() => this.ping(), PING_MS).unref();

  add(userId: string, socket: WebSocket) {
    const mine = this.sockets.get(userId) ?? new Set();
    this.sockets.set(userId, mine);
    mine.add(socket);
    this.answered.add(socket);
    socket.on('pong', () => this.answered.add(socket));
    socket.on('close', () => {
      mine.delete(socket);
      if (mine.size === 0 && this.sockets.get(userId) === mine) {
        this.sockets.delete(userId);
      }
    });
    // 한 사람이 연결을 끝없이 늘리지 못하게 가장 오래된 것부터 끊는다.
    if (mine.size > MAX_PER_USER) {
      const [oldest] = mine;
      mine.delete(oldest);
      oldest.close(4008);
    }
  }

  send(userIds: string[], event: RealtimeEvent) {
    const data = JSON.stringify(event);
    for (const userId of userIds) {
      for (const socket of this.sockets.get(userId) ?? []) {
        if (socket.readyState === WebSocket.OPEN) socket.send(data);
      }
    }
  }

  /** 말없이 끊긴 연결을 정리하고, 화면도 연결이 살아 있는지 알 수 있게 한다. */
  private ping() {
    for (const mine of this.sockets.values()) {
      for (const socket of mine) {
        if (!this.answered.delete(socket)) {
          socket.terminate();
          continue;
        }
        socket.ping();
        socket.send('{"type":"ping"}');
      }
    }
  }

  onModuleDestroy() {
    clearInterval(this.timer);
    for (const mine of this.sockets.values()) {
      for (const socket of mine) socket.terminate();
    }
  }
}
