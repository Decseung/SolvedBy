import Link from "next/link";
import { getCandidates } from "@/lib/api";
import { jobLabel } from "@/lib/job-role";
import s from "./landing.module.css";
import { Tick } from "@/components/logo";

export function LatestFallback() {
  return (
    <div className={s.cards} role="status" aria-label="카드를 불러오는 중">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className={s.cardGhost} />
      ))}
    </div>
  );
}

export async function Latest() {
  const cards = await getCandidates({ pageSize: 5 })
    .then((page) => page.items)
    .catch(() => null);

  if (!cards?.length) {
    return (
      <div className={s.empty}>
        <p>
          {cards
            ? "아직 공개된 카드가 없어요. 첫 카드의 주인공이 되어 보세요."
            : "지금은 카드를 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요."}
        </p>
        {cards && (
          <a href="#write" className={`${s.button} ${s.primary}`}>
            내 경험 써보기
          </a>
        )}
      </div>
    );
  }
  return (
    <ul className={s.cards} aria-label="최근 공개된 카드">
      {cards.map((card, i) => (
        <li key={card.id}>
          <Link href={`/candidates/${card.id}`} className={s.realCard}>
            <h3>{card.headline}</h3>
            {i < 2 && card.excerpt && <p>{card.excerpt}</p>}
            <span className={s.realMeta}>
              <span className={s.byline}>
                <Tick />
                <span>{card.displayName}</span>
              </span>
              <span>{jobLabel(card.jobRole, card.jobDetail)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
