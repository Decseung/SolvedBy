import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SaveJobPreferenceDto } from './save-job-preference.dto.js';

export const preferenceFields = {
  employmentTypes: true,
  regions: true,
  salaryPeriod: true,
  salaryMin: true,
  startFrom: true,
} satisfies Prisma.JobPreferenceSelect;

/** 지원자의 희망 조건. 본인과, 본인이 열어 준 기업만 본다. */
@Injectable()
export class JobPreferenceService {
  constructor(private readonly prisma: PrismaService) {}

  async find(userId: string) {
    const card = await this.prisma.candidate.findUnique({
      where: { userId },
      select: {
        preference: { select: preferenceFields },
        // 고치면 이 기업들에는 바뀐 내용이 보인다.
        _count: {
          select: {
            offers: {
              where: { preferenceOpenedAt: { not: null }, removedAt: null },
            },
          },
        },
      },
    });
    if (!card) throw new NotFoundException('아직 작성한 카드가 없습니다.');
    return { preference: card.preference, openedCount: card._count.offers };
  }

  async save(userId: string, dto: SaveJobPreferenceDto) {
    const { salaryPeriod = null, salaryMin = null, startFrom } = dto;
    if ((salaryPeriod === null) !== (salaryMin === null)) {
      throw new BadRequestException('희망 급여는 기준과 금액을 함께 적습니다.');
    }
    const data = {
      employmentTypes: dto.employmentTypes,
      regions: dto.regions,
      salaryPeriod,
      salaryMin,
      startFrom: startFrom || null,
    };
    const isEmpty =
      data.employmentTypes.length === 0 &&
      data.regions.length === 0 &&
      salaryMin === null &&
      data.startFrom === null;

    await this.prisma.$transaction(async (tx) => {
      // 여는 일과 지우는 일이 겹치지 않게 카드를 잠근다.
      const candidateId = await lockCandidate(tx, userId);
      if (!candidateId) {
        throw new NotFoundException('아직 작성한 카드가 없습니다.');
      }
      if (!isEmpty) {
        await tx.jobPreference.upsert({
          where: { candidateId },
          create: { ...data, candidateId },
          update: data,
        });
        return;
      }
      await tx.jobPreference.deleteMany({ where: { candidateId } });
      // 그대로 두면 나중에 새로 적은 조건이 묻지도 않고 열린다.
      await tx.offer.updateMany({
        where: { candidateId, preferenceOpenedAt: { not: null } },
        data: { preferenceOpenedAt: null },
      });
    });
    return this.find(userId);
  }
}

/** 이 사람의 카드를 끝날 때까지 잠그고 번호를 돌려준다. */
export async function lockCandidate(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  const [card] = await tx.$queryRaw<({ id: string } | undefined)[]>`
    SELECT "id" FROM "Candidate" WHERE "userId" = ${userId}::uuid FOR UPDATE`;
  return card?.id;
}
