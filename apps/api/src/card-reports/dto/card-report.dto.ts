import { IsEnum, IsIn, ValidateIf } from 'class-validator';
import { ReportDto, ReviewDto } from '../../common/report.dto.js';
import { CardReportReason } from '../../generated/prisma/enums.js';

export class ReportCardDto extends ReportDto {
  @IsEnum(CardReportReason)
  reason: CardReportReason;
}

/** SUSPEND는 카드를 내리고 주인의 계정까지 정지 */
export const CARD_REPORT_ACTIONS = ['REMOVE_CARD', 'SUSPEND'] as const;

export class ReviewCardReportDto extends ReviewDto {
  @ValidateIf((dto: ReviewCardReportDto) => dto.action !== undefined)
  @IsIn(CARD_REPORT_ACTIONS)
  action?: (typeof CARD_REPORT_ACTIONS)[number];
}
