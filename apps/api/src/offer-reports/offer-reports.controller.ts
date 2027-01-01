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
import { ReportOfferDto, ReviewReportDto } from './dto/offer-report.dto.js';
import { OfferReportsService } from './offer-reports.service.js';

/** 지원자가 받은 오퍼를 신고한다. */
@Roles(UserRole.CANDIDATE)
@Controller('offers/:offerId/report')
export class OfferReportsController {
  constructor(private readonly reports: OfferReportsService) {}

  @Throttle({ default: { limit: 20, ttl: 60 * 60_000 } })
  @Put()
  report(
    @CurrentUser() user: AuthUser,
    @Param('offerId', ParseUUIDPipe) offerId: string,
    @Body() dto: ReportOfferDto,
  ) {
    return this.reports.report(user.id, offerId, dto);
  }
}

/** 운영자가 신고를 보고 조치하거나 넘어간다. */
@AdminOnly()
@Controller('admin/offer-reports')
export class AdminReportsController {
  constructor(private readonly reports: OfferReportsService) {}

  @Get()
  findAll(@Query() query: FindReportsDto) {
    return this.reports.findAll(query);
  }

  @Get(':id/messages')
  findMessages(@Param('id', ParseUUIDPipe) id: string) {
    return this.reports.findMessages(id);
  }

  @HttpCode(204)
  @Put(':id/review')
  review(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewReportDto) {
    return this.reports.review(id, dto);
  }
}
