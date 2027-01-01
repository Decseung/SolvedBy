import Link from "next/link";

export function BackToCards() {
  return (
    <Link
      href="/candidates"
      className="-ml-2 inline-flex h-11 items-center gap-1 rounded-xl pr-3 pl-1 text-base font-[550] text-muted hover:bg-face hover:text-ink"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-6 fill-none stroke-current stroke-2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m14.5 6-6 6 6 6" />
      </svg>
      목록으로
    </Link>
  );
}
