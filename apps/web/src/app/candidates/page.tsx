import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { Byline } from "@/components/byline";
import { getCandidates } from "@/lib/api";
import { isJobDetail, isJobRole, jobLabel, type JobRole } from "@/lib/job-role";
import { RolePicker } from "./role-picker";

export const metadata: Metadata = { title: "이런 일을 해봤어요" };

const PAGE_SIZE = 12;

interface Filter {
  jobRole?: JobRole;
  jobDetail?: string;
  skill?: string;
  page: number;
}

/** 주소에 이상한 값이 와도 오류 대신 기본 목록을 보여준다. */
function readFilter(
  params: Record<string, string | string[] | undefined>,
): Filter {
  const page = Number(params.page);
  const skill = typeof params.skill === "string" ? params.skill.trim() : "";
  const { jobRole, jobDetail } = params;
  const role = isJobRole(jobRole) ? jobRole : undefined;
  return {
    jobRole: role,
    jobDetail: role && isJobDetail(role, jobDetail) ? jobDetail : undefined,
    skill: skill.slice(0, 50) || undefined,
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
  };
}

function listHref({ jobRole, jobDetail, skill, page }: Partial<Filter>) {
  const params = new URLSearchParams();
  if (jobRole) params.set("jobRole", jobRole);
  if (jobDetail) params.set("jobDetail", jobDetail);
  if (skill) params.set("skill", skill);
  if (page && page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/candidates?${query}` : "/candidates";
}

export default function CandidatesPage({
  searchParams,
}: PageProps<"/candidates">) {
  return (
    <>
      <h1 className="display text-[32px] md:text-[44px]">이런 일을 해봤어요</h1>
      <Suspense fallback={<Skeleton />}>
        <Browse searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const bar = "mt-5 grid grid-cols-1 gap-2 md:mt-7 md:flex md:gap-3";

async function Browse({
  searchParams,
}: Pick<PageProps<"/candidates">, "searchParams">) {
  const filter = readFilter(await searchParams);
  const { jobRole, jobDetail, skill } = filter;

  return (
    <>
      <div className={bar}>
        <RolePicker jobRole={jobRole} jobDetail={jobDetail} skill={skill} />
        <Form
          action="/candidates"
          key={skill ?? ""}
          className="flex h-[60px] items-center rounded-2xl bg-face pr-2 pl-5 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-brand md:max-w-[460px] md:grow"
        >
          {jobRole && <input type="hidden" name="jobRole" value={jobRole} />}
          {jobDetail && (
            <input type="hidden" name="jobDetail" value={jobDetail} />
          )}
          <label htmlFor="skill" className="shrink-0 text-base font-[650]">
            잘 다루는 것
          </label>
          <input
            id="skill"
            type="search"
            name="skill"
            placeholder="예: 엑셀"
            defaultValue={skill}
            maxLength={50}
            className="h-full min-w-0 grow px-2.5 text-base font-[550] outline-none placeholder:font-normal placeholder:text-hint"
          />
          <button className="h-11 shrink-0 rounded-xl bg-face-deep px-4 text-base font-[650] hover:bg-line">
            찾기
          </button>
        </Form>
      </div>
      <Suspense key={listHref(filter)} fallback={<Cards />}>
        <Results filter={filter} />
      </Suspense>
    </>
  );
}

const grid = "grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3";

async function Results({ filter }: { filter: Filter }) {
  const { jobRole, skill, page } = filter;
  const { items, total } = await getCandidates({
    ...filter,
    pageSize: PAGE_SIZE,
  });
  const filtered = Boolean(jobRole || skill);

  if (items.length === 0) {
    const pastEnd = total > 0;
    return (
      <div className="mt-6 rounded-3xl bg-face px-6 py-12 md:mt-8 md:px-12 md:py-20">
        <h2 className="display text-2xl md:text-[32px]">
          {pastEnd
            ? "이 쪽에는 카드가 없어요"
            : filtered
              ? "맞는 카드가 아직 없어요"
              : "아직 공개된 카드가 없어요"}
        </h2>
        {!pastEnd && filtered && (
          <p className="mt-3 text-muted">
            {skill
              ? "더 짧은 말로 찾거나 전체 카드를 보세요."
              : "다른 직무를 고르거나 전체 카드를 보세요."}
          </p>
        )}
        {(pastEnd || filtered) && (
          <Link
            href={pastEnd ? listHref({ ...filter, page: 1 }) : "/candidates"}
            className="button mt-7 bg-face-deep hover:bg-line"
          >
            {pastEnd ? "첫 쪽 보기" : "전체 카드 보기"}
          </Link>
        )}
      </div>
    );
  }

  const pageLink = "button bg-face-deep hover:bg-line";
  return (
    <>
      <p className="mt-3 mb-1 flex min-h-11 flex-wrap items-center gap-x-4 text-base text-muted tabular-nums md:mt-5">
        카드 {total}장
        {filtered && (
          <Link
            href="/candidates"
            className="inline-flex h-11 items-center font-[650] text-brand underline-offset-4 hover:underline"
          >
            조건 지우기
          </Link>
        )}
      </p>
      <ul className={grid}>
        {items.map((card) => (
          <li key={card.id}>
            <Link
              href={`/candidates/${card.id}`}
              className="flex h-full flex-col rounded-3xl bg-face p-6 transition-[background-color,box-shadow,translate] duration-300 ease-out hover:bg-white hover:shadow-lift motion-safe:hover:-translate-y-1 md:min-h-[248px] md:p-8"
            >
              <h2 className="text-[23px] leading-[1.36] font-bold tracking-[-0.04em] md:text-[26px]">
                {card.headline}
              </h2>
              {card.result && (
                <p className="mt-2.5 line-clamp-2 text-base text-muted">
                  {card.result}
                </p>
              )}
              <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-7 text-base">
                <Byline name={card.displayName} className="font-[650]" />
                <span className="text-muted">
                  {jobLabel(card.jobRole, card.jobDetail)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {total > PAGE_SIZE && (
        <nav
          aria-label="페이지"
          className="mt-10 flex items-center justify-center gap-5 text-base tabular-nums"
        >
          {page > 1 && (
            <Link
              href={listHref({ ...filter, page: page - 1 })}
              className={pageLink}
            >
              이전
            </Link>
          )}
          <p className="text-muted">
            <span className="font-[650] text-ink">{page}</span> /{" "}
            {Math.ceil(total / PAGE_SIZE)}쪽
          </p>
          {page * PAGE_SIZE < total && (
            <Link
              href={listHref({ ...filter, page: page + 1 })}
              className={pageLink}
            >
              다음
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

function Skeleton() {
  return (
    <>
      <div className={bar}>
        <div className="h-[60px] rounded-2xl bg-face md:w-[210px]" />
        <div className="h-[60px] rounded-2xl bg-face md:max-w-[460px] md:grow" />
      </div>
      <Cards />
    </>
  );
}

function Cards() {
  return (
    <div role="status" aria-label="카드를 불러오는 중">
      <div className="mt-3 mb-1 h-11 md:mt-5" />
      <div className={grid}>
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="h-[208px] rounded-3xl bg-face p-6 md:h-[248px] md:p-8"
          >
            <div className="h-7 w-4/5 rounded-lg bg-face-deep" />
            <div className="mt-4 h-5 w-3/5 rounded-lg bg-face-deep" />
          </div>
        ))}
      </div>
    </div>
  );
}
