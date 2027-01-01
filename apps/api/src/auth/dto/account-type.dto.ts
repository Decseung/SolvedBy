import {
  Equals,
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

  /** 만 14세 미만은 보호자 동의를 받아야 해서 가입을 받지 않는다. 저장하지는 않는다. */
  @Equals(true, { message: '만 14세 이상만 가입할 수 있습니다.' })
  isOver14: true;

  @Equals(true, { message: '이용약관에 동의해야 가입할 수 있습니다.' })
  agreesToTerms: true;
}
