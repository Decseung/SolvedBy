import Link from "next/link";
import { Byline } from "@/components/byline";
import { getCandidates } from "@/lib/api";
import { LeadStory } from "./lead-story";

const LEADS = 4;

export function MastheadFallback() {
  return (
    <div aria-hidden="true" className="masthead">
      <div className="bg-white" />
      <div className="bg-yellow" />
      <div className="bg-ink" />
    </div>
  );
}

/** 공개된 카드로 채운 첫 화면 띠. 카드가 모자라면 글쓰기 안내가 그 자리를 채운다. */
export async function Masthead() {
  const cards = await getCandidates({ pageSize: LEADS + 2 })
    .then((page) => page.items)
    .catch(() => []);
  const leads = cards.slice(0, Math.max(1, Math.min(LEADS, cards.length - 2)));
  const sides = cards.slice(leads.length, leads.length + 2);
  const tones = [
    "bg-yellow text-ink hover:bg-white",
    "bg-ink text-white hover:bg-coal",
  ];

  return (
    <div data-ui="solved-cards" className="masthead load">
      {leads.length > 0 ? (
        <LeadStory stories={leads} />
      ) : (
        <WritePrompt tone="bg-white text-ink hover:bg-mist" />
      )}
      {tones.map((tone, i) => {
        const card = sides[i];
        return card ? (
          <Link
            key={card.id}
            href={`/candidates/${card.id}`}
            className={`flex flex-col justify-between gap-4 p-5 lg:p-6 ${tone}`}
          >
            <span className="font-serif text-[19px] leading-[1.4] font-semibold tracking-[-0.03em] text-balance lg:text-[23px]">
              {card.headline}
            </span>
            <Byline name={card.displayName} className="text-[15px]" />
          </Link>
        ) : (
          <WritePrompt key={tone} tone={tone} />
        );
      })}
    </div>
  );
}

function WritePrompt({ tone }: { tone: string }) {
  return (
    <a
      href="#write"
      className={`flex items-end p-5 font-serif text-[23px] leading-snug font-semibold lg:p-6 ${tone}`}
    >
      여기에 당신이 해결한 문제를 써 보세요
    </a>
  );
}
