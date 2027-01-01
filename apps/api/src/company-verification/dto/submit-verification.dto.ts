import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { NormalizeEmail } from '../../common/email.js';
import { Trim } from '../../common/trim.decorator.js';
import { IsBusinessNumber } from '../business-number.js';

export class SubmitVerificationDto {
  // 123-45-67890처럼 적어도 받는다.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[\s-]/g, '') : value,
  )
  @IsBusinessNumber()
  businessNumber: string;

  /** 사업자등록증에 적힌 상호 */
  @Trim()
  @IsString()
  @Length(1, 100)
  officialName: string;

  @Trim()
  @IsString()
  @Length(1, 50)
  representative: string;

  /** 개업일. 2020-01-31 */
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  openedOn: string;

  @NormalizeEmail()
  @IsEmail()
  @MaxLength(254)
  workEmail: string;
}
