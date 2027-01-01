import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { errorCode } from '../mail/error-code.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PhotoFiles, type PhotoSize } from './photo-files.js';
import { resizePhoto } from './resize-photo.js';

const MINUTE_MS = 60_000;
// 글을 저장하지 않고 올려만 둔 사진을 두는 기간. 개인정보 처리방침과 같아야 한다.
const UNUSED_MS = 7 * 24 * 60 * MINUTE_MS;
/** 카드 하나에 둘 수 있는 사진 수. 경험 10개에 20장씩 */
const MAX_PER_CARD = 200;
const BATCH_SIZE = 100;

@Injectable()
export class PhotosService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PhotosService.name);
  private timer?: NodeJS.Timeout;
  private running: Promise<void> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: PhotoFiles,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      this.running ??= this.cleanUp()
        .catch((error: unknown) => {
          this.logger.error(`사진을 지우지 못함 (${errorCode(error)})`);
        })
        .finally(() => {
          this.running = null;
        });
    }, MINUTE_MS);
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }

  async upload(userId: string, file: Buffer) {
    const card = await this.prisma.candidate.findUnique({
      where: { userId },
      select: { id: true, _count: { select: { photos: true } } },
    });
    if (!card) throw new NotFoundException('기본 정보를 먼저 저장해 주세요.');
    if (card._count.photos >= MAX_PER_CARD) {
      throw new ConflictException(
        `사진은 카드마다 ${MAX_PER_CARD}장까지 올릴 수 있습니다.`,
      );
    }
    const { width, height, ...files } = await resizePhoto(file);
    // 기록을 먼저 남긴다. 파일을 쓰다 멈춰도 기록이 있어서 나중에 함께 지울 수 있다.
    const photo = await this.prisma.cardPhoto.create({
      data: { candidateId: card.id, width, height },
      select: { id: true, width: true, height: true },
    });
    try {
      await this.files.save(photo.id, files);
    } catch (error) {
      await this.prisma.cardPhoto.deleteMany({ where: { id: photo.id } });
      throw error;
    }
    return photo;
  }

  /** 볼 수 있는 사람인지는 where로 정한다. 볼 수 없으면 없는 사진과 똑같이 답한다. */
  async read(id: string, size: PhotoSize, where: Prisma.CardPhotoWhereInput) {
    const photo = await this.prisma.cardPhoto.findFirst({
      where: { ...where, id },
      select: { id: true },
    });
    const file = photo && (await this.files.read(id, size));
    if (!file) throw new NotFoundException('사진을 찾을 수 없습니다.');
    return file;
  }

  /**
   * 쓰지 않는 사진의 기록과, 기록이 지워진 사진의 파일을 지운다.
   * 기록이 지워지면 DB가 DeletedPhoto에 번호를 남긴다. 탈퇴처럼 한꺼번에 지워져도 빠지지 않는다.
   */
  async cleanUp(now = new Date()) {
    await this.prisma.cardPhoto.deleteMany({
      where: {
        caseId: null,
        createdAt: { lt: new Date(now.getTime() - UNUSED_MS) },
      },
    });
    const deleted = await this.prisma.deletedPhoto.findMany({
      take: BATCH_SIZE,
    });
    for (const { id } of deleted) {
      await this.files.remove(id);
      await this.prisma.deletedPhoto.deleteMany({ where: { id } });
    }
  }
}
