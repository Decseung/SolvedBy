import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { SaveCompanyDto } from './dto/save-company.dto.js';

@Injectable()
export class CompanyService {
  constructor(private readonly prisma: PrismaService) {}

  save(userId: string, { name, intro, location, website }: SaveCompanyDto) {
    // 비운 항목은 지운다.
    const data = {
      name,
      intro,
      location: location ?? null,
      website: website ?? null,
    };
    return this.prisma.company.upsert({
      where: { userId },
      update: data,
      create: { ...data, userId },
      omit: { userId: true },
    });
  }
}
