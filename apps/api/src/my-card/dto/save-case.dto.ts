import {
  IsOptional,
  IsString,
  IsUrl,
  Length,
  MaxLength,
} from 'class-validator';
import { Trim } from '../../common/trim.decorator.js';

export class SaveCaseDto {
  @Trim()
  @IsString()
  @Length(1, 80)
  title: string;

  @Trim()
  @IsString()
  @Length(1, 1000)
  problem: string;

  @Trim()
  @IsString()
  @Length(1, 1000)
  decision: string;

  @Trim()
  @IsString()
  @Length(1, 1000)
  result: string;

  @Trim()
  @IsString()
  @Length(1, 500)
  myRole: string;

  // javascript: 같은 주소가 화면의 링크로 들어가지 못하게 웹 주소만 받는다.
  @IsOptional()
  @Trim()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  evidenceUrl?: string;
}
