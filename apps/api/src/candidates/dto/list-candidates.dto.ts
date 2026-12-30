import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { JobRole } from '../../generated/prisma/enums.js';

export class ListCandidatesDto {
  @IsOptional()
  @IsEnum(JobRole)
  jobRole?: JobRole;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  skill?: string;

  // 주소의 값은 모두 문자열이라 숫자로 바꾼 뒤 검사한다.
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize: number = 12;
}
