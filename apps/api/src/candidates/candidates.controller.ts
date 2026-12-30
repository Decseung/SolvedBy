import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { Public } from '../auth/auth.decorators.js';
import { CandidatesService } from './candidates.service.js';
import { ListCandidatesDto } from './dto/list-candidates.dto.js';

@Public()
@Controller('candidates')
export class CandidatesController {
  constructor(private readonly candidatesService: CandidatesService) {}

  @Get()
  findAll(@Query() query: ListCandidatesDto) {
    return this.candidatesService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.candidatesService.findOne(id);
  }
}
