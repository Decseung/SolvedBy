import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { cardSummary, publicCard, toCardItem } from './card-fields.js';
import { ListCandidatesDto } from './dto/list-candidates.dto.js';

@Injectable()
export class CandidatesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll({
    jobRole,
    jobDetail,
    skill,
    page,
    pageSize,
  }: ListCandidatesDto) {
    const where: Prisma.CandidateWhereInput = {
      isPublished: true,
      jobRole,
      jobDetail,
      ...(skill && { skillKeys: { has: skill.trim().toLowerCase() } }),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.candidate.findMany({
        where,
        select: cardSummary,
        // 만든 시각이 같아도 페이지마다 순서가 바뀌지 않게 id로 한 번 더 정렬한다.
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.candidate.count({ where }),
    ]);

    return { items: rows.map(toCardItem), total, page, pageSize };
  }

  async findOne(id: string) {
    const candidate = await this.prisma.candidate.findFirst({
      where: { id, isPublished: true },
      select: {
        ...publicCard,
        cases: {
          orderBy: { position: 'asc' },
          omit: { candidateId: true, position: true },
        },
      },
    });

    if (!candidate) {
      throw new NotFoundException('지원자를 찾을 수 없습니다.');
    }
    return candidate;
  }
}
