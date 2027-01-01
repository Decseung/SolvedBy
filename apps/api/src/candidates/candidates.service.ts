import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ListCandidatesDto } from './dto/list-candidates.dto.js';

// 공개해도 되는 항목만 고른다. contactEmail은 일부러 넣지 않았다.
const publicCard = {
  id: true,
  displayName: true,
  jobRole: true,
  jobDetail: true,
  headline: true,
  skills: true,
  createdAt: true,
} satisfies Prisma.CandidateSelect;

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
        select: {
          ...publicCard,
          // 목록에서는 대표 경험의 결과 한 줄만 보여준다.
          cases: {
            orderBy: { position: 'asc' },
            take: 1,
            select: { result: true },
          },
        },
        // 만든 시각이 같아도 페이지마다 순서가 바뀌지 않게 id로 한 번 더 정렬한다.
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.candidate.count({ where }),
    ]);

    const items = rows.map(({ cases, ...card }) => ({
      ...card,
      result: cases[0]?.result ?? null,
    }));
    return { items, total, page, pageSize };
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
