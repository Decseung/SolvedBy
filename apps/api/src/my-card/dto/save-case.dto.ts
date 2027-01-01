import { IsObject, IsString, Length } from 'class-validator';
import { Trim } from '../../common/trim.decorator.js';

export class SaveCaseDto {
  @Trim()
  @IsString()
  @Length(1, 80)
  title: string;

  /** 에디터가 만든 글. 자세한 검사는 parseCaseBody가 한다. */
  @IsObject()
  body: Record<string, unknown>;
}
