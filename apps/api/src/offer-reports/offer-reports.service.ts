import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUniqueViolation } from '../common/is-unique-violation.js';
import { oneSnapshot } from '../common/one-snapshot.js';
import { CompanyVerificationService } from '../company-verification/company-verification.service.js';
import { ReportStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  FindReportsDto,
  ReportOfferDto,
  ReviewReportDto,
} from './dto/offer-report.dto.js';

@Injectable()
export class OfferReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verifications: CompanyVerificationService,
  ) {}

  /** 처리가 끝난 뒤에 새로운 일이 생기면 같은 오퍼를 다시 신고할 수 있다. */
  async report(
    userId: string,
    offerId: string,
    { reason, detail }: ReportOfferDto,
  ) {
    const offer = await this.prisma.offer.findFirst({
      where: { id: offerId, candidate: { userId } },
      select: { id: true },
    });
    if (!offer) throw new NotFoundException('오퍼를 찾을 수 없습니다.');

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
        const [again] = await tx.offerReport.updateManyAndReturn({
          where: { offerId, status: { not: ReportStatus.OPEN } },
          data,
          select,
        });
        return (
          again ??
          (await tx.offerReport.create({ data: { ...data, offerId }, select }))
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('이미 신고한 오퍼입니다.');
      }
      throw error;
    }
  }

  /** 판단에 필요한 오퍼와 회사만 준다. 누가 신고했는지는 넣지 않는다. */
  async findAll({ status, page, pageSize }: FindReportsDto) {
    const where = { status };
    const [found, total] = await this.prisma.$transaction(
      [
        this.prisma.offerReport.findMany({
          where,
          select: {
            id: true,
            reason: true,
            detail: true,
            status: true,
            reportedAt: true,
            offer: {
              select: {
                position: true,
                message: true,
                employmentType: true,
                workplace: true,
                salaryPeriod: true,
                salaryMin: true,
                salaryMax: true,
                createdAt: true,
                company: {
                  select: {
                    id: true,
                    name: true,
                    intro: true,
                    location: true,
                    website: true,
                    verification: { select: { status: true } },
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
        this.prisma.offerReport.count({ where }),
      ],
      oneSnapshot,
    );
    const counts = await this.verifications.countReports(
      found.map(({ offer }) => offer.company.id),
    );
    const items = found.map(({ offer: { company, ...offer }, ...report }) => {
      const { id, verification, ...info } = company;
      return {
        ...report,
        offer,
        company: {
          ...info,
          verificationStatus: verification?.status ?? null,
          reportCount: counts.get(id) ?? 0,
        },
      };
    });
    return { items, total, page, pageSize };
  }

  async review(
    id: string,
    { status, revokeReason, reportedAt }: ReviewReportDto,
  ) {
    if (status === ReportStatus.DISMISSED && revokeReason !== undefined) {
      throw new BadRequestException(
        '문제가 없는 신고로는 기업 확인을 취소할 수 없습니다.',
      );
    }
    const revoked = await this.prisma.$transaction(async (tx) => {
      const [reviewed] = await tx.offerReport.updateManyAndReturn({
        where: {
          id,
          status: ReportStatus.OPEN,
          reportedAt: new Date(reportedAt),
        },
        data: { status, reviewedAt: new Date() },
        select: { offer: { select: { companyId: true } } },
      });
      if (!reviewed) {
        throw (await tx.offerReport.count({ where: { id } }))
          ? new ConflictException(
              '그사이 내용이 바뀌었거나 이미 처리했습니다. 새로 불러와 주세요.',
            )
          : new NotFoundException('신고를 찾을 수 없습니다.');
      }
      // 신고 처리와 확인 취소 중 하나만 저장되는 일이 없게 함께 바꾼다.
      return revokeReason === undefined
        ? null
        : this.verifications.revoke(tx, reviewed.offer.companyId, revokeReason);
    });
    if (revoked) await this.verifications.notify(revoked);
  }
}
