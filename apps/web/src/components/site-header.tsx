import Link from "next/link";

export function SiteHeader({
  onBlue = false,
  inCandidates = false,
}: {
  onBlue?: boolean;
  inCandidates?: boolean;
}) {
  return (
    <header
      className={`page-x flex h-16 items-center justify-between ${onBlue ? "bg-blue text-white" : "bg-white"}`}
    >
      <Link
        href="/"
        lang="en"
        className="flex h-11 items-center font-serif text-[22px] font-semibold tracking-tight"
      >
        SolvedBy
      </Link>
      <nav
        aria-label="주요 메뉴"
        className="flex gap-4 text-base sm:gap-6 font-medium"
      >
        <Link
          href="/#write"
          className="hidden h-11 items-center underline-offset-4 hover:underline min-[360px]:flex"
        >
          내 문제 써보기
        </Link>
        <Link
          href="/candidates"
          aria-current={inCandidates ? "true" : undefined}
          className="flex h-11 items-center decoration-2 underline-offset-8 hover:underline aria-[current=true]:text-blue aria-[current=true]:underline"
        >
          지원자 보기
        </Link>
      </nav>
    </header>
  );
}
