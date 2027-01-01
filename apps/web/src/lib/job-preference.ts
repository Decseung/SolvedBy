import {
  EMPLOYMENT_TYPES,
  type EmploymentType,
  type OfferTerms,
  type SalaryPeriod,
  salaryText,
} from "./offer-terms";

/** 희망 근무지로 고를 수 있는 곳. API의 common/regions.ts와 같아야 한다. */
export const REGIONS = [
  "재택",
  "서울",
  "경기",
  "인천",
  "강원",
  "대전",
  "세종",
  "충북",
  "충남",
  "광주",
  "전북",
  "전남",
  "대구",
  "경북",
  "부산",
  "울산",
  "경남",
  "제주",
];

export interface JobPreference {
  employmentTypes: EmploymentType[];
  regions: string[];
  salaryPeriod: SalaryPeriod | null;
  /** 원 단위. 이 금액부터 */
  salaryMin: number | null;
  startFrom: string | null;
}

/** 적은 것만 오퍼의 조건과 같은 순서로 돌려준다. */
export function preferenceList(preference: JobPreference) {
  const { employmentTypes, regions, salaryPeriod, salaryMin } = preference;
  return [
    {
      label: "급여",
      text:
        salaryPeriod &&
        salaryMin &&
        `${salaryText(salaryPeriod, salaryMin, null)}부터`,
    },
    {
      label: "고용 형태",
      text: employmentTypes.map((type) => EMPLOYMENT_TYPES[type]).join(", "),
    },
    { label: "근무지", text: regions.join(", ") },
    { label: "시작할 수 있는 때", text: preference.startFrom },
  ].filter((item): item is { label: string; text: string } =>
    Boolean(item.text),
  );
}

const FULL_NAMES: Record<string, string> = {
  충청북도: "충북",
  충청남도: "충남",
  전라북도: "전북",
  전라남도: "전남",
  경상북도: "경북",
  경상남도: "경남",
};
const SUFFIX = /(특별시|광역시|특별자치시|특별자치도|시|도)$/;

/** 자유롭게 적은 근무지에서 지역 이름을 찾는다. "세종대로" 같은 길 이름은 지역으로 보지 않는다. */
function regionsIn(workplace: string) {
  const words = workplace.split(/[\s,/·()]+/).filter(Boolean);
  const names = words.map((word) =>
    /^(재택|원격)/.test(word)
      ? "재택"
      : (FULL_NAMES[word] ?? word.replace(SUFFIX, "")),
  );
  return names.filter(
    (name, index) =>
      REGIONS.includes(name) &&
      // 경기도 광주시는 광주광역시가 아니다.
      !(name === "광주" && names[index - 1] === "경기"),
  );
}

/** 희망 조건에 맞는지. 견줄 수 없으면 null, 희망을 적지 않은 항목은 넣지 않는다. */
export function compareTerms(offer: OfferTerms, wish: JobPreference) {
  const fits: Record<string, boolean | null> = {
    급여:
      offer.salaryMin !== null &&
      wish.salaryMin !== null &&
      offer.salaryPeriod === wish.salaryPeriod
        ? (offer.salaryMax ?? offer.salaryMin) >= wish.salaryMin
        : null,
    "고용 형태":
      offer.employmentType &&
      wish.employmentTypes.includes(offer.employmentType),
    근무지: null,
  };
  const regions = regionsIn(offer.workplace ?? "");
  if (regions.length > 0) {
    fits["근무지"] = regions.some((region) => wish.regions.includes(region));
  }
  return new Map(
    preferenceList(wish)
      .filter(({ label }) => label in fits)
      .map(({ label, text }) => [label, { wish: text, fits: fits[label] }]),
  );
}
