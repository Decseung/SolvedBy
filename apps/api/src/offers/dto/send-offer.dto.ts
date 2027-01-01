import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';
import { Trim } from '../../common/trim.decorator.js';
import { EmploymentType, SalaryPeriod } from '../../generated/prisma/enums.js';

const MAX_SALARY = 1_000_000_000;

export class SendOfferDto {
  @IsUUID()
  candidateId: string;

  @Trim()
  @IsString()
  @Length(1, 80)
  position: string;

  @Trim()
  @IsString()
  @Length(10, 2000)
  message: string;

  @IsEnum(EmploymentType)
  employmentType: EmploymentType;

  @Trim()
  @IsString()
  @Length(1, 50)
  workplace: string;

  @IsEnum(SalaryPeriod)
  salaryPeriod: SalaryPeriod;

  /** 원 단위 */
  @IsInt()
  @Min(1)
  @Max(MAX_SALARY)
  salaryMin: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_SALARY)
  salaryMax?: number | null;

  /** 들어오면 처음 맡을 일 */
  @Trim()
  @IsString()
  @Length(10, 1000)
  firstTasks: string;

  /** 누가 어떻게 알려주는지 */
  @Trim()
  @IsString()
  @Length(10, 1000)
  onboarding: string;

  /** 수락한 뒤의 진행 */
  @Trim()
  @IsString()
  @Length(10, 1000)
  nextSteps: string;

  @Trim()
  @IsOptional()
  @IsString()
  @Length(1, 1000)
  team?: string | null;
}
