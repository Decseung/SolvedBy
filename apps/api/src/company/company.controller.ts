import { Body, Controller, Put } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CompanyService } from './company.service.js';
import { SaveCompanyDto } from './dto/save-company.dto.js';

// 저장된 내용은 /auth/me가 함께 돌려주므로 조회 주소를 따로 두지 않는다.
@Roles(UserRole.COMPANY)
@Controller('me/company')
export class CompanyController {
  constructor(private readonly company: CompanyService) {}

  @Put()
  save(@CurrentUser() user: AuthUser, @Body() dto: SaveCompanyDto) {
    return this.company.save(user.id, dto);
  }
}
