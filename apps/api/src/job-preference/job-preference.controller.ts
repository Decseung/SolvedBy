import { Body, Controller, Get, Put } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { UserRole } from '../generated/prisma/enums.js';
import { JobPreferenceService } from './job-preference.service.js';
import { SaveJobPreferenceDto } from './save-job-preference.dto.js';

@Roles(UserRole.CANDIDATE)
@Controller('me/card/preference')
export class JobPreferenceController {
  constructor(private readonly preferences: JobPreferenceService) {}

  @Get()
  find(@CurrentUser() user: AuthUser) {
    return this.preferences.find(user.id);
  }

  @Put()
  save(@CurrentUser() user: AuthUser, @Body() dto: SaveJobPreferenceDto) {
    return this.preferences.save(user.id, dto);
  }
}
