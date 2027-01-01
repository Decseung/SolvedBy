/** 기업이 먼저 설명하는 것. 이 항목이 생기기 전에 보낸 오퍼는 모두 null이다. */
export interface OfferDetails {
  firstTasks: string | null;
  onboarding: string | null;
  nextSteps: string | null;
  team: string | null;
}

export const OFFER_QUESTIONS: {
  name: keyof OfferDetails;
  /** 지원자가 읽는 제목 */
  label: string;
  /** 기업에 묻는 말 */
  ask: string;
  placeholder: string;
  required: boolean;
}[] = [
  {
    name: "firstTasks",
    label: "처음 맡을 일",
    ask: "들어오면 처음에 무슨 일을 하나요?",
    placeholder: "예: 첫 달에는 문의 메일에 답하며 서비스를 익혀요.",
    required: true,
  },
  {
    name: "onboarding",
    label: "일을 알려주는 방식",
    ask: "누가 어떻게 알려주나요?",
    placeholder: "예: 3년 차 담당자가 매일 30분씩 함께 봐요.",
    required: true,
  },
  {
    name: "nextSteps",
    label: "수락하면 다음은",
    ask: "수락하면 다음은 어떻게 되나요?",
    placeholder: "예: 일주일 안에 온라인 면접을 한 번 봐요. 과제는 없어요.",
    required: true,
  },
  {
    name: "team",
    label: "함께 일하는 사람",
    ask: "누구와 함께 일하나요?",
    placeholder: "예: 상담 담당 세 명과 한 팀이에요.",
    required: false,
  },
];
