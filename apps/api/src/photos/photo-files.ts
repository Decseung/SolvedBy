import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const PHOTO_SIZES = ['small', 'large'] as const;
export type PhotoSize = (typeof PHOTO_SIZES)[number];

/**
 * 사진 파일을 두는 곳. 지금은 이 컴퓨터의 폴더에 둔다.
 * 사진 저장소(S3 등)로 옮길 때는 이 파일만 바꾸면 된다.
 */
@Injectable()
export class PhotoFiles {
  private readonly dir: string;

  constructor(config: ConfigService) {
    this.dir = resolve(config.get<string>('UPLOAD_DIR') || 'uploads');
  }

  async save(id: string, files: Record<PhotoSize, Buffer>) {
    await mkdir(this.dir, { recursive: true });
    await Promise.all(
      PHOTO_SIZES.map((size) => writeFile(this.path(id, size), files[size])),
    );
  }

  /** 파일이 없으면 null */
  async read(id: string, size: PhotoSize) {
    try {
      return await readFile(this.path(id, size));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  /** 이미 없어도 오류가 나지 않는다. */
  async remove(id: string) {
    await Promise.all(
      PHOTO_SIZES.map((size) => rm(this.path(id, size), { force: true })),
    );
  }

  private path(id: string, size: PhotoSize) {
    return join(this.dir, `${id}-${size}.webp`);
  }
}
