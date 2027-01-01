import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';

export interface Mail {
  /** 같은 메일을 다시 보내도 같은 값이라, 받는 쪽이 중복을 알아볼 수 있다. */
  id: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** SMTP로 메일을 한 통 보낸다. 발송 서비스를 바꿔도 환경 변수만 바꾸면 된다. */
@Injectable()
export class MailSender {
  readonly isEnabled: boolean;
  private readonly transport: Transporter | null;
  private readonly from: string;

  constructor(config: ConfigService) {
    const url = config.get<string>('SMTP_URL');
    this.isEnabled = Boolean(url);
    this.from = config.get<string>('MAIL_FROM') ?? '';
    // 메일 서버가 응답하지 않을 때 기본값(몇 분)보다 빨리 포기한다.
    this.transport = url
      ? createTransport({
          url,
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 20_000,
        })
      : null;
    if (!url) {
      new Logger(MailSender.name).warn(
        'SMTP_URL이 없어 알림 메일과 인증번호를 보내지 않습니다.',
      );
    }
  }

  async send({ id, to, subject, text, html }: Mail) {
    if (!this.transport) throw new Error('SMTP_URL이 없습니다.');
    await this.transport.sendMail({
      from: this.from,
      // 문자열로 넘기면 쉼표가 든 값이 여러 주소로 읽힐 수 있다.
      to: { name: '', address: to },
      subject,
      text,
      html,
      messageId: `<${id}@solvedby>`,
      // 부재중 자동 답장이 오지 않게 한다.
      headers: { 'Auto-Submitted': 'auto-generated' },
    });
  }
}
