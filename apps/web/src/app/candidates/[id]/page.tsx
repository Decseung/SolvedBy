import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { Byline } from "@/components/byline";
import { getCandidate, getCandidates } from "@/lib/api";
import { JOB_ROLES, jobLabel, type JobRole } from "@/lib/job-role";
import { BackToCards } from "../back-to-cards";
import { CardStatesProvider } from "../card-states";
import { SaveButton } from "../save-button";
import { ModerateCard } from "./moderate-card";
import { OfferBox } from "./offer-box";
import { ReportCard } from "./report-card";

// 제목과 본문이 같은 카드를 쓰므로 한 요청 안에서는 한 번만 부른다.
const loadCandidate = cache(getCandidate);

export async function generateMetadata({
  params,
}: PageProps<"/candidates/[id]">): Promise<Metadata> {
  const candidate = await loadCandidate((await params).id).catch(() => null);
  return candidate
    ? {
        title: candidate.headline,
        description: `${candidate.displayName} 님이 해본 일을 읽어 보세요.`,
      }
    : { title: "카드를 찾을 수 없어요" };
}

export default function CandidatePage({
  params,
}: PageProps<"/candidates/[id]">) {
  return (
    <>
      <BackToCards />
      <Suspense fallback={<Skeleton />}>
        <Candidate params={params} />
      </Suspense>
    </>
  );
}

const columns =
  "mt-5 grid gap-16 md:mt-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-20";
const stepLabel = "text-base font-bold text-brand";

async function Candidate({
  params,
}: Pick<PageProps<"/candidates/[id]">, "params">) {
  const candidate = await loadCandidate((await params).id);
  if (!candidate) notFound();

  return (
    <CardStatesProvider ids={[candidate.id]}>
      <div className={columns}>
        <article className="min-w-0">
          <header>
            <h1 className="display text-[34px] md:text-[52px]">
              {candidate.headline}
            </h1>
            <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-lg md:mt-6 md:text-xl">
              <Byline name={candidate.displayName} className="font-[650]" />
              <span className="text-muted">
                {jobLabel(candidate.jobRole, candidate.jobDetail)}
              </span>
            </p>
            {candidate.skills.length > 0 && (
              <div className="mt-8">
                <h2 id="skills" className="text-base text-muted">
                  잘 다루는 것
                </h2>
                <ul
                  aria-labelledby="skills"
                  className="mt-2 flex flex-wrap gap-2"
                >
                  {candidate.skills.map((skill) => (
                    <li key={skill}>
                      <Link
                        href={`/candidates?skill=${encodeURIComponent(skill)}`}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-face px-4 py-2 text-base font-[550] hover:bg-face-deep"
                      >
                        {skill}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </header>

          <div className="mt-16 grid max-w-[720px] gap-24 md:mt-24 md:gap-32">
            {candidate.cases.map((item) => (
              <section key={item.id} aria-labelledby={`case-${item.id}`}>
                <h2
                  id={`case-${item.id}`}
                  className="display text-[26px] md:text-[32px]"
                >
                  {item.title}
                </h2>
                <dl className="mt-8 grid gap-10 md:mt-10 md:gap-12">
                  <Step label="상황" text={item.problem} />
                  <Step label="한 일" text={item.decision} />
                  <div className="rounded-3xl bg-face p-6 md:p-9">
                    <dt className={stepLabel}>결과</dt>
                    <dd
                      className={`mt-2 whitespace-pre-line ${
                        // 짧은 결과만 크게 보여준다. 긴 글이 전부 굵으면 읽기 어렵다.
                        item.result.length <= 100
                          ? "text-[22px] leading-normal font-bold tracking-[-0.035em] md:text-[27px]"
                          : "text-lg leading-[1.75] md:text-[19px]"
                      }`}
                    >
                      {item.result}
                    </dd>
                  </div>
                  <Step label="맡은 부분" text={item.myRole} />
                  {item.evidenceUrl && (
                    <div>
                      <dt className={stepLabel}>참고 링크</dt>
                      <dd className="mt-1">
                        <a
                          href={item.evidenceUrl}
                          target="_blank"
                          rel="noopener noreferrer nofollow ugc"
                          className="inline-flex min-h-11 items-center break-all underline underline-offset-4 hover:text-brand"
                        >
                          {item.evidenceUrl}
                        </a>
                      </dd>
                    </div>
                  )}
                </dl>
              </section>
            ))}
          </div>
        </article>

        {/* 창이 낮으면 폼 아래쪽에 닿지 못하므로 따라오지 않게 한다. */}
        <aside
          aria-label="오퍼"
          className="self-start [@media(min-width:64rem)_and_(min-height:1080px)]:sticky [@media(min-width:64rem)_and_(min-height:1080px)]:top-[92px]"
        >
          <OfferBox candidateId={candidate.id} />
          <SaveButton
            id={candidate.id}
            name={candidate.displayName}
            withText
            className="mt-3 w-full bg-face text-base font-[650]"
          />
          <p className="mt-5 px-1 text-base text-muted first:mt-0">
            연락처는 오퍼를 수락한 기업에만 공개돼요.
          </p>
          <ModerateCard key={candidate.id} id={candidate.id} />
        </aside>
        <ReportCard id={candidate.id} name={candidate.displayName} />
      </div>
      <Suspense>
        <SameRole jobRole={candidate.jobRole} exceptId={candidate.id} />
      </Suspense>
    </CardStatesProvider>
  );
}

async function SameRole({
  jobRole,
  exceptId,
}: {
  jobRole: JobRole;
  exceptId: string;
}) {
  // 부가 정보라서 못 불러와도 본문은 그대로 보여준다.
  const cards = await getCandidates({ jobRole, pageSize: 4 })
    .then((page) => page.items.filter((card) => card.id !== exceptId))
    .catch(() => []);
  if (cards.length === 0) return null;

  return (
    <section className="mt-24 md:mt-36">
      <h2 className="display text-[26px] md:text-[32px]">
        {JOB_ROLES[jobRole]} 카드 더 보기
      </h2>
      <ul className="mt-6 grid gap-3 md:mt-8 md:grid-cols-3 md:gap-4">
        {cards.slice(0, 3).map((card) => (
          <li key={card.id}>
            <Link
              href={`/candidates/${card.id}`}
              className="flex h-full flex-col rounded-3xl bg-face p-6 transition-[background-color,box-shadow,translate] duration-300 ease-out hover:bg-white hover:shadow-lift motion-safe:hover:-translate-y-1"
            >
              <h3 className="text-[21px] leading-[1.38] font-bold tracking-[-0.035em]">
                {card.headline}
              </h3>
              <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-6 text-base">
                <Byline name={card.displayName} className="font-[650]" />
                <span className="text-muted">
                  {jobLabel(card.jobRole, card.jobDetail)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Step({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <dt className={stepLabel}>{label}</dt>
      <dd className="mt-2 text-lg leading-[1.75] whitespace-pre-line md:text-[19px]">
        {text}
      </dd>
    </div>
  );
}

function Skeleton() {
  return (
    <div role="status" aria-label="카드를 불러오는 중" className={columns}>
      <div>
        <div className="h-11 w-4/5 rounded-xl bg-face md:h-16" />
        <div className="mt-6 h-7 w-44 rounded-lg bg-face" />
        <div className="mt-16 h-72 max-w-[720px] rounded-3xl bg-face md:mt-24" />
      </div>
      <div className="h-[204px] rounded-[28px] bg-face max-lg:hidden" />
    </div>
  );
}
