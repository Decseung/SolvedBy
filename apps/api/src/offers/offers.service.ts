import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUniqueViolation } from '../common/is-unique-violation.js';
import { oneSnapshot } from '../common/one-snapshot.js';
import { PageDto } from '../common/page.dto.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  OfferMailType,
  OfferStatus,
  VerificationStatus,
} from '../generated/prisma/enums.js';
import {
  lockCandidate,
  preferenceFields,
} from '../job-preference/job-preference.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeHub } from '../realtime/realtime-hub.js';
import {
  FindSentOffersDto,
  type SentGroup,
} from './dto/find-sent-offers.dto.js';
import { RespondOfferDto } from './dto/respond-offer.dto.js';
import { SendOfferDto } from './dto/send-offer.dto.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const OFFER_TTL_MS = 14 * DAY_MS;
// 기한이 이만큼 남을 때까지 답이 없으면 한 번 더 알린다.
const REMIND_BEFORE_MS = 3 * DAY_MS;

const offerFields = {
  id: true,
  position: true,
  message: true,
  employmentType: true,
  workplace: true,
  salaryPeriod: true,
  salaryMin: true,
  salaryMax: true,
  firstTasks: true,
  onboarding: true,
  nextSteps: true,
  team: true,
  status: true,
  createdAt: true,
  expiresAt: true,
  respondedAt: true,
  messageCount: true,
} satisfies Prisma.OfferSelect;

/** 지원자가 수락할지 정할 때 보는 회사 정보 */
const companyInfo = {
  select: {
    name: true,
    intro: true,
    location: true,
    website: true,
    verification: { select: { status: true } },
  },
} satisfies Prisma.CompanyDefaultArgs;

/** 신고한 사실은 지원자에게만 보여준다. 기업이 보는 응답에는 넣지 않는다. */
const receivedFields = {
  ...offerFields,
  removedAt: true,
  preferenceOpenedAt: true,
  company: companyInfo,
  report: { select: { status: true } },
} satisfies Prisma.OfferSelect;

const isApproved = (verification: { status: VerificationStatus } | null) =>
  verification?.status === VerificationStatus.APPROVED;

const withCompany = <
  T extends { company: Prisma.CompanyGetPayload<typeof companyInfo> },
>({
  company: { verification, ...company },
  ...offer
}: T) => ({
  ...offer,
  company: { ...company, isVerified: isApproved(verification) },
});

/** 운영자가 내렸으면 REMOVED, 답하지 않은 채 기한이 지났으면 EXPIRED로 보여준다. */
const withStatus = <
  T extends { status: OfferStatus; expiresAt: Date; removedAt: Date | null },
>({
  removedAt,
  ...offer
}: T) => ({
  ...offer,
  status: removedAt
    ? ('REMOVED' as const)
    : offer.status === OfferStatus.PENDING && offer.expiresAt <= new Date()
      ? ('EXPIRED' as const)
      : offer.status,
});

/** 지원자가 보는 오퍼. 내린 오퍼는 기업이 쓴 내용을 보내지 않는다. */
const toReceived = (
  offer: Prisma.OfferGetPayload<{ select: typeof receivedFields }>,
) => {
  const { preferenceOpenedAt, ...rest } = offer;
  const received = {
    ...withCompany(withStatus(rest)),
    isPreferenceOpen: preferenceOpenedAt !== null,
  };
  return offer.removedAt
    ? {
        ...received,
        position: null,
        message: null,
        workplace: null,
        firstTasks: null,
        onboarding: null,
        nextSteps: null,
        team: null,
      }
    : received;
};

const sentGroups = (now: Date): Record<SentGroup, Prisma.OfferWhereInput> => ({
  ACCEPTED: { status: OfferStatus.ACCEPTED, removedAt: null },
  WAITING: {
    status: OfferStatus.PENDING,
    expiresAt: { gt: now },
    removedAt: null,
  },
  CLOSED: {
    OR: [
      { removedAt: { not: null } },
      { status: OfferStatus.DECLINED },
      { status: OfferStatus.PENDING, expiresAt: { lte: now } },
    ],
  },
});

@Injectable()
export class OffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hub: RealtimeHub,
  ) {}

  async send(userId: string, { candidateId, ...content }: SendOfferDto) {
    const { salaryMin, salaryMax } = content;
    if (salaryMax != null && salaryMax < salaryMin) {
      throw new BadRequestException(
        '급여의 최대 금액이 최소 금액보다 작습니다.',
      );
    }
    const { id: companyId, intro, verification } = await this.companyOf(userId);
    if (!intro) {
      throw new ForbiddenException(
        '회사 소개를 적어야 오퍼를 보낼 수 있습니다.',
      );
    }
    // 지원자의 답을 메일로 알려야 하므로 로그인 이메일이 본인 것인지 먼저 확인한다.
    const { email, verifiedEmails } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true, verifiedEmails: { select: { email: true } } },
    });
    if (!verifiedEmails.some((verified) => verified.email === email)) {
      throw new ForbiddenException(
        '이메일을 인증해야 오퍼를 보낼 수 있습니다.',
      );
    }
    // 아무 회사 이름으로나 지원자에게 접근하지 못하게 한다.
    if (!isApproved(verification)) {
      throw new ForbiddenException(
        '기업 확인이 끝나야 오퍼를 보낼 수 있습니다.',
      );
    }
    const candidate = await this.prisma.candidate.findFirst({
      where: { id: candidateId, isPublished: true },
      select: { id: true },
    });
    if (!candidate) throw new NotFoundException('지원자를 찾을 수 없습니다.');

    const now = Date.now();
    const expiresAt = now + OFFER_TTL_MS;
    try {
      // 오퍼와 보낼 메일을 한 번에 저장한다. 실제로 보내는 일은 OfferMailsService가 한다.
      return await this.prisma.offer.create({
        data: {
          companyId,
          candidateId,
          ...content,
          expiresAt: new Date(expiresAt),
          mails: {
            create: [
              { type: OfferMailType.RECEIVED, sendAt: new Date(now) },
              {
                type: OfferMailType.REMINDER,
                sendAt: new Date(expiresAt - REMIND_BEFORE_MS),
              },
            ],
          },
        },
        select: offerFields,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('이미 오퍼를 보낸 지원자입니다.');
      }
      throw error;
    }
  }

  async findSent(userId: string, { group, page, pageSize }: FindSentOffersDto) {
    const { id: companyId } = await this.companyOf(userId);
    const groups = sentGroups(new Date());
    const count = (of: SentGroup) =>
      this.prisma.offer.count({ where: { companyId, ...groups[of] } });
    const [offers, accepted, waiting, closed] = await this.prisma.$transaction(
      [
        this.prisma.offer.findMany({
          where: { companyId, ...(group && groups[group]) },
          select: {
            ...offerFields,
            removedAt: true,
            removedReason: true,
            candidate: {
              select: {
                id: true,
                displayName: true,
                jobRole: true,
                jobDetail: true,
                headline: true,
                isPublished: true,
              },
            },
          },
          // 수락한 오퍼는 방금 수락한 것부터 본다.
          orderBy: [
            group === 'ACCEPTED'
              ? { respondedAt: 'desc' }
              : { createdAt: 'desc' },
            { id: 'asc' },
          ],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        count('ACCEPTED'),
        count('WAITING'),
        count('CLOSED'),
      ],
      oneSnapshot,
    );
    const counts = { ACCEPTED: accepted, WAITING: waiting, CLOSED: closed };
    const total = group ? counts[group] : accepted + waiting + closed;
    const candidateIds = offers.map((offer) => offer.candidate.id);
    const [emailOf, preferenceOf] = await Promise.all([
      this.contactsOf(companyId, candidateIds),
      this.preferencesOf(companyId, candidateIds),
    ]);

    const items = offers.map((offer) => ({
      ...withStatus(offer),
      contactEmail: emailOf.get(offer.candidate.id) ?? null,
      preference: preferenceOf.get(offer.candidate.id) ?? null,
    }));
    return { items, total, counts, page, pageSize };
  }

  /** 기업이 이 카드들에 보낸 오퍼. 수락했으면 연락처도 함께 준다. */
  async findByCards(companyId: string, candidateIds: string[]) {
    const [offers, emailOf] = await Promise.all([
      this.prisma.offer.findMany({
        where: { companyId, candidateId: { in: candidateIds } },
        select: {
          candidateId: true,
          status: true,
          expiresAt: true,
          removedAt: true,
        },
      }),
      this.contactsOf(companyId, candidateIds),
    ]);
    return new Map(
      offers.map(({ candidateId, ...offer }) => [
        candidateId,
        {
          ...withStatus(offer),
          contactEmail: emailOf.get(candidateId) ?? null,
        },
      ]),
    );
  }

  /** 연락처는 이 기업의 오퍼를 수락한 지원자 것만 DB에서 읽는다. */
  private async contactsOf(companyId: string, candidateIds: string[]) {
    const contacts = await this.prisma.candidate.findMany({
      where: {
        id: { in: candidateIds },
        offers: {
          some: { companyId, status: OfferStatus.ACCEPTED, removedAt: null },
        },
      },
      select: { id: true, contactEmail: true },
    });
    return new Map(contacts.map((c) => [c.id, c.contactEmail]));
  }

  /** 희망 조건도 이 기업에 열어 준 지원자 것만 읽는다. */
  private async preferencesOf(companyId: string, candidateIds: string[]) {
    const found = await this.prisma.jobPreference.findMany({
      where: {
        candidateId: { in: candidateIds },
        candidate: {
          offers: {
            some: {
              companyId,
              status: OfferStatus.ACCEPTED,
              removedAt: null,
              preferenceOpenedAt: { not: null },
            },
          },
        },
      },
      select: { candidateId: true, ...preferenceFields },
    });
    return new Map(
      found.map(({ candidateId, ...preference }) => [candidateId, preference]),
    );
  }

  async findReceived(userId: string, { page, pageSize }: PageDto) {
    const where = { candidate: { userId } };
    const [offers, total, preference] = await this.prisma.$transaction(
      [
        this.prisma.offer.findMany({
          where,
          select: receivedFields,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        this.prisma.offer.count({ where }),
        this.prisma.jobPreference.findFirst({
          where,
          select: preferenceFields,
        }),
      ],
      oneSnapshot,
    );
    return {
      items: offers.map(toReceived),
      // 오퍼의 조건과 나란히 볼 수 있게 내 희망 조건도 준다.
      preference,
      total,
      page,
      pageSize,
    };
  }

  async respond(
    userId: string,
    id: string,
    { accept, openPreference = false }: RespondOfferDto,
  ) {
    if (openPreference && !accept) {
      throw new BadRequestException(
        '희망 조건은 수락한 기업에만 보여줄 수 있습니다.',
      );
    }
    const mine = { id, candidate: { userId } };
    const now = new Date();
    // 확인과 변경을 한 번에 해서, 수락과 거절이 동시에 와도 하나만 반영된다.
    const count = await this.prisma.$transaction(async (tx) => {
      if (openPreference) await this.requirePreference(tx, userId);
      const { count } = await tx.offer.updateMany({
        where: {
          ...mine,
          status: OfferStatus.PENDING,
          expiresAt: { gt: now },
          removedAt: null,
          // 확인이 취소된 기업에는 연락처를 넘기지 않는다. 거절은 언제나 할 수 있다.
          ...(accept && {
            company: { verification: { status: VerificationStatus.APPROVED } },
          }),
        },
        data: {
          status: accept ? OfferStatus.ACCEPTED : OfferStatus.DECLINED,
          respondedAt: now,
          ...(openPreference && { preferenceOpenedAt: now }),
        },
      });
      if (count > 0) {
        await tx.offerMail.create({
          data: { offerId: id, type: OfferMailType.ANSWERED, sendAt: now },
        });
      }
      return count;
    });

    const offer = await this.prisma.offer.findFirst({
      where: mine,
      select: receivedFields,
    });
    if (!offer) throw new NotFoundException('오퍼를 찾을 수 없습니다.');
    if (count === 0) {
      if (offer.removedAt) {
        throw new ConflictException('운영자가 내린 오퍼입니다.');
      }
      if (offer.status === OfferStatus.PENDING && offer.expiresAt > now) {
        throw new ConflictException(
          '확인된 기업이 아니라서 지금은 수락할 수 없습니다.',
        );
      }
      throw new ConflictException('이미 답했거나 기한이 지난 오퍼입니다.');
    }
    await this.tellChat(id);
    return toReceived(offer);
  }

  /** 대화창을 열어 둔 사람에게 답이 나왔다고 알린다. */
  private async tellChat(id: string) {
    const offer = await this.prisma.offer.findUnique({
      where: { id },
      select: {
        candidate: { select: { userId: true } },
        company: { select: { userId: true } },
      },
    });
    if (!offer) return;
    this.hub.send([offer.candidate.userId, offer.company.userId], {
      type: 'changed',
      chatId: id,
    });
  }

  async openPreference(userId: string, id: string, isOpen: boolean) {
    const mine = { id, candidate: { userId } };
    await this.prisma.$transaction(async (tx) => {
      if (isOpen) await this.requirePreference(tx, userId);
      const { count } = await tx.offer.updateMany({
        where: {
          ...mine,
          // 닫는 일은 언제나 할 수 있다. 여는 일은 연락처와 같은 조건으로 막는다.
          ...(isOpen && {
            status: OfferStatus.ACCEPTED,
            removedAt: null,
            company: { verification: { status: VerificationStatus.APPROVED } },
          }),
        },
        data: { preferenceOpenedAt: isOpen ? new Date() : null },
      });
      if (count > 0) return;
      throw (await tx.offer.count({ where: mine })) > 0
        ? new ConflictException(
            '수락한 오퍼의 확인된 기업에만 보여줄 수 있습니다.',
          )
        : new NotFoundException('오퍼를 찾을 수 없습니다.');
    });
    return toReceived(
      await this.prisma.offer.findFirstOrThrow({
        where: mine,
        select: receivedFields,
      }),
    );
  }

  /** 보여줄 희망 조건이 있는지 확인하고, 끝날 때까지 지우지 못하게 잠근다. */
  private async requirePreference(
    tx: Prisma.TransactionClient,
    userId: string,
  ) {
    const candidateId = await lockCandidate(tx, userId);
    if (
      !candidateId ||
      (await tx.jobPreference.count({ where: { candidateId } })) === 0
    ) {
      throw new ConflictException('희망 조건을 먼저 적어 주세요.');
    }
  }

  private async companyOf(userId: string) {
    const company = await this.prisma.company.findUnique({
      where: { userId },
      select: {
        id: true,
        intro: true,
        verification: { select: { status: true } },
      },
    });
    if (!company) throw new ForbiddenException('기업 정보가 없습니다.');
    return company;
  }
}
