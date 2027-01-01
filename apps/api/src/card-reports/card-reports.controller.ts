import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AdminOnly, CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { FindReportsDto } from '../common/report.dto.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CardReportsService } from './card-reports.service.js';
import { ReportCardDto, ReviewCardReportDto } from './dto/card-report.dto.js';

/** 기업이 공개 카드를 신고한다. */
@Roles(UserRole.COMPANY)
@Controller('candidates/:candidateId/report')
export class CardReportsController {
  constructor(private readonly reports: CardReportsService) {}

  @Throttle({ default: { limit: 20, ttl: 60 * 60_000 } })
  @Put()
  report(
    @CurrentUser() user: AuthUser,
    @Param('candidateId', ParseUUIDPipe) candidateId: string,
    @Body() dto: ReportCardDto,
  ) {
    return this.reports.report(user.id, candidateId, dto);
  }
}

/** 운영자가 카드 신고를 보고 조치하거나 넘어간다. */
@AdminOnly()
@Controller('admin/card-reports')
export class AdminCardReportsController {
  constructor(private readonly reports: CardReportsService) {}

  @Get()
  findAll(@Query() query: FindReportsDto) {
    return this.reports.findAll(query);
  }

  @HttpCode(204)
  @Put(':id/review')
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewCardReportDto,
  ) {
    return this.reports.review(id, dto);
  }
}
