const STAGES = [
  {
    title: "카드를 공개했을 때",
    contact: "연락처 숨김",
    note: "누구나 해결한 문제를 볼 수 있지만 연락처는 나오지 않아요.",
    style: "bg-ink text-white lg:grow-[3]",
  },
  {
    title: "오퍼를 받고 답하기까지 14일",
    contact: "연락처 숨김",
    note: "제안을 읽고 천천히 정하세요. 기한이 지나면 오퍼는 저절로 닫혀요.",
    style: "bg-blue text-white lg:grow-[5]",
  },
  {
    title: "수락했을 때",
    contact: "minseo@example.com",
    note: "내가 수락한 그 기업에만 연락처가 보여요.",
    style: "bg-yellow text-ink lg:grow-[3]",
  },
];

export function ContactStages() {
  return (
    <section className="page-x py-24 lg:py-40">
      <h2 className="display enter text-[40px] md:text-[clamp(48px,6.2vw,100px)]">
        연락처는 내가 엽니다
      </h2>
      <ol
        data-ui="contact-states"
        className="mt-10 flex flex-col gap-1.5 md:mt-16 lg:flex-row"
      >
        {STAGES.map(({ title, contact, note, style }) => (
          <li
            key={title}
            className={`enter flex flex-col md:max-lg:grid md:max-lg:grid-cols-2 lg:basis-0 ${style}`}
          >
            <div className="flex min-h-[132px] flex-col justify-between gap-6 p-5 lg:min-h-[24vh]">
              <p className="text-xl leading-snug font-semibold lg:text-[26px]">
                {title}
              </p>
              <p className="text-[17px] font-medium">{contact}</p>
            </div>
            <p className="grow bg-white pt-4 pb-6 text-ink md:max-lg:px-6">
              <span className="block max-w-[22em] pr-6">{note}</span>
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
