import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { Byline } from "@/components/byline";
import { getCandidates } from "@/lib/api";
import { isJobRole, JOB_ROLES, type JobRole } from "@/lib/job-role";

export const metadata: Metadata = { title: "해결한 문제" };

const PAGE_SIZE = 12;

interface Filter {
  jobRole?: JobRole;
  skill?: string;
  page: number;
}

/** 주소에 이상한 값이 와도 오류 대신 기본 목록을 보여준다. */
function readFilter(
  params: Record<string, string | string[] | undefined>,
): Filter {
  const page = Number(params.page);
  const skill = typeof params.skill === "string" ? params.skill.trim() : "";
  return {
    jobRole: isJobRole(params.jobRole) ? params.jobRole : undefined,
    skill: skill.slice(0, 50) || undefined,
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
  };
}

function listHref({ jobRole, skill, page }: Partial<Filter>) {
  const params = new URLSearchParams();
  if (jobRole) params.set("jobRole", jobRole);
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
      <h1 className="text-[28px] leading-tight font-bold tracking-tight">
        해결한 문제
      </h1>
      <p className="mt-1 text-base text-muted">
        이력보다 먼저, 무엇을 어떻게 풀었는지 읽어 보세요.
      </p>
      <Suspense fallback={<Skeleton />}>
        <Browse searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Browse({
  searchParams,
}: Pick<PageProps<"/candidates">, "searchParams">) {
  const filter = readFilter(await searchParams);
  const { jobRole, skill } = filter;
  const tabs: [JobRole | undefined, string][] = [
    [undefined, "전체"],
    ...(Object.entries(JOB_ROLES) as [JobRole, string][]),
  ];

  return (
    <>
      <nav
        aria-label="직무"
        className="mt-6 overflow-x-auto border-b border-line"
      >
        <ul className="flex gap-4 sm:gap-6">
          {tabs.map(([role, label]) => (
            <li key={label} className="shrink-0">
              <Link
                href={listHref({ jobRole: role, skill })}
                aria-current={role === jobRole ? "page" : undefined}
                className="flex h-11 items-center border-b-2 border-transparent text-[15px] font-medium text-muted hover:text-ink aria-[current=page]:border-blue aria-[current=page]:text-ink"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Form
        action="/candidates"
        key={skill ?? ""}
        className="mt-5 flex max-w-[480px] items-center gap-2"
      >
        {jobRole && <input type="hidden" name="jobRole" value={jobRole} />}
        <label
          htmlFor="skill"
          className="mr-1 shrink-0 text-[15px] font-medium"
        >
          기술 이름
        </label>
        <input
          id="skill"
          type="search"
          name="skill"
          placeholder="예: React"
          defaultValue={skill}
          maxLength={50}
          className="h-11 min-w-0 grow border border-[#8a8fa8] px-3 text-base placeholder:text-muted"
        />
        <button className="h-11 shrink-0 bg-ink px-5 text-[15px] font-semibold text-white hover:bg-blue">
          찾기
        </button>
      </Form>
      <Suspense key={listHref(filter)} fallback={<Rows />}>
        <Results filter={filter} />
      </Suspense>
    </>
  );
}

async function Results({ filter }: { filter: Filter }) {
  const { items, total } = await getCandidates({
    ...filter,
    pageSize: PAGE_SIZE,
  });

  if (items.length === 0) {
    return (
      <div className="mt-8 bg-mist p-6">
        <p className="font-semibold">조건에 맞는 카드가 없어요.</p>
        <p className="mt-1 text-base">
          기술 이름을 줄이거나{" "}
          <Link
            href="/candidates"
            className="font-semibold text-blue underline underline-offset-4"
          >
            전체 카드
          </Link>
          를 보세요.
        </p>
      </div>
    );
  }

  const first = (filter.page - 1) * PAGE_SIZE + 1;
  const last = first + items.length - 1;
  const pageLink =
    "flex h-11 items-center border border-[#8a8fa8] px-4 font-medium hover:border-ink hover:bg-mist";
  return (
    <>
      <p className="mt-6 text-[15px] text-muted tabular-nums md:-mt-8 md:text-right">
        카드 {total}장
      </p>
      <ul className="mt-3 border-t border-line md:mt-5">
        {items.map((card) => (
          <li key={card.id} className="border-b border-line">
            <Link
              href={`/candidates/${card.id}`}
              className="group -mx-3 grid gap-x-10 gap-y-3 px-3 py-5 hover:bg-mist md:grid-cols-[1fr_190px] lg:grid-cols-[1fr_240px_200px]"
            >
              <span>
                <span className="block font-serif text-[21px] leading-snug font-semibold tracking-[-0.03em] group-hover:text-blue md:text-[23px]">
                  {card.headline}
                </span>
                <span className="mt-1.5 block text-base">{card.result}</span>
              </span>
              <span className="order-1 text-[15px] text-muted md:order-none md:hidden lg:block lg:pt-1.5">
                {card.skills.join(", ")}
              </span>
              <span className="flex items-center gap-2.5 text-[15px] md:block md:pt-1.5">
                <Byline name={card.displayName} className="font-semibold" />
                <span className="text-muted md:mt-1 md:block">
                  {JOB_ROLES[card.jobRole]}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {total > PAGE_SIZE && (
        <nav
          aria-label="페이지"
          className="mt-6 flex items-center justify-between text-[15px] tabular-nums"
        >
          <p className="text-muted">
            {total}장 중 {first}–{last}
          </p>
          <div className="flex gap-2">
            {filter.page > 1 && (
              <Link
                href={listHref({ ...filter, page: filter.page - 1 })}
                className={pageLink}
              >
                이전
              </Link>
            )}
            {last < total && (
              <Link
                href={listHref({ ...filter, page: filter.page + 1 })}
                className={pageLink}
              >
                다음
              </Link>
            )}
          </div>
        </nav>
      )}
    </>
  );
}

function Skeleton() {
  return (
    <>
      <div className="mt-6 h-[45px] border-b border-line" />
      <div className="mt-5 h-11 max-w-[480px] bg-mist" />
      <Rows />
    </>
  );
}

function Rows() {
  return (
    <div
      role="status"
      aria-label="카드를 불러오는 중"
      className="mt-14 md:mt-5"
    >
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="border-t border-line py-5">
          <div className="h-7 w-3/5 bg-mist" />
          <div className="mt-2.5 h-5 w-2/5 bg-mist" />
        </div>
      ))}
    </div>
  );
}
