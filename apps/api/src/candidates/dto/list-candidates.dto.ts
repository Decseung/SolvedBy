import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsJobDetail } from '../../common/job-details.js';
import { PageDto } from '../../common/page.dto.js';
import { JobRole } from '../../generated/prisma/enums.js';

export class ListCandidatesDto extends PageDto {
  @IsOptional()
  @IsEnum(JobRole)
  jobRole?: JobRole;

  @IsOptional()
  @IsJobDetail()
  jobDetail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  skill?: string;
}
