import { Transform } from 'class-transformer';

/** 대소문자나 공백만 다른 이메일로 두 번 가입하지 못하게 통일한다. */
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const NormalizeEmail = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  );
