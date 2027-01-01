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
import { UserRole } from '../generated/prisma/enums.js';
import { CompanyVerificationService } from './company-verification.service.js';
import {
  FindVerificationsDto,
  ReviewVerificationDto,
} from './dto/review-verification.dto.js';
import { SubmitVerificationDto } from './dto/submit-verification.dto.js';

/** 기업이 자기 회사의 확인을 신청한다. */
@Roles(UserRole.COMPANY)
@Controller('me/company/verification')
export class CompanyVerificationController {
  constructor(private readonly verifications: CompanyVerificationService) {}

  // 남의 회사 정보를 바꿔 가며 맞혀 보지 못하게 한 시간에 10번만 받는다.
  @Throttle({ default: { limit: 10, ttl: 60 * 60_000 } })
  @Put()
  submit(@CurrentUser() user: AuthUser, @Body() dto: SubmitVerificationDto) {
    return this.verifications.submit(user.id, dto);
  }
}

/** 운영자가 신청을 보고 승인하거나 돌려보낸다. */
@AdminOnly()
@Controller('admin/company-verifications')
export class AdminVerificationsController {
  constructor(private readonly verifications: CompanyVerificationService) {}

  @Get()
  findAll(@Query() query: FindVerificationsDto) {
    return this.verifications.findAll(query);
  }

  @HttpCode(204)
  @Put(':id/review')
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewVerificationDto,
  ) {
    return this.verifications.review(id, dto);
  }
}
