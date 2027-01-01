import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { NormalizeEmail } from '../../../common/email.js';

export class RequestPasswordResetDto {
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class ResetPasswordDto {
  @IsString()
  @MaxLength(100)
  token: string;

  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password: string;
}
