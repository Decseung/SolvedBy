import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { toSkillKeys } from '../common/skill-keys.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SaveCardDto } from './dto/save-card.dto.js';
import { SaveCaseDto } from './dto/save-case.dto.js';

const MAX_CASES = 10;

interface LockedCard {
  id: string;
  isPublished: boolean;
  contactEmail: string;
  removedAt: Date | null;
}

@Injectable()
export class MyCardService {
  constructor(private readonly prisma: PrismaService) {}

  async find(userId: string) {
    const card = await this.prisma.candidate.findUnique({
      where: { userId },
      omit: { userId: true, skillKeys: true },
      include: {
        cases: {
          orderBy: { position: 'asc' },
          omit: { candidateId: true, position: true },
        },
      },
    });
    if (!card) throw new NotFoundException('아직 작성한 카드가 없습니다.');
    return card;
  }

  async save(userId: string, dto: SaveCardDto) {
    const data = {
      ...dto,
      // 빠졌으면 지운다. 그대로 두면 큰 직무만 바꿨을 때 옛 세부 직무가 남는다.
      jobDetail: dto.jobDetail ?? null,
      skillKeys: toSkillKeys(dto.skills),
    };
    await this.prisma.$transaction(async (tx) => {
      const card = await this.lockCard(tx, userId);
      // 공개 중인 카드의 연락처는 언제나 인증된 이메일이어야 한다.
      if (
        card?.isPublished &&
        card.contactEmail !== dto.contactEmail &&
        !(await this.isVerified(tx, userId, dto.contactEmail))
      ) {
        throw new ConflictException(
          '공개 중에는 인증한 이메일로만 바꿀 수 있습니다.',
        );
      }
      await tx.candidate.upsert({
        where: { userId },
        create: { ...data, userId },
        update: data,
        select: { id: true },
      });
    });
    return this.find(userId);
  }

  async setPublication(userId: string, isPublished: boolean) {
    await this.withLockedCard(userId, async (tx, card) => {
      if (isPublished && card.removedAt) {
        throw new ConflictException('운영자가 내린 카드라 공개할 수 없습니다.');
      }
      // 요청이 들어온 뒤에 정지됐을 수 있다. 카드를 잠근 다음에 봐야 정지한 계정의 카드가 공개되지 않는다.
      if (
        isPublished &&
        (await tx.user.count({
          where: { id: userId, suspendedAt: { not: null } },
        })) > 0
      ) {
        throw new ConflictException('이용이 정지된 계정입니다.');
      }
      if (isPublished && (await this.countCases(tx, card.id)) === 0) {
        throw new ConflictException('경험을 하나 이상 작성해 주세요.');
      }
      if (
        isPublished &&
        !(await this.isVerified(tx, userId, card.contactEmail))
      ) {
        throw new ConflictException('연락받을 이메일을 먼저 인증해 주세요.');
      }
      await tx.candidate.update({
        where: { id: card.id },
        data: { isPublished },
      });
    });
    return this.find(userId);
  }

  async addCase(userId: string, dto: SaveCaseDto) {
    await this.withLockedCard(userId, async (tx, card) => {
      if ((await this.countCases(tx, card.id)) >= MAX_CASES) {
        throw new ConflictException(
          `경험은 ${MAX_CASES}개까지 작성할 수 있습니다.`,
        );
      }
      const last = await tx.problemCase.aggregate({
        where: { candidateId: card.id },
        _max: { position: true },
      });
      await tx.problemCase.create({
        data: {
          ...dto,
          candidateId: card.id,
          position: (last._max.position ?? -1) + 1,
        },
      });
    });
    return this.find(userId);
  }

  async updateCase(userId: string, caseId: string, dto: SaveCaseDto) {
    // 주인까지 조건에 넣어서, 남의 경험은 없는 경험과 똑같이 처리된다.
    const { count } = await this.prisma.problemCase.updateMany({
      where: { id: caseId, candidate: { userId } },
      data: { ...dto, evidenceUrl: dto.evidenceUrl ?? null },
    });
    if (count === 0) throw new NotFoundException('해당 경험이 없습니다.');
    return this.find(userId);
  }

  async removeCase(userId: string, caseId: string) {
    await this.withLockedCard(userId, async (tx, card) => {
      const { count } = await tx.problemCase.deleteMany({
        where: { id: caseId, candidateId: card.id },
      });
      if (count === 0) throw new NotFoundException('해당 경험이 없습니다.');
      // 여기서 오류를 던지면 위의 삭제도 함께 취소된다.
      if (card.isPublished && (await this.countCases(tx, card.id)) === 0) {
        throw new ConflictException(
          '공개 중인 카드에는 경험이 하나 이상 필요합니다.',
        );
      }
    });
    return this.find(userId);
  }

  /**
   * 카드 한 줄을 잠그고 작업한다. 같은 카드에 대한 다른 작업은 끝날 때까지 기다리므로,
   * 공개와 마지막 경험 삭제가 동시에 와도 "경험 없는 공개 카드"가 생기지 않는다.
   */
  private withLockedCard(
    userId: string,
    work: (tx: Prisma.TransactionClient, card: LockedCard) => Promise<void>,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const card = await this.lockCard(tx, userId);
      if (!card) throw new NotFoundException('아직 작성한 카드가 없습니다.');
      await work(tx, card);
    });
  }

  private async lockCard(tx: Prisma.TransactionClient, userId: string) {
    const [card] = await tx.$queryRaw<(LockedCard | undefined)[]>`
      SELECT "id", "isPublished", "contactEmail", "removedAt" FROM "Candidate"
      WHERE "userId" = ${userId}::uuid FOR UPDATE`;
    return card;
  }

  private async isVerified(
    tx: Prisma.TransactionClient,
    userId: string,
    email: string,
  ) {
    return (await tx.verifiedEmail.count({ where: { userId, email } })) > 0;
  }

  private countCases(tx: Prisma.TransactionClient, candidateId: string) {
    return tx.problemCase.count({ where: { candidateId } });
  }
}
