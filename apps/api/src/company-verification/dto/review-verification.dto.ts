import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';
import { PageDto } from '../../common/page.dto.js';
import { Trim } from '../../common/trim.decorator.js';
import { VerificationStatus } from '../../generated/prisma/enums.js';

export class FindVerificationsDto extends PageDto {
  @IsEnum(VerificationStatus)
  status: VerificationStatus = VerificationStatus.PENDING;
}

export class ReviewVerificationDto {
  @IsBoolean()
  approve: boolean;

  /** 돌려보내는 이유. 기업에 그대로 보여준다. */
  @ValidateIf((dto: ReviewVerificationDto) => !dto.approve)
  @Trim()
  @IsString()
  @Length(1, 200)
  reason?: string;

  /** 운영자가 보고 있던 신청의 시각. 그사이 내용이 바뀌었으면 처리하지 않는다. */
  @IsDateString({ strict: true })
  submittedAt: string;
}
