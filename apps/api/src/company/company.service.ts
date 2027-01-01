import { Injectable } from '@nestjs/common';
import { VerificationStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { companyFields } from './company-fields.js';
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
    return this.prisma.$transaction(async (tx) => {
      const [before] = await tx.$queryRaw<
        { name: string; website: string | null }[]
      >`SELECT "name", "website" FROM "Company" WHERE "userId" = ${userId}::uuid FOR UPDATE`;
      // 확인받은 뒤 다른 회사인 척 바꾸지 못하게, 운영자가 보고 승인한 값이 달라지면 다시 확인한다.
      if (before && (before.name !== name || before.website !== data.website)) {
        await tx.companyVerification.updateMany({
          where: {
            company: { userId },
            status: {
              in: [VerificationStatus.PENDING, VerificationStatus.APPROVED],
            },
          },
          data: {
            status: VerificationStatus.PENDING,
            submittedAt: new Date(),
          },
        });
      }
      return tx.company.upsert({
        where: { userId },
        update: data,
        create: { ...data, userId },
        select: companyFields,
      });
    });
  }
}
