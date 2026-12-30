import Link from "next/link";
import { Byline } from "@/components/byline";
import { getCandidates } from "@/lib/api";
import { JOB_ROLES } from "@/lib/job-role";

export function Latest({ children }: { children: React.ReactNode }) {
  const tab = "flex h-14 items-center px-4 font-medium";
  return (
    <section className="page-x bg-mist py-24 lg:py-36">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 className="display enter text-[38px] md:text-[clamp(40px,4.4vw,68px)]">
          방금 올라온 해결 기록
        </h2>
        <Link
          href="/candidates"
          className="button enter bg-ink text-white hover:bg-blue"
        >
          모두 보기
        </Link>
      </div>
      <div className="mt-10 grid gap-6 md:mt-14 md:grid-cols-[150px_1fr] md:gap-10">
        <nav aria-label="직무별로 보기">
          <ul className="grid grid-cols-2 gap-1.5 md:grid-cols-1">
            <li>
              <span aria-current="true" className={`${tab} bg-ink text-white`}>
                전체
              </span>
            </li>
            {Object.entries(JOB_ROLES).map(([role, label]) => (
              <li key={role}>
                <Link
                  href={`/candidates?jobRole=${role}`}
                  className={`${tab} bg-mist-deep hover:bg-yellow`}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {children}
      </div>
    </section>
  );
}

export function LatestFallback() {
  return (
    <div aria-hidden="true" className="grid gap-1.5">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-[88px] bg-white" />
      ))}
    </div>
  );
}

export async function LatestList() {
  const cards = await getCandidates({ pageSize: 5 })
    .then((page) => page.items)
    .catch(() => null);

  if (!cards?.length) {
    return (
      <p className="self-start bg-white p-6 text-[17px]">
        {cards
          ? "아직 공개된 카드가 없어요. 첫 번째 해결 기록을 기다리고 있어요."
          : "지금은 카드를 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요."}
      </p>
    );
  }
  return (
    <ul data-ui="latest-cards" className="grid content-start gap-1.5">
      {cards.map((card) => (
        <li key={card.id} className="enter">
          <Link
            href={`/candidates/${card.id}`}
            className="grid min-h-[88px] items-center gap-x-6 gap-y-1.5 bg-white p-5 hover:bg-yellow md:grid-cols-[1fr_11rem]"
          >
            <span>
              <span className="block font-serif text-[22px] leading-snug font-semibold tracking-[-0.03em]">
                {card.headline}
              </span>
              <span className="mt-1 block text-base">{card.result}</span>
            </span>
            <span className="flex items-center gap-3 text-base md:block">
              <Byline name={card.displayName} className="font-medium" />
              <span className="md:mt-0.5 md:block">
                {JOB_ROLES[card.jobRole]}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
