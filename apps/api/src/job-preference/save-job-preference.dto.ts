import {
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { REGIONS } from '../common/regions.js';
import { Trim } from '../common/trim.decorator.js';
import { EmploymentType, SalaryPeriod } from '../generated/prisma/enums.js';

/** 모두 선택이다. 전부 비우면 희망 조건을 지운다. */
export class SaveJobPreferenceDto {
  @IsArray()
  @ArrayUnique()
  @IsEnum(EmploymentType, { each: true })
  employmentTypes: EmploymentType[];

  @IsArray()
  @ArrayUnique()
  @IsIn(REGIONS, { each: true })
  regions: string[];

  /** salaryMin과 함께 적거나 함께 비운다. */
  @IsOptional()
  @IsEnum(SalaryPeriod)
  salaryPeriod?: SalaryPeriod | null;

  /** 원 단위 */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  salaryMin?: number | null;

  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  startFrom?: string | null;
}
