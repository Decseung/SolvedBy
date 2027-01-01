export const EMPLOYMENT_TYPES = {
  FULL_TIME: "정규직",
  CONTRACT: "계약직",
  INTERN: "인턴",
  PART_TIME: "아르바이트",
} as const;
export type EmploymentType = keyof typeof EMPLOYMENT_TYPES;

/** unit은 입력 칸 하나가 뜻하는 금액이다. 연봉과 월급은 만 원 단위로 적는다. */
export const SALARY_PERIODS = {
  YEAR: { label: "연봉", unit: 10_000 },
  MONTH: { label: "월급", unit: 10_000 },
  HOUR: { label: "시급", unit: 1 },
} as const;
export type SalaryPeriod = keyof typeof SALARY_PERIODS;

/** 이 항목들이 생기기 전에 보낸 오퍼는 모두 null이다. */
export interface OfferTerms {
  employmentType: EmploymentType | null;
  workplace: string | null;
  salaryPeriod: SalaryPeriod | null;
  /** 원 단위 */
  salaryMin: number | null;
  salaryMax: number | null;
}

/** 예: 연봉 3,200만~3,600만 원, 시급 12,000원 */
export function salaryText(
  period: SalaryPeriod,
  min: number,
  max: number | null,
) {
  const inTenThousands =
    period !== "HOUR" && min % 10_000 === 0 && (max ?? 0) % 10_000 === 0;
  const amount = (won: number) =>
    inTenThousands
      ? `${(won / 10_000).toLocaleString("ko-KR")}만`
      : won.toLocaleString("ko-KR");
  const range =
    max !== null && max > min ? `${amount(min)}~${amount(max)}` : amount(min);
  return `${SALARY_PERIODS[period].label} ${range}${inTenThousands ? " 원" : "원"}`;
}

/** 급여, 고용 형태, 근무지 순서로 적힌 것만 돌려준다. */
export function termList(offer: OfferTerms) {
  const { employmentType, workplace, salaryPeriod, salaryMin } = offer;
  return [
    {
      label: "급여",
      text:
        salaryPeriod &&
        salaryMin &&
        salaryText(salaryPeriod, salaryMin, offer.salaryMax),
    },
    {
      label: "고용 형태",
      text: employmentType && EMPLOYMENT_TYPES[employmentType],
    },
    { label: "근무지", text: workplace },
  ].filter((term): term is { label: string; text: string } =>
    Boolean(term.text),
  );
}
