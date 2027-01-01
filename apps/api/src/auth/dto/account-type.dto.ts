import {
  IsEnum,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Trim } from '../../common/trim.decorator.js';
import { UserRole } from '../../generated/prisma/enums.js';

/** 이메일로 가입하든 소셜 계정으로 가입하든 똑같이 정해야 하는 값 */
export class AccountTypeDto {
  @IsEnum(UserRole)
  role: UserRole;

  // 기업 회원이거나 값을 보냈을 때만 검사한다.
  @ValidateIf(
    (dto: AccountTypeDto) =>
      dto.role === UserRole.COMPANY || dto.companyName !== undefined,
  )
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  companyName?: string;
}
