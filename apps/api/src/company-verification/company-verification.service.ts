import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isUniqueViolation } from '../common/is-unique-violation.js';
import { oneSnapshot } from '../common/one-snapshot.js';
import type { Prisma } from '../generated/prisma/client.js';
import { ReportStatus, VerificationStatus } from '../generated/prisma/enums.js';
import { errorCode } from '../mail/error-code.js';
import { MailSender } from '../mail/mail-sender.js';
import { verificationMail } from '../mail/verification-mail.template.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  FindVerificationsDto,
  ReviewVerificationDto,
} from './dto/review-verification.dto.js';
import { SubmitVerificationDto } from './dto/submit-verification.dto.js';
import { TaxOfficeClient } from './tax-office-client.js';
import { emailKind } from './work-email.js';

const ownerFields = { status: true, rejectReason: true } as const;

/** 결과 메일에 필요한 값 */
const reviewedFields = {
  id: true,
  workEmail: true,
  rejectReason: true,
  company: { select: { name: true } },
} satisfies Prisma.CompanyVerificationSelect;
type Reviewed = Prisma.CompanyVerificationGetPayload<{
  select: typeof reviewedFields;
}>;

@Injectable()
export class CompanyVerificationService {
  private readonly logger = new Logger(CompanyVerificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly taxOffice: TaxOfficeClient,
    private readonly sender: MailSender,
    private readonly config: ConfigService,
  ) {}

  async submit(userId: string, dto: SubmitVerificationDto) {
    const company = await this.prisma.company.findUnique({
      where: { userId },
      select: {
        id: true,
        verification: { select: { status: true } },
        user: {
          select: { verifiedEmails: { where: { email: dto.workEmail } } },
        },
      },
    });
    if (!company) throw new ForbiddenException('기업 정보가 없습니다.');
    if (company.verification?.status === VerificationStatus.APPROVED) {
      throw new ConflictException('이미 확인된 기업입니다.');
    }
    if (company.user.verifiedEmails.length === 0) {
      throw new ForbiddenException('회사 이메일을 먼저 인증해 주세요.');
    }
    const isTaxChecked = await this.checkTaxOffice(dto);

    const { businessNumber, officialName, workEmail } = dto;
    const data = {
      businessNumber,
      officialName,
      workEmail,
      isTaxChecked,
      status: VerificationStatus.PENDING,
      rejectReason: null,
      submittedAt: new Date(),
      reviewedAt: null,
    };
    try {
      return await this.prisma.$transaction(async (tx) => {
        // 국세청 답을 기다리는 사이 승인됐으면 되돌리지 않는다.
        const [updated] = await tx.companyVerification.updateManyAndReturn({
          where: {
            companyId: company.id,
            status: { not: VerificationStatus.APPROVED },
          },
          data,
          select: ownerFields,
        });
        return (
          updated ??
          (await tx.companyVerification.create({
            data: { ...data, companyId: company.id },
            select: ownerFields,
          }))
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('이미 신청했습니다.');
      }
      throw error;
    }
  }

  async findAll({ status, page, pageSize }: FindVerificationsDto) {
    const where = { status };
    const [found, total] = await this.prisma.$transaction(
      [
        this.prisma.companyVerification.findMany({
          where,
          include: {
            company: {
              select: {
                userId: true,
                user: { select: { suspendedAt: true } },
                name: true,
                intro: true,
                location: true,
                website: true,
              },
            },
          },
          // 기다리는 신청은 오래된 것부터, 끝난 것은 최근 것부터 본다.
          orderBy: [
            status === VerificationStatus.PENDING
              ? { submittedAt: 'asc' }
              : { reviewedAt: 'desc' },
            { id: 'asc' },
          ],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        this.prisma.companyVerification.count({ where }),
      ],
      oneSnapshot,
    );
    // 같은 사업자등록번호로 이미 확인된 곳이 있으면 함께 보여준다.
    const approved = await this.prisma.companyVerification.findMany({
      where: {
        status: VerificationStatus.APPROVED,
        businessNumber: { in: found.map((item) => item.businessNumber) },
      },
      select: {
        id: true,
        businessNumber: true,
        company: { select: { name: true } },
      },
    });
    const counts = await this.countReports(
      found.map(({ companyId }) => companyId),
    );
    const items = found.map(({ companyId, company, ...item }) => {
      const { userId, user, ...info } = company;
      return {
        ...item,
        company: info,
        userId,
        isSuspended: user.suspendedAt !== null,
        reportCount: counts.get(companyId) ?? 0,
        emailKind: emailKind(item.workEmail, info.website),
        sameNumber: approved
          .filter(
            (other) =>
              other.id !== item.id &&
              other.businessNumber === item.businessNumber,
          )
          .map((other) => other.company.name),
      };
    });
    return { items, total, page, pageSize };
  }

  async review(
    id: string,
    { approve, reason, submittedAt }: ReviewVerificationDto,
  ) {
    const rejectReason = approve ? null : reason!;
    const [reviewed] =
      await this.prisma.companyVerification.updateManyAndReturn({
        where: {
          id,
          submittedAt: new Date(submittedAt),
          // 정지하는 순간 들어온 신청이 승인되지 않게 한다.
          ...(approve && { company: { user: { suspendedAt: null } } }),
          // 승인한 뒤에도 문제가 보이면 돌려보낼 수 있다.
          status: {
            in: approve
              ? [VerificationStatus.PENDING]
              : [VerificationStatus.PENDING, VerificationStatus.APPROVED],
          },
        },
        data: {
          status: approve
            ? VerificationStatus.APPROVED
            : VerificationStatus.REJECTED,
          rejectReason,
          reviewedAt: new Date(),
        },
        select: reviewedFields,
      });
    if (!reviewed) {
      const exists = await this.prisma.companyVerification.count({
        where: { id },
      });
      throw exists
        ? new ConflictException(
            '그사이 내용이 바뀌었거나 이미 처리했습니다. 새로 불러와 주세요.',
          )
        : new NotFoundException('신청을 찾을 수 없습니다.');
    }
    await this.notify(reviewed);
  }

  /** 신고를 받은 기업의 확인을 취소한다. 이미 취소돼 있으면 undefined */
  async revoke(
    tx: Prisma.TransactionClient,
    companyId: string,
    reason: string,
  ) {
    const [revoked] = await tx.companyVerification.updateManyAndReturn({
      where: { companyId, status: { not: VerificationStatus.REJECTED } },
      data: {
        status: VerificationStatus.REJECTED,
        rejectReason: reason,
        reviewedAt: new Date(),
      },
      select: reviewedFields,
    });
    return revoked as Reviewed | undefined;
  }

  /** 회사마다 받은 신고 수. 문제가 없다고 본 신고는 세지 않는다. */
  async countReports(companyIds: string[]) {
    const reported = await this.prisma.offer.groupBy({
      by: ['companyId'],
      where: {
        companyId: { in: companyIds },
        report: { status: { not: ReportStatus.DISMISSED } },
      },
      _count: true,
    });
    return new Map(reported.map((row) => [row.companyId, row._count]));
  }

  private async checkTaxOffice(dto: SubmitVerificationDto) {
    if (!this.taxOffice.isEnabled) {
      // 인증키가 없어도 개발할 수 있게 하되, 실제 서비스에서 확인 없이 지나가지 않게 한다.
      if (process.env.NODE_ENV === 'production') {
        throw new ServiceUnavailableException(
          '지금은 기업 확인을 신청할 수 없습니다.',
        );
      }
      return false;
    }
    const result = await this.taxOffice.check(dto);
    if (result === 'mismatch') {
      throw new BadRequestException(
        '국세청 정보와 맞지 않습니다. 사업자등록증에 적힌 그대로 적어 주세요.',
      );
    }
    if (result === 'not_active') {
      throw new BadRequestException(
        '휴업 중이거나 폐업한 회사는 확인할 수 없습니다.',
      );
    }
    return true;
  }

  // 결과는 화면에서도 볼 수 있어서, 메일을 보내지 못해도 처리는 그대로 둔다.
  async notify({ id, workEmail, rejectReason, company }: Reviewed) {
    if (!this.sender.isEnabled) return;
    const url = new URL(
      '/me/company',
      this.config.getOrThrow<string>('WEB_ORIGIN'),
    ).toString();
    try {
      await this.sender.send({
        // 여러 번 처리할 수 있어서 처리할 때마다 다른 메일로 보낸다.
        id: `${id}-${Date.now()}`,
        to: workEmail,
        ...verificationMail(company.name, rejectReason, url),
      });
    } catch (error) {
      this.logger.warn(`기업 확인 ${id} 메일 실패 (${errorCode(error)})`);
    }
  }
}
