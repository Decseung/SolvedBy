import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { Byline } from "@/components/byline";
import { getCandidate, getCandidates } from "@/lib/api";
import { JOB_ROLES, type JobRole } from "@/lib/job-role";
import { OfferBox } from "./offer-box";

// 제목과 본문이 같은 카드를 쓰므로 한 요청 안에서는 한 번만 부른다.
const loadCandidate = cache(getCandidate);

export async function generateMetadata({
  params,
}: PageProps<"/candidates/[id]">): Promise<Metadata> {
  const candidate = await loadCandidate((await params).id).catch(() => null);
  return candidate
    ? {
        title: candidate.headline,
        description: `${candidate.displayName} 님이 해결한 문제를 읽어 보세요.`,
      }
    : { title: "카드를 찾을 수 없어요" };
}

export default function CandidatePage({
  params,
}: PageProps<"/candidates/[id]">) {
  return (
    <>
      <Link
        href="/candidates"
        className="inline-flex min-h-11 items-center text-[15px] font-medium text-blue hover:underline"
      >
        목록으로
      </Link>
      <Suspense fallback={<Skeleton />}>
        <Candidate params={params} />
      </Suspense>
    </>
  );
}

async function Candidate({
  params,
}: Pick<PageProps<"/candidates/[id]">, "params">) {
  const candidate = await loadCandidate((await params).id);
  if (!candidate) notFound();

  return (
    <>
      <article className="mt-3 grid gap-10 lg:grid-cols-[42%_1fr] lg:gap-0">
        {/* 폼이 있으면 화면보다 길어져 아래쪽에 닿지 못하므로 고정하지 않는다. */}
        <div className="self-start lg:pr-12 lg:not-has-[form]:sticky lg:not-has-[form]:top-8">
          <header>
            <h1 className="font-serif text-[24px] leading-[1.32] font-semibold tracking-[-0.04em] md:text-[32px]">
              {candidate.headline}
            </h1>
            <p className="mt-4 text-[17px]">
              <Byline name={candidate.displayName} className="font-semibold" />
            </p>
          </header>

          <aside
            aria-label="지원자 정보"
            className="mt-8 max-w-[460px] bg-mist p-5 text-[15px]"
          >
            <dl className="grid gap-4">
              <div>
                <dt className="text-muted">직무</dt>
                <dd className="text-base font-semibold">
                  {JOB_ROLES[candidate.jobRole]}
                </dd>
              </div>
              {candidate.skills.length > 0 && (
                <div>
                  <dt className="text-muted">쓰는 기술</dt>
                  <dd className="flex flex-wrap gap-x-4 text-base">
                    {candidate.skills.map((skill) => (
                      <Link
                        key={skill}
                        href={`/candidates?skill=${encodeURIComponent(skill)}`}
                        className="inline-flex h-11 min-w-11 items-center font-semibold text-blue underline underline-offset-4 hover:text-ink"
                      >
                        {skill}
                      </Link>
                    ))}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-muted">연락처</dt>
                <dd className="mt-0.5 text-base">
                  지원자가 오퍼를 수락한 기업에만 공개돼요.
                </dd>
              </div>
            </dl>
          </aside>
          <OfferBox candidateId={candidate.id} />
        </div>

        <div className="grid gap-14">
          {candidate.cases.map((item) => (
            <section key={item.id} aria-labelledby={`case-${item.id}`}>
              <h2
                id={`case-${item.id}`}
                className="text-[22px] leading-snug font-bold tracking-tight"
              >
                {item.title}
              </h2>
              <dl className="mt-5 grid gap-6">
                <Step label="문제" text={item.problem} />
                <Step label="판단" text={item.decision} />
                <Step label="결과" text={item.result} strong />
                <Step label="맡은 일" text={item.myRole} />
                {item.evidenceUrl && (
                  <div className="grid gap-1 sm:grid-cols-[6rem_1fr]">
                    <dt className="font-semibold text-blue">근거</dt>
                    <dd>
                      <a
                        href={item.evidenceUrl}
                        target="_blank"
                        rel="noopener noreferrer nofollow ugc"
                        className="font-semibold break-all text-blue underline underline-offset-4"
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
      <Suspense>
        <SameRole jobRole={candidate.jobRole} exceptId={candidate.id} />
      </Suspense>
    </>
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
    <section className="mt-20 grid gap-4 border-t border-line pt-8 lg:grid-cols-[42%_1fr] lg:gap-0">
      <h2 className="text-[22px] font-bold tracking-tight">
        {JOB_ROLES[jobRole]} 지원자가 해결한 다른 문제
      </h2>
      <ul>
        {cards.slice(0, 3).map((card) => (
          <li key={card.id}>
            <Link
              href={`/candidates/${card.id}`}
              className="group -mx-3 block px-3 py-3 hover:bg-mist"
            >
              <span className="block font-serif text-[22px] leading-snug font-semibold tracking-[-0.03em] group-hover:text-blue">
                {card.headline}
              </span>
              <Byline name={card.displayName} className="mt-1 text-[15px]" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Step({
  label,
  text,
  strong = false,
}: {
  label: string;
  text: string;
  strong?: boolean;
}) {
  return (
    <div className="grid gap-1 sm:grid-cols-[6rem_1fr]">
      <dt className="font-semibold text-blue">{label}</dt>
      <dd
        className={`max-w-[38em] whitespace-pre-line ${strong ? "text-lg font-semibold" : ""}`}
      >
        {text}
      </dd>
    </div>
  );
}

function Skeleton() {
  return (
    <div role="status" aria-label="카드를 불러오는 중" className="mt-3">
      <div className="h-12 w-3/5 bg-mist" />
      <div className="mt-4 h-6 w-40 bg-mist" />
      <div className="mt-14 h-52 max-w-[760px] bg-mist" />
    </div>
  );
}
