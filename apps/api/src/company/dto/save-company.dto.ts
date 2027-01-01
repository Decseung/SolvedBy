import {
  IsOptional,
  IsString,
  IsUrl,
  Length,
  MaxLength,
} from 'class-validator';
import { Trim } from '../../common/trim.decorator.js';

export class SaveCompanyDto {
  @Trim()
  @IsString()
  @Length(1, 100)
  name: string;

  @Trim()
  @IsString()
  @Length(10, 300)
  intro: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 50)
  location?: string | null;

  // javascript: 같은 주소가 화면의 링크로 들어가지 못하게 웹 주소만 받는다.
  @IsOptional()
  @Trim()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(300)
  website?: string | null;
}
