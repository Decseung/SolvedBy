import Link from "next/link";

export function SiteHeader({ onBlue = false }: { onBlue?: boolean }) {
  return (
    <header
      className={`page-x flex h-16 items-center justify-between ${onBlue ? "bg-blue text-white" : "bg-white"}`}
    >
      <Link
        href="/"
        lang="en"
        className="font-serif text-[22px] font-semibold tracking-tight"
      >
        SolvedBy
      </Link>
      <nav aria-label="주요 메뉴" className="flex gap-6 text-base font-medium">
        <Link
          href="/#write"
          className="hidden py-2 underline-offset-4 hover:underline sm:block"
        >
          내 문제 써보기
        </Link>
        <Link
          href="/candidates"
          className="py-2 underline-offset-4 hover:underline"
        >
          지원자 보기
        </Link>
      </nav>
    </header>
  );
}
