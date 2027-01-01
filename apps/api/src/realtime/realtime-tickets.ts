import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

const TTL_SECONDS = 30;

/**
 * 실시간 연결에 쓰는 짧은 입장권. 화면과 API의 주소가 달라도 로그인 쿠키 없이 누구인지 알 수 있다.
 * 비밀 값을 다르게 써서 로그인 토큰과 서로 바꿔 쓸 수 없다.
 */
@Injectable()
export class RealtimeTickets {
  private readonly secret: string;
  readonly url: string;

  constructor(config: ConfigService) {
    this.secret = `realtime:${config.getOrThrow<string>('JWT_SECRET')}`;
    this.url =
      config.get<string>('REALTIME_URL') ||
      `ws://localhost:${config.get<string>('PORT') || 4000}/realtime`;
  }

  private readonly jwt = new JwtService();

  issue(userId: string) {
    return this.jwt.signAsync(
      { sub: userId },
      { secret: this.secret, algorithm: 'HS256', expiresIn: TTL_SECONDS },
    );
  }

  /** 틀렸거나 지난 입장권이면 null */
  async verify(ticket: string) {
    try {
      const { sub } = await this.jwt.verifyAsync<{ sub: string }>(ticket, {
        secret: this.secret,
        algorithms: ['HS256'],
      });
      return sub;
    } catch {
      return null;
    }
  }
}
