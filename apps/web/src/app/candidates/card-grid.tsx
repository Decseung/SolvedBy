import Link from "next/link";
import { Byline } from "@/components/byline";
import type { CandidateListItem } from "@/lib/api";
import { jobLabel } from "@/lib/job-role";
import { photoUrl } from "@/lib/photo";
import { CardStatesProvider } from "./card-states";
import { OfferMark, SaveButton } from "./save-button";

export const grid = "grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3";

/** 카드 둘러보기와 저장한 카드가 함께 쓰는 목록 */
export function CardGrid({ items }: { items: CandidateListItem[] }) {
  return (
    <CardStatesProvider ids={items.map((card) => card.id)}>
      <ul className={grid}>
        {items.map((card) => (
          <li key={card.id} className="relative">
            <Link
              href={`/candidates/${card.id}`}
              className="peer flex h-full flex-col overflow-hidden rounded-3xl bg-face p-6 transition-[background-color,box-shadow,translate] duration-300 ease-out hover:bg-white hover:shadow-lift motion-safe:hover:-translate-y-1 md:min-h-[248px] md:p-8"
            >
              {card.cover && (
                // eslint-disable-next-line @next/next/no-img-element -- API가 이미 줄여서 준다
                <img
                  src={photoUrl(card.cover.id, "small")}
                  alt=""
                  loading="lazy"
                  className="-mx-6 -mt-6 mb-5 aspect-video w-[calc(100%+48px)] max-w-none bg-face-deep object-cover md:-mx-8 md:-mt-8 md:mb-6 md:w-[calc(100%+64px)]"
                />
              )}
              <h2 className="text-[23px] leading-[1.36] font-bold tracking-[-0.04em] md:text-[26px]">
                {card.headline}
              </h2>
              {card.excerpt && (
                <p
                  className={`mt-2.5 text-base text-muted ${card.cover ? "line-clamp-2" : "line-clamp-4"}`}
                >
                  {card.excerpt}
                </p>
              )}
              {/* 오른쪽 아래의 저장 버튼과 겹치지 않게 자리를 비워 둔다. */}
              <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-7 pr-10 text-base">
                <Byline name={card.displayName} className="font-[650]" />
                <span className="text-muted">
                  {jobLabel(card.jobRole, card.jobDetail)}
                </span>
                <OfferMark id={card.id} />
              </span>
            </Link>
            {/* 링크 안에 버튼을 넣을 수 없어서 카드 위에 얹고, 카드가 떠오를 때 같이 움직인다. */}
            <SaveButton
              id={card.id}
              name={card.displayName}
              className="absolute right-3 bottom-3.5 transition-[background-color,translate] duration-300 ease-out motion-safe:peer-hover:-translate-y-1 md:right-5 md:bottom-5.5"
            />
          </li>
        ))}
      </ul>
    </CardStatesProvider>
  );
}
