import {
  IsDateString,
  IsEnum,
  IsIn,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';
import { PageDto } from '../../common/page.dto.js';
import { Trim } from '../../common/trim.decorator.js';
import { ReportReason, ReportStatus } from '../../generated/prisma/enums.js';

export class ReportOfferDto {
  @IsEnum(ReportReason)
  reason: ReportReason;

  /** '다른 문제'는 내용이 없으면 무엇이 문제인지 알 수 없어서 꼭 적게 한다. */
  @ValidateIf(
    ({ reason, detail }: ReportOfferDto) =>
      reason === ReportReason.OTHER || detail !== undefined,
  )
  @Trim()
  @IsString({ message: '어떤 일이 있었는지 적어 주세요.' })
  @Length(1, 500, { message: '어떤 일이 있었는지 500자까지 적어 주세요.' })
  detail?: string;
}

export class FindReportsDto extends PageDto {
  @IsEnum(ReportStatus)
  status: ReportStatus = ReportStatus.OPEN;
}

/** REVOKE는 기업 확인 취소, SUSPEND는 오퍼를 내리고 계정까지 정지 */
export const REPORT_ACTIONS = ['REMOVE_OFFER', 'REVOKE', 'SUSPEND'] as const;

export class ReviewReportDto {
  @IsIn([ReportStatus.RESOLVED, ReportStatus.DISMISSED])
  status: 'RESOLVED' | 'DISMISSED';

  /** 없으면 아무 조치 없이 신고만 닫는다. */
  @ValidateIf((dto: ReviewReportDto) => dto.action !== undefined)
  @IsIn(REPORT_ACTIONS)
  action?: (typeof REPORT_ACTIONS)[number];

  /** 조치하는 이유. 기업에 그대로 보여준다. */
  @ValidateIf(
    (dto: ReviewReportDto) =>
      dto.action !== undefined || dto.reason !== undefined,
  )
  @Trim()
  @IsString()
  @Length(1, 200)
  reason?: string;

  /** 운영자가 보고 있던 신고의 시각. 그사이 다시 신고했으면 처리하지 않는다. */
  @IsDateString({ strict: true })
  reportedAt: string;
}
