import { Transform } from 'class-transformer';

const trim = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** 앞뒤 공백을 없앤다. 공백만 있는 값이 필수 검사를 통과하지 못하게 한다. */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? value.map(trim) : trim(value),
  );
