import { IsEmail, Matches, MaxLength } from 'class-validator';
import { NormalizeEmail } from '../../../common/email.js';
import { Trim } from '../../../common/trim.decorator.js';

export class SendEmailCodeDto {
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class VerifyEmailCodeDto extends SendEmailCodeDto {
  @Trim()
  @Matches(/^[0-9]{6}$/, { message: '인증번호는 숫자 6자리입니다.' })
  code: string;
}
