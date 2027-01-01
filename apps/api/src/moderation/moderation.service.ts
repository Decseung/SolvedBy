import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { oneSnapshot } from '../common/one-snapshot.js';
import { CompanyVerificationService } from '../company-verification/company-verification.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { errorCode } from '../mail/error-code.js';
import { MailSender } from '../mail/mail-sender.js';
import {
  type ModerationNotice,
  moderationMail,
} from '../mail/moderation-mail.template.js';
import { verifiedAddress } from '../mail/verified-address.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FindModeratedDto, type ModerationKind } from './dto/moderation.dto.js';

/** 조치를 받은 회원과 보낼 내용. 저장이 끝난 뒤 notify에 넘긴다. */
export interface Notice extends ModerationNotice {
  userId: string;
}

const APPEAL =
  '잘못된 결정이라고 생각하면 이용약관의 문의 이메일로 알려 주세요.';
const NOT_FOUND: Record<ModerationKind, string> = {
  CARD: '카드를 찾을 수 없습니다.',
  OFFER: '오퍼를 찾을 수 없습니다.',
  ACCOUNT: '계정을 찾을 수 없습니다.',
};

const accountName = {
  candidate: { select: { displayName: true } },
  company: { select: { name: true } },
} satisfies Prisma.UserSelect;

/** 운영자가 카드와 오퍼를 내리고 계정을 정지하거나, 그 조치를 푼다. */
@Injectable()
export class ModerationService {
  private readonly logger = new Logger(ModerationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly verifications: CompanyVerificationService,
    private readonly sender: MailSender,
    private readonly config: ConfigService,
  ) {}

  async findAll({ kind, page, pageSize }: FindModeratedDto) {
    const range = { skip: (page - 1) * pageSize, take: pageSize };
    const [items, total] = await {
      CARD: () => this.findCards(range),
      OFFER: () => this.findOffers(range),
      ACCOUNT: () => this.findAccounts(range),
    }[kind]();
    return { items, total, page, pageSize };
  }

  async removeCard(id: string, reason: string, suspend = false) {
    await this.apply('CARD', id, (tx) =>
      this.takeDownCard(tx, id, reason, suspend),
    );
  }

  async removeOffer(id: string, reason: string) {
    await this.apply('OFFER', id, (tx) => this.takeDownOffer(tx, id, reason));
  }

  async suspendAccount(id: string, reason: string) {
    await this.apply('ACCOUNT', id, (tx) => this.suspend(tx, id, reason));
  }

  /** 다시 공개할지는 주인이 정한다. */
  async restoreCard(id: string) {
    await this.apply('CARD', id, async (tx) => {
      const [card] = await tx.candidate.updateManyAndReturn({
        where: { id, removedAt: { not: null } },
        data: { removedAt: null, removedReason: null },
        select: { userId: true },
      });
      return (
        card && {
          userId: card.userId,
          title: '카드를 다시 공개할 수 있어요',
          body: '내 카드에서 공개하기를 누르면 기업에 다시 보여요.',
          path: '/me/card',
          button: '내 카드 보기',
        }
      );
    });
  }

  async restoreOffer(id: string) {
    await this.apply('OFFER', id, async (tx) => {
      const [offer] = await tx.offer.updateManyAndReturn({
        where: { id, removedAt: { not: null } },
        data: { removedAt: null, removedReason: null },
        select: { company: { select: { userId: true } } },
      });
      return (
        offer && {
          userId: offer.company.userId,
          title: '내렸던 오퍼가 다시 보여요',
          body: '답할 기한은 처음 보낸 날부터 14일 그대로예요.',
          path: '/offers',
          button: '보낸 오퍼 보기',
        }
      );
    });
  }

  /** 정지하면서 내린 카드와 취소한 기업 확인은 그대로 둔다. 다시 쓸지는 주인이 정한다. */
  async unsuspendAccount(id: string) {
    await this.apply('ACCOUNT', id, async (tx) => {
      const [user] = await tx.user.updateManyAndReturn({
        where: { id, suspendedAt: { not: null } },
        data: { suspendedAt: null, suspendReason: null },
        select: { id: true, role: true },
      });
      return (
        user && {
          userId: user.id,
          title: '계정을 다시 쓸 수 있어요',
          body:
            user.role === 'COMPANY'
              ? '오퍼를 보내려면 기업 확인을 다시 신청해 주세요.'
              : '카드는 비공개로 바뀌어 있어요. 내 카드에서 다시 공개해 주세요.',
          path: '/login',
          button: '로그인하기',
        }
      );
    });
  }

  /**
   * 비공개로 바꾸고, 운영자가 풀 때까지 다시 공개하지 못하게 한다. 이미 내렸으면 null.
   * 목록, 저장한 카드, 오퍼 보내기가 모두 isPublished를 보고 있어서 어디에서도 나오지 않는다.
   * suspend면 주인의 계정도 정지한다. 이미 내린 카드의 주인도 정지할 수 있다.
   */
  async takeDownCard(
    tx: Prisma.TransactionClient,
    id: string,
    reason: string,
    suspend = false,
  ): Promise<Notice | null> {
    const [card] = await tx.candidate.updateManyAndReturn({
      where: { id, removedAt: null },
      data: {
        isPublished: false,
        removedAt: new Date(),
        removedReason: reason,
      },
      select: { userId: true },
    });
    if (suspend) {
      const owner = await tx.candidate.findUnique({
        where: { id },
        select: { userId: true },
      });
      return owner && this.suspend(tx, owner.userId, reason);
    }
    return card
      ? {
          userId: card.userId,
          title: '카드를 내렸어요',
          reason,
          body: `다른 사람에게 보이지 않고 다시 공개할 수 없어요. ${APPEAL}`,
          path: '/me/card',
          button: '내 카드 보기',
        }
      : null;
  }

  /** 지원자가 읽거나 수락할 수 없고, 이미 수락했으면 연락처도 가린다. 이미 내렸으면 null */
  async takeDownOffer(
    tx: Prisma.TransactionClient,
    id: string,
    reason: string,
  ): Promise<Notice | null> {
    const [offer] = await tx.offer.updateManyAndReturn({
      where: { id, removedAt: null },
      data: { removedAt: new Date(), removedReason: reason },
      select: { company: { select: { userId: true } } },
    });
    return offer
      ? {
          userId: offer.company.userId,
          title: '보낸 오퍼를 내렸어요',
          reason,
          body: `지원자가 읽거나 수락할 수 없어요. ${APPEAL}`,
          path: '/offers?group=closed',
          button: '보낸 오퍼 보기',
        }
      : null;
  }

  /**
   * 로그인을 끊고 카드와 기업 확인도 거둔다. 이미 정지했으면 null.
   * 기업 확인을 취소하면 보낸 오퍼의 수락과 알림 메일도 함께 막힌다.
   */
  async suspend(
    tx: Prisma.TransactionClient,
    userId: string,
    reason: string,
  ): Promise<Notice | null> {
    const [user] = await tx.user.updateManyAndReturn({
      where: { id: userId, isAdmin: false, suspendedAt: null },
      data: { suspendedAt: new Date(), suspendReason: reason },
      select: { id: true },
    });
    if (!user) {
      // 운영자가 자기 자신이나 다른 운영자를 막아 아무도 처리할 수 없게 되는 일을 막는다.
      if (await tx.user.count({ where: { id: userId, isAdmin: true } })) {
        throw new ConflictException('운영자 계정은 정지할 수 없습니다.');
      }
      return null;
    }
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      // 방금 재발급된 토큰으로 오해하지 않게(REUSE_GRACE_MS) 오래전에 끊긴 것으로 적는다.
      data: { revokedAt: new Date(0) },
    });
    await tx.candidate.updateMany({
      where: { userId },
      data: { isPublished: false },
    });
    const company = await tx.company.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (company) {
      await this.verifications.revoke(tx, company.id, reason);
    }
    return {
      userId,
      title: '계정 이용이 정지됐어요',
      reason,
      body: `로그인할 수 없어요. ${APPEAL}`,
      path: '/terms',
      button: '이용약관 보기',
    };
  }

  /** 화면에서도 볼 수 있어서, 메일을 보내지 못해도 조치는 그대로 둔다. */
  async notify({ userId, ...notice }: Notice) {
    if (!this.sender.isEnabled) return;
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, verifiedEmails: { select: { email: true } } },
      });
      const to = verifiedAddress(user);
      if (!to) return;
      await this.sender.send({
        id: `moderation-${userId}-${Date.now()}`,
        to,
        ...moderationMail(notice, this.config.getOrThrow<string>('WEB_ORIGIN')),
      });
    } catch (error) {
      this.logger.warn(`조치 메일 실패 (${errorCode(error)})`);
    }
  }

  /** 바뀐 것이 없으면 대상이 없는지, 이미 처리했는지 나눠서 알려준다. */
  private async apply(
    kind: ModerationKind,
    id: string,
    work: (tx: Prisma.TransactionClient) => Promise<Notice | null | undefined>,
  ) {
    const notice = await this.prisma.$transaction(async (tx) => {
      const done = await work(tx);
      if (done) return done;
      const where = { id };
      const exists = await {
        CARD: () => tx.candidate.count({ where }),
        OFFER: () => tx.offer.count({ where }),
        ACCOUNT: () => tx.user.count({ where }),
      }[kind]();
      throw exists
        ? new ConflictException('이미 처리했습니다. 새로 불러와 주세요.')
        : new NotFoundException(NOT_FOUND[kind]);
    });
    await this.notify(notice);
  }

  private async findCards(range: { skip: number; take: number }) {
    const where = { removedAt: { not: null } };
    const [cards, total] = await this.prisma.$transaction(
      [
        this.prisma.candidate.findMany({
          where,
          select: {
            id: true,
            displayName: true,
            headline: true,
            removedAt: true,
            removedReason: true,
            // 고친 내용을 보고 풀지 정한다.
            cases: {
              orderBy: { position: 'asc' },
              omit: { candidateId: true, position: true },
            },
          },
          orderBy: [{ removedAt: 'desc' }, { id: 'asc' }],
          ...range,
        }),
        this.prisma.candidate.count({ where }),
      ],
      oneSnapshot,
    );
    const items = cards.map(({ removedAt, removedReason, ...card }) => ({
      id: card.id,
      at: removedAt,
      reason: removedReason,
      card,
    }));
    return [items, total] as const;
  }

  private async findOffers(range: { skip: number; take: number }) {
    const where = { removedAt: { not: null } };
    const [offers, total] = await this.prisma.$transaction(
      [
        this.prisma.offer.findMany({
          where,
          select: {
            id: true,
            position: true,
            message: true,
            firstTasks: true,
            onboarding: true,
            nextSteps: true,
            team: true,
            removedAt: true,
            removedReason: true,
            company: { select: { name: true } },
          },
          orderBy: [{ removedAt: 'desc' }, { id: 'asc' }],
          ...range,
        }),
        this.prisma.offer.count({ where }),
      ],
      oneSnapshot,
    );
    const items = offers.map(
      ({ id, removedAt, removedReason, company, ...offer }) => ({
        id,
        at: removedAt,
        reason: removedReason,
        offer: { ...offer, companyName: company.name },
      }),
    );
    return [items, total] as const;
  }

  private async findAccounts(range: { skip: number; take: number }) {
    const where = { suspendedAt: { not: null } };
    const [users, total] = await this.prisma.$transaction(
      [
        this.prisma.user.findMany({
          where,
          select: {
            id: true,
            email: true,
            role: true,
            suspendedAt: true,
            suspendReason: true,
            ...accountName,
          },
          orderBy: [{ suspendedAt: 'desc' }, { id: 'asc' }],
          ...range,
        }),
        this.prisma.user.count({ where }),
      ],
      oneSnapshot,
    );
    const items = users.map((user) => ({
      id: user.id,
      at: user.suspendedAt,
      reason: user.suspendReason,
      account: {
        email: user.email,
        role: user.role,
        name: user.company?.name ?? user.candidate?.displayName ?? null,
      },
    }));
    return [items, total] as const;
  }
}
