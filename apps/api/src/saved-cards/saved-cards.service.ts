import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { cardSummary, toCardItem } from '../candidates/card-fields.js';
import { oneSnapshot } from '../common/one-snapshot.js';
import { PageDto } from '../common/page.dto.js';
import { OffersService } from '../offers/offers.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class SavedCardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly offers: OffersService,
  ) {}

  /** 최근에 저장한 것부터. 비공개로 바뀐 카드는 다시 공개할 때까지 나오지 않는다. */
  async findAll(userId: string, { page, pageSize }: PageDto) {
    const where = {
      companyId: await this.companyIdOf(userId),
      candidate: { isPublished: true },
    };
    const [saved, total] = await this.prisma.$transaction(
      [
        this.prisma.savedCard.findMany({
          where,
          select: { candidate: { select: cardSummary } },
          orderBy: [{ createdAt: 'desc' }, { candidateId: 'asc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        this.prisma.savedCard.count({ where }),
      ],
      oneSnapshot,
    );
    const items = saved.map(({ candidate }) => toCardItem(candidate));
    return { items, total, page, pageSize };
  }

  async save(userId: string, candidateId: string) {
    const companyId = await this.companyIdOf(userId);
    const candidate = await this.prisma.candidate.findFirst({
      where: { id: candidateId, isPublished: true },
      select: { id: true },
    });
    if (!candidate) throw new NotFoundException('지원자를 찾을 수 없습니다.');
    // 이미 저장한 카드면 그대로 둔다. 버튼을 두 번 눌러도 오류가 나지 않는다.
    await this.prisma.savedCard.createMany({
      data: { companyId, candidateId },
      skipDuplicates: true,
    });
  }

  async remove(userId: string, candidateId: string) {
    const companyId = await this.companyIdOf(userId);
    await this.prisma.savedCard.deleteMany({
      where: { companyId, candidateId },
    });
  }

  /** 저장했거나 오퍼를 보냈거나 신고한 카드만 돌려준다. */
  async findStates(userId: string, ids: string[]) {
    const companyId = await this.companyIdOf(userId);
    const [saved, offers, reports] = await Promise.all([
      this.prisma.savedCard.findMany({
        where: { companyId, candidateId: { in: ids } },
        select: { candidateId: true },
      }),
      this.offers.findByCards(companyId, ids),
      this.prisma.cardReport.findMany({
        where: { companyId, candidateId: { in: ids } },
        select: { candidateId: true, status: true },
      }),
    ]);
    const savedIds = new Set(saved.map(({ candidateId }) => candidateId));
    const reported = new Map(
      reports.map(({ candidateId, status }) => [candidateId, { status }]),
    );
    return ids
      .filter((id) => savedIds.has(id) || offers.has(id) || reported.has(id))
      .map((candidateId) => ({
        candidateId,
        isSaved: savedIds.has(candidateId),
        offer: offers.get(candidateId) ?? null,
        report: reported.get(candidateId) ?? null,
      }));
  }

  private async companyIdOf(userId: string) {
    const company = await this.prisma.company.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!company) throw new ForbiddenException('기업 정보가 없습니다.');
    return company.id;
  }
}
