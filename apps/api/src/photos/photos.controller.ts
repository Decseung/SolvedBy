import {
  applyDecorators,
  BadRequestException,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  PipeTransform,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import {
  AdminOnly,
  CurrentUser,
  Public,
  Roles,
} from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { UserRole } from '../generated/prisma/enums.js';
import { PHOTO_SIZES, type PhotoSize } from './photo-files.js';
import { PhotosService } from './photos.service.js';

const MAX_BYTES = 10 * 1024 * 1024;

class ParseSizePipe implements PipeTransform<string, PhotoSize> {
  transform(value: string) {
    const size = PHOTO_SIZES.find((name) => name === value);
    if (!size) throw new BadRequestException('없는 크기입니다.');
    return size;
  }
}
const Id = () => Param('id', ParseUUIDPipe);
const Size = () => Param('size', ParseSizePipe);

/** 사진을 내려주는 API. 한 화면에서 여러 장을 부르므로 횟수 제한을 넉넉히 둔다. */
const SendsPhoto = () =>
  applyDecorators(
    Get(':id/:size'),
    Throttle({ default: { limit: 1200, ttl: 60_000 } }),
    Header('Content-Type', 'image/webp'),
    Header('X-Content-Type-Options', 'nosniff'),
    // 카드를 비공개로 바꾸거나 내리면 곧 보이지 않도록 짧게만 저장해 둔다.
    Header('Cache-Control', 'private, max-age=300'),
  );

/** 공개된 카드의 글에 들어간 사진만 누구나 볼 수 있다. */
@Public()
@Controller('photos')
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  @SendsPhoto()
  async read(@Id() id: string, @Size() size: PhotoSize) {
    return new StreamableFile(
      await this.photos.read(id, size, {
        caseId: { not: null },
        candidate: { isPublished: true },
      }),
    );
  }
}

@Roles(UserRole.CANDIDATE)
@Controller('me/card/photos')
export class MyPhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Throttle({ default: { limit: 200, ttl: 60 * 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }),
  )
  @Post()
  upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    if (!file) throw new BadRequestException('사진을 골라 주세요.');
    return this.photos.upload(user.id, file.buffer);
  }

  @SendsPhoto()
  async read(
    @CurrentUser() user: AuthUser,
    @Id() id: string,
    @Size() size: PhotoSize,
  ) {
    return new StreamableFile(
      await this.photos.read(id, size, { candidate: { userId: user.id } }),
    );
  }
}

/** 운영자는 비공개이거나 내린 카드의 사진도 본다. */
@AdminOnly()
@Controller('admin/photos')
export class AdminPhotosController {
  constructor(private readonly photos: PhotosService) {}

  @SendsPhoto()
  async read(@Id() id: string, @Size() size: PhotoSize) {
    return new StreamableFile(
      await this.photos.read(id, size, { caseId: { not: null } }),
    );
  }
}
