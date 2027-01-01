import type { IncomingMessage } from 'node:http';
import { ConfigService } from '@nestjs/config';
import { type OnGatewayConnection, WebSocketGateway } from '@nestjs/websockets';
import type { RawData, WebSocket } from 'ws';
import { ACCESS_TTL_SECONDS } from '../auth/auth.constants.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeHub } from './realtime-hub.js';
import { RealtimeTickets } from './realtime-tickets.js';

const TICKET_WAIT_MS = 5_000;
const UNAUTHORIZED = 4401;
const RENEW = 4001;

/**
 * 새 소식을 받기만 하는 연결. 메시지를 보내는 일은 일반 API가 한다.
 * 연결한 뒤 첫 말로 입장권을 받는다. 주소에 적으면 서버 접속 기록에 남는다.
 */
@WebSocketGateway({ path: '/realtime', maxPayload: 4096 })
export class RealtimeGateway implements OnGatewayConnection {
  constructor(
    private readonly hub: RealtimeHub,
    private readonly tickets: RealtimeTickets,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  handleConnection(socket: WebSocket, request: IncomingMessage) {
    socket.on('error', () => socket.terminate());
    if (
      request.headers.origin !== this.config.getOrThrow<string>('WEB_ORIGIN')
    ) {
      socket.close(UNAUTHORIZED);
      return;
    }
    const waiting = setTimeout(
      () => socket.close(UNAUTHORIZED),
      TICKET_WAIT_MS,
    );
    // 로그아웃하거나 정지된 사람의 연결이 계속 남지 않게, 때가 되면 입장권을 새로 받게 한다.
    const renewal = setTimeout(
      () => socket.close(RENEW),
      ACCESS_TTL_SECONDS * 1000,
    );
    socket.once('close', () => {
      clearTimeout(waiting);
      clearTimeout(renewal);
    });
    socket.once('message', (data: RawData) => {
      clearTimeout(waiting);
      void this.enter(socket, (data as Buffer).toString()).catch(() =>
        socket.close(1011),
      );
    });
  }

  private async enter(socket: WebSocket, ticket: string) {
    const userId = await this.tickets.verify(ticket);
    const user =
      userId &&
      (await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, suspendedAt: true },
      }));
    if (!user || user.suspendedAt) return socket.close(UNAUTHORIZED);
    if (socket.readyState !== socket.OPEN) return;
    this.hub.add(user.id, socket);
    // 이 말을 들은 화면은 연결하는 동안 놓친 것을 API로 불러온다.
    socket.send('{"type":"ready"}');
  }
}
