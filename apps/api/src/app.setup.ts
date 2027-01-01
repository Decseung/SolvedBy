import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { WsAdapter } from '@nestjs/platform-ws';
import cookieParser from 'cookie-parser';

// 실제 서버와 테스트가 같은 설정을 쓰도록 한곳에 모은다.
export function setupApp(app: INestApplication) {
  app.enableCors({
    origin: app.get(ConfigService).getOrThrow<string>('WEB_ORIGIN'),
    credentials: true,
  });
  // 화면 서버를 거치면 모든 요청이 그 서버의 IP로 보여 횟수 제한을 함께 쓰게 된다.
  // 믿는 프록시가 보낸 X-Forwarded-For만 읽어야 아무나 IP를 속일 수 없다.
  (app as NestExpressApplication).set(
    'trust proxy',
    app.get(ConfigService).get<string>('TRUST_PROXY') || 'loopback',
  );
  app.useWebSocketAdapter(new WsAdapter(app));
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.enableShutdownHooks();
}
