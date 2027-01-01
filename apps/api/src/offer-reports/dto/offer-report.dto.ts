import { IsEnum, IsIn, ValidateIf } from 'class-validator';
import { ReportDto, ReviewDto } from '../../common/report.dto.js';
import { ReportReason } from '../../generated/prisma/enums.js';

export class ReportOfferDto extends ReportDto {
  @IsEnum(ReportReason)
  reason: ReportReason;
}

/** REVOKE는 기업 확인 취소, SUSPEND는 오퍼를 내리고 계정까지 정지 */
export const REPORT_ACTIONS = ['REMOVE_OFFER', 'REVOKE', 'SUSPEND'] as const;

export class ReviewReportDto extends ReviewDto {
  @ValidateIf((dto: ReviewReportDto) => dto.action !== undefined)
  @IsIn(REPORT_ACTIONS)
  action?: (typeof REPORT_ACTIONS)[number];
}
