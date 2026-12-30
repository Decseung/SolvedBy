import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PageDto } from '../../common/page.dto.js';
import { JobRole } from '../../generated/prisma/enums.js';

export class ListCandidatesDto extends PageDto {
  @IsOptional()
  @IsEnum(JobRole)
  jobRole?: JobRole;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  skill?: string;
}
