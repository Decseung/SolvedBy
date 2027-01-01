import {
  IsDateString,
  IsEnum,
  IsIn,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';
import { ReportStatus } from '../generated/prisma/enums.js';
import { PageDto } from './page.dto.js';
import { Trim } from './trim.decorator.js';

/** 신고할 때 적는 것. 고를 수 있는 이유는 신고하는 대상마다 다르다. */
export abstract class ReportDto {
  abstract reason: string;

  /** '다른 문제'는 내용이 없으면 무엇이 문제인지 알 수 없어서 꼭 적게 한다. */
  @ValidateIf(
    ({ reason, detail }: ReportDto) =>
      reason === 'OTHER' || detail !== undefined,
  )
  @Trim()
  @IsString({ message: '어떤 일이 있었는지 적어 주세요.' })
  @Length(1, 500, { message: '어떤 일이 있었는지 500자까지 적어 주세요.' })
  detail?: string;
}

export class FindReportsDto extends PageDto {
  @IsEnum(ReportStatus)
  status: ReportStatus = ReportStatus.OPEN;
}

/** 운영자가 신고를 처리한 결과. 할 수 있는 조치는 신고한 대상마다 다르다. */
export abstract class ReviewDto {
  @IsIn([ReportStatus.RESOLVED, ReportStatus.DISMISSED])
  status: 'RESOLVED' | 'DISMISSED';

  /** 없으면 아무 조치 없이 신고만 닫는다. */
  abstract action?: string;

  /** 조치하는 이유. 조치를 받는 회원에게 그대로 보여준다. */
  @ValidateIf(
    (dto: ReviewDto) => dto.action !== undefined || dto.reason !== undefined,
  )
  @Trim()
  @IsString()
  @Length(1, 200)
  reason?: string;

  /** 운영자가 보고 있던 신고의 시각. 그사이 다시 신고했으면 처리하지 않는다. */
  @IsDateString({ strict: true })
  reportedAt: string;
}
