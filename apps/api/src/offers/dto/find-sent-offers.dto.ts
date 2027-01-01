import { IsIn, IsOptional } from 'class-validator';
import { PageDto } from '../../common/page.dto.js';

/** 기업이 나눠 보는 묶음. CLOSED는 거절했거나 답 없이 기한이 지난 오퍼 */
export const SENT_GROUPS = ['ACCEPTED', 'WAITING', 'CLOSED'] as const;
export type SentGroup = (typeof SENT_GROUPS)[number];

export class FindSentOffersDto extends PageDto {
  /** 적지 않으면 모두 */
  @IsOptional()
  @IsIn(SENT_GROUPS)
  group?: SentGroup;
}
