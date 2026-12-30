/** 사람인, 원티드, 잡코리아의 대분류를 신입이 고르기 쉽게 묶었다. */
export const JOB_ROLES = {
  PLANNING: "기획·전략",
  MARKETING: "마케팅·MD",
  DESIGN: "디자인",
  DEVELOPMENT: "개발·데이터",
  SALES: "영업",
  SERVICE: "고객서비스",
  HR_ADMIN: "인사·총무·법무",
  FINANCE: "회계·금융",
  LOGISTICS: "물류·무역",
  ENGINEERING: "엔지니어링·생산",
  CONSTRUCTION: "건축·시설",
  MEDICAL: "의료·바이오",
  EDUCATION: "교육",
  MEDIA: "미디어·문화",
  PUBLIC: "공공·복지",
  OTHER: "기타",
} as const;

export type JobRole = keyof typeof JOB_ROLES;

export const isJobRole = (value: unknown): value is JobRole =>
  typeof value === "string" && Object.hasOwn(JOB_ROLES, value);
