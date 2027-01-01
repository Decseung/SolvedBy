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

/**
 * 직무마다 고를 수 있는 세부 직무. 원티드의 직무 목록에서 신입이 지원할 만한 것을 골랐다.
 * 카드에는 왼쪽 코드만 저장하므로 이름은 바꿔도 되지만 코드는 바꾸면 안 된다.
 * apps/api/src/common/job-details.ts와 코드가 같아야 한다(API 테스트가 확인한다).
 */
export const JOB_DETAILS: Record<JobRole, Record<string, string>> = {
  PLANNING: {
    "service-planner": "서비스 기획",
    "product-manager": "PM·PO",
    "business-development": "사업개발",
    strategy: "전략 기획",
    operations: "운영 매니저",
    consultant: "컨설턴트",
    "game-planner": "게임 기획",
  },
  MARKETING: {
    "content-marketer": "콘텐츠 마케팅",
    "performance-marketer": "퍼포먼스 마케팅",
    "brand-marketer": "브랜드 마케팅",
    "social-marketer": "SNS 마케팅",
    "crm-marketer": "CRM 마케팅",
    "ad-planner": "광고 기획",
    pr: "홍보·PR",
    merchandiser: "상품기획·MD",
  },
  DESIGN: {
    "ui-ux": "UI·UX 디자인",
    graphic: "그래픽 디자인",
    brand: "브랜드 디자인",
    motion: "영상·모션 디자인",
    "product-design": "제품 디자인",
    editorial: "편집 디자인",
    fashion: "패션 디자인",
    interior: "공간·인테리어",
  },
  DEVELOPMENT: {
    frontend: "프론트엔드",
    backend: "서버·백엔드",
    mobile: "모바일 앱",
    "data-analyst": "데이터 분석",
    "data-engineer": "데이터 엔지니어",
    ai: "AI·머신러닝",
    infra: "인프라·DevOps",
    security: "정보보호",
    qa: "QA·테스트",
    game: "게임 개발",
  },
  SALES: {
    b2b: "기업영업",
    technical: "기술영업",
    overseas: "해외영업",
    "customer-success": "고객 성공",
    "sales-management": "영업 관리",
    medical: "제약·의료기기 영업",
  },
  SERVICE: {
    cs: "고객상담·CS",
    store: "매장 관리",
    "store-staff": "판매·매장 직원",
    "service-operation": "서비스 운영",
    food: "조리·음료",
    travel: "여행·호텔",
    beauty: "뷰티",
  },
  HR_ADMIN: {
    hr: "인사",
    recruiter: "채용",
    training: "교육·HRD",
    labor: "노무",
    "general-affairs": "총무",
    "office-support": "사무보조",
    legal: "법무",
  },
  FINANCE: {
    accounting: "회계",
    finance: "재무",
    tax: "세무",
    investment: "투자·증권",
    insurance: "보험",
    banking: "은행·금융 영업",
  },
  LOGISTICS: {
    logistics: "물류 관리",
    warehouse: "입·출고 관리",
    trade: "무역 사무",
    purchasing: "구매",
    distribution: "유통 관리",
    transport: "운송·배송",
  },
  ENGINEERING: {
    mechanical: "기계 설계",
    electrical: "전기·전자",
    automation: "로봇·자동화",
    process: "공정",
    quality: "품질 관리",
    production: "생산 관리",
    semiconductor: "반도체·디스플레이",
    safety: "환경·안전",
  },
  CONSTRUCTION: {
    architecture: "건축 설계",
    "site-management": "시공·현장 관리",
    civil: "토목",
    "interior-construction": "실내건축",
    "facility-management": "시설 관리",
  },
  MEDICAL: {
    nurse: "간호",
    therapist: "치료·재활",
    pharmacy: "약무",
    "clinical-trial": "임상시험",
    "bio-research": "바이오 연구",
    "hospital-admin": "병원 행정·코디네이터",
  },
  EDUCATION: {
    instructor: "강사",
    teacher: "교사",
    childcare: "유치원·보육",
    "education-planning": "교육 기획",
    "school-staff": "교직원",
  },
  MEDIA: {
    producer: "PD",
    "video-editor": "영상 편집",
    editor: "에디터",
    writer: "작가",
    photographer: "사진",
    sound: "음향",
    translation: "통·번역",
    "exhibition-event": "전시·공연 기획",
  },
  PUBLIC: {
    "social-worker": "사회복지사",
    counselor: "상담",
    "public-official": "공무원",
    "public-institution": "공공기관 사무",
    care: "요양·돌봄",
  },
  OTHER: {},
};

/** 세부 직무가 있으면 그 이름, 없으면 큰 직무 이름 */
export const jobLabel = (jobRole: JobRole, jobDetail?: string | null) =>
  (jobDetail && JOB_DETAILS[jobRole][jobDetail]) || JOB_ROLES[jobRole];

/** 그 직무에 속한 세부 직무인지 */
export const isJobDetail = (
  jobRole: JobRole,
  value: unknown,
): value is string =>
  typeof value === "string" && Object.hasOwn(JOB_DETAILS[jobRole], value);
