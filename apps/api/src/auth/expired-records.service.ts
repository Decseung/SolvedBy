import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { errorCode } from '../mail/error-code.js';
import { PrismaService } from '../prisma/prisma.service.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * 쓸모가 끝난 로그인 기록, 인증번호, 재설정 링크를 한 시간마다 지운다.
 * 여기 적힌 기간은 개인정보 처리방침(apps/web/src/app/privacy)과 같아야 한다.
 */
@Injectable()
export class ExpiredRecordsService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ExpiredRecordsService.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap() {
    const run = () => {
      this.running = this.removeAll().catch((error: unknown) => {
        this.logger.error(`지난 기록을 지우지 못함 (${errorCode(error)})`);
      });
    };
    // 자주 다시 켜는 서버에서도 지워지도록 켜자마자 한 번 지운다.
    run();
    this.timer = setInterval(run, HOUR_MS);
  }

  // DB 연결이 끊기기 전에 지우던 일을 마친다.
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }

  async removeAll(now = new Date()) {
    // 하루에 몇 번 보냈는지 세는 데 쓰므로 만료된 뒤에도 하루는 남긴다.
    const dayAgo = { createdAt: { lt: new Date(now.getTime() - DAY_MS) } };
    await this.prisma.emailCode.deleteMany({ where: dayAgo });
    await this.prisma.passwordReset.deleteMany({ where: dayAgo });
    // 끊긴 토큰도 만료될 때까지는 남겨야 훔친 토큰이 다시 쓰이는 것을 알아챈다.
    await this.prisma.refreshToken.deleteMany({
      where: { expiresAt: { lte: now } },
    });
  }
}
