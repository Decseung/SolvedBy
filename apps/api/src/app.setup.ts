import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';

// 실제 서버와 테스트가 같은 설정을 쓰도록 한곳에 모은다.
export function setupApp(app: INestApplication) {
  app.enableCors({
    origin: app.get(ConfigService).getOrThrow<string>('WEB_ORIGIN'),
    credentials: true,
  });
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
