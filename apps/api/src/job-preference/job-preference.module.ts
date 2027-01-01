import { Module } from '@nestjs/common';
import { JobPreferenceController } from './job-preference.controller.js';
import { JobPreferenceService } from './job-preference.service.js';

@Module({
  controllers: [JobPreferenceController],
  providers: [JobPreferenceService],
})
export class JobPreferenceModule {}
