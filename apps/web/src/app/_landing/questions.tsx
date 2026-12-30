const QUESTIONS = [
  [
    "경력이 없어도 되나요?",
    "네. 경력 연차를 적는 칸이 없어요. 학교 과제, 팀 프로젝트, 혼자 만든 앱에서 해결한 문제면 충분해요.",
  ],
  [
    "팀에서 같이 푼 문제도 되나요?",
    "돼요. 사례마다 내가 맡은 범위를 적게 되어 있어서, 팀원이 한 일과 내가 한 일이 섞이지 않아요.",
  ],
  [
    "기업은 어떻게 연락하나요?",
    "직무와 메시지를 담아 오퍼를 보내요. 수락하면 그 기업에만 연락처가 공개되고, 그다음부터 직접 이야기하면 돼요.",
  ],
  [
    "거절하면 어떻게 되나요?",
    "연락처는 공개되지 않아요. 한 기업은 한 사람에게 한 번만 제안할 수 있어서 같은 곳에서 다시 오지도 않아요.",
  ],
  [
    "카드를 잠시 내릴 수 있나요?",
    "언제든 비공개로 바꿀 수 있어요. 바꾸는 즉시 목록과 상세 화면에서 사라지고, 쓴 내용은 그대로 남아요.",
  ],
];

export function Questions() {
  return (
    <section className="page-x bg-blue py-24 text-white lg:py-36">
      <h2 className="display enter text-[40px] md:text-[clamp(40px,4.4vw,68px)]">
        올리기 전에 궁금한 것
      </h2>
      <dl className="mt-12 grid gap-12 md:mt-20 md:gap-[72px]">
        {QUESTIONS.map(([question, answer]) => (
          <div
            key={question}
            className="enter grid gap-3 md:grid-cols-[42%_1fr] md:items-baseline"
          >
            <dt className="pr-6 text-2xl leading-tight font-semibold tracking-tight lg:text-[32px]">
              {question}
            </dt>
            <dd className="max-w-[38em] text-[17px]">{answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
