import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUniqueViolation } from '../common/is-unique-violation.js';
import { oneSnapshot } from '../common/one-snapshot.js';
import { FindReportsDto } from '../common/report.dto.js';
import { ReportStatus } from '../generated/prisma/enums.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReportCardDto, ReviewCardReportDto } from './dto/card-report.dto.js';

@Injectable()
export class CardReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly moderation: ModerationService,
  ) {}

  /** 처리가 끝난 뒤에 새로운 문제가 보이면 같은 카드를 다시 신고할 수 있다. */
  async report(
    userId: string,
    candidateId: string,
    { reason, detail }: ReportCardDto,
  ) {
    const [company, card] = await Promise.all([
      this.prisma.company.findUnique({
        where: { userId },
        select: { id: true },
      }),
      this.prisma.candidate.findFirst({
        where: { id: candidateId, isPublished: true },
        select: { id: true },
      }),
    ]);
    if (!company) throw new ForbiddenException('기업 정보가 없습니다.');
    if (!card) throw new NotFoundException('지원자를 찾을 수 없습니다.');

    const key = { companyId: company.id, candidateId };
    const data = {
      reason,
      detail: detail ?? null,
      status: ReportStatus.OPEN,
      reportedAt: new Date(),
      reviewedAt: null,
    };
    const select = { status: true } as const;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const [again] = await tx.cardReport.updateManyAndReturn({
          where: { ...key, status: { not: ReportStatus.OPEN } },
          data,
          select,
        });
        return (
          again ??
          (await tx.cardReport.create({ data: { ...data, ...key }, select }))
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('이미 신고한 카드입니다.');
      }
      throw error;
    }
  }

  /** 판단에 필요한 카드만 준다. 어느 기업이 신고했는지는 넣지 않는다. */
  async findAll({ status, page, pageSize }: FindReportsDto) {
    const where = { status };
    const [found, total] = await this.prisma.$transaction(
      [
        this.prisma.cardReport.findMany({
          where,
          select: {
            id: true,
            reason: true,
            detail: true,
            status: true,
            reportedAt: true,
            candidate: {
              select: {
                displayName: true,
                headline: true,
                skills: true,
                isPublished: true,
                removedAt: true,
                cases: {
                  orderBy: { position: 'asc' },
                  omit: { candidateId: true, position: true },
                },
                user: { select: { suspendedAt: true } },
                _count: {
                  select: {
                    reports: {
                      where: { status: { not: ReportStatus.DISMISSED } },
                    },
                  },
                },
              },
            },
          },
          // 기다리는 신고는 오래된 것부터, 끝난 것은 최근 것부터 본다.
          orderBy: [
            status === ReportStatus.OPEN
              ? { reportedAt: 'asc' }
              : { reviewedAt: 'desc' },
            { id: 'asc' },
          ],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        this.prisma.cardReport.count({ where }),
      ],
      oneSnapshot,
    );
    const items = found.map(({ candidate, ...report }) => {
      const { removedAt, user, _count, ...card } = candidate;
      return {
        ...report,
        card: {
          ...card,
          isRemoved: removedAt !== null,
          isSuspended: user.suspendedAt !== null,
          reportCount: _count.reports,
        },
      };
    });
    return { items, total, page, pageSize };
  }

  async review(
    id: string,
    { status, action, reason = '', reportedAt }: ReviewCardReportDto,
  ) {
    if (action && status === ReportStatus.DISMISSED) {
      throw new BadRequestException('문제가 없는 신고로는 조치할 수 없습니다.');
    }
    const notice = await this.prisma.$transaction(async (tx) => {
      const [reviewed] = await tx.cardReport.updateManyAndReturn({
        where: {
          id,
          status: ReportStatus.OPEN,
          reportedAt: new Date(reportedAt),
        },
        data: { status, reviewedAt: new Date() },
        select: { candidateId: true },
      });
      if (!reviewed) {
        throw (await tx.cardReport.count({ where: { id } }))
          ? new ConflictException(
              '그사이 내용이 바뀌었거나 이미 처리했습니다. 새로 불러와 주세요.',
            )
          : new NotFoundException('신고를 찾을 수 없습니다.');
      }
      // 신고 처리와 조치 중 하나만 저장되는 일이 없게 함께 바꾼다.
      if (!action) return null;
      return this.moderation.takeDownCard(
        tx,
        reviewed.candidateId,
        reason,
        action === 'SUSPEND',
      );
    });
    if (notice) await this.moderation.notify(notice);
  }
}
