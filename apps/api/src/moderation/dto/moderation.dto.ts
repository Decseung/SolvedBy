import { IsIn, IsString, Length } from 'class-validator';
import { PageDto } from '../../common/page.dto.js';
import { Trim } from '../../common/trim.decorator.js';

export class ReasonDto {
  /** 조치를 받는 회원에게 그대로 보여준다. */
  @Trim()
  @IsString({ message: '이유를 적어 주세요.' })
  @Length(1, 200, { message: '이유를 200자까지 적어 주세요.' })
  reason: string;
}

export const MODERATION_KINDS = ['CARD', 'OFFER', 'ACCOUNT'] as const;
export type ModerationKind = (typeof MODERATION_KINDS)[number];

export class FindModeratedDto extends PageDto {
  @IsIn(MODERATION_KINDS)
  kind: ModerationKind = 'CARD';
}
