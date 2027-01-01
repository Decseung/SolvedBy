import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

const FORMATS = ['jpeg', 'png', 'webp'];
// 작은 파일이 풀리면서 메모리를 다 쓰는 일을 막는다. 요즘 휴대폰의 5천만 화소까지 받는다.
const MAX_PIXELS = 64_000_000;
const LARGE = 2000;
const SMALL = 800;

/** 방향을 바로잡고 줄여서 WebP로 바꾼다. 찍은 위치 같은 숨은 정보는 이때 모두 사라진다. */
export async function resizePhoto(input: Buffer) {
  try {
    const source = sharp(input, { limitInputPixels: MAX_PIXELS });
    const { format } = await source.metadata();
    if (!FORMATS.includes(format)) throw new Error(format);
    const fit = (size: number) =>
      source
        .clone()
        .autoOrient()
        .resize(size, size, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
    const large = await fit(LARGE);
    const small = await fit(SMALL);
    const { width, height } = large.info;
    return { width, height, large: large.data, small: small.data };
  } catch {
    throw new BadRequestException(
      '사진을 읽지 못했습니다. JPG, PNG, WebP 사진을 올려 주세요.',
    );
  }
}
