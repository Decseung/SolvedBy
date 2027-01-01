import { ValidateBy } from 'class-validator';

const WEIGHTS = [1, 3, 7, 1, 3, 7, 1, 3, 5];

/** 마지막 숫자는 앞 아홉 자리로 계산한 값이라, 국세청에 묻기 전에 잘못 적은 번호를 걸러낼 수 있다. */
export function isBusinessNumber(value: unknown) {
  if (typeof value !== 'string' || !/^[0-9]{10}$/.test(value)) return false;
  const digits = [...value].map(Number);
  const sum = WEIGHTS.reduce((acc, weight, i) => acc + digits[i] * weight, 0);
  const total = sum + Math.floor((digits[8] * 5) / 10);
  return (10 - (total % 10)) % 10 === digits[9];
}

export const IsBusinessNumber = () =>
  ValidateBy({
    name: 'isBusinessNumber',
    validator: {
      validate: isBusinessNumber,
      defaultMessage: () => '사업자등록번호를 확인해 주세요.',
    },
  });
