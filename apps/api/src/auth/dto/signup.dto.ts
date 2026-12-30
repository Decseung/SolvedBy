import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { UserRole } from '../../generated/prisma/enums.js';
import { LoginDto } from './login.dto.js';

export class SignupDto extends LoginDto {
  @MinLength(10)
  declare password: string;

  @IsEnum(UserRole)
  role: UserRole;

  // 기업 회원이거나 값을 보냈을 때만 검사한다.
  @ValidateIf(
    (dto: SignupDto) =>
      dto.role === UserRole.COMPANY || dto.companyName !== undefined,
  )
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  companyName?: string;
}
