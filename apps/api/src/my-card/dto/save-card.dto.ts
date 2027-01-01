import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';
import { NormalizeEmail } from '../../common/email.js';
import { IsJobDetail } from '../../common/job-details.js';
import { Trim } from '../../common/trim.decorator.js';
import { JobRole } from '../../generated/prisma/enums.js';

export class SaveCardDto {
  @Trim()
  @IsString()
  @Length(1, 30)
  displayName: string;

  @IsEnum(JobRole)
  jobRole: JobRole;

  @IsOptional()
  @IsJobDetail()
  jobDetail?: string | null;

  @Trim()
  @IsString()
  @Length(1, 80)
  headline: string;

  @Trim()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsString({ each: true })
  @Length(1, 50, { each: true })
  skills: string[];

  @NormalizeEmail()
  @IsEmail()
  @MaxLength(254)
  contactEmail: string;
}
