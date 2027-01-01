import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { OAuthRedirects } from './oauth-redirects.js';
import { safeNext } from './safe-next.js';

/**
 * 시작과 콜백은 사람이 주소로 직접 여는 화면이라, 횟수 제한이나 없는 provider 같은 오류도
 * JSON 대신 로그인 화면에서 보여준다.
 */
@Injectable()
@Catch()
export class OAuthRedirectFilter implements ExceptionFilter {
  private readonly logger = new Logger(OAuthRedirectFilter.name);

  constructor(private readonly redirects: OAuthRedirects) {}

  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    if (!(error instanceof HttpException)) {
      // 오류의 글에는 주소나 토큰이 섞일 수 있어서 종류만 남긴다.
      this.logger.error(error instanceof Error ? error.name : 'unknown');
    }
    const next = safeNext(http.getRequest<Request>().query.next);
    http
      .getResponse<Response>()
      .redirect(this.redirects.login(next, 'oauth_failed'));
  }
}
