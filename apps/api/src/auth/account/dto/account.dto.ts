import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @MaxLength(128)
  currentPassword: string;

  @IsString()
  @MinLength(10)
  @MaxLength(128)
  newPassword: string;
}

export class DeleteAccountDto {
  /** 비밀번호가 없는 소셜 계정은 보내지 않는다. */
  @IsOptional()
  @IsString()
  @MaxLength(128)
  password?: string;
}
