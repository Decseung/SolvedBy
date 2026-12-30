/** 해냈다는 뜻의 체크. 로고와 이름표가 함께 쓴다. */
export function Tick({ className = "size-[1.3em]" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-tick=""
      className={`shrink-0 ${className}`}
    >
      <rect width="24" height="24" rx="7.5" className="fill-brand-bright" />
      <path
        d="m6.8 12.4 3.6 3.6 6.9-7.6"
        fill="none"
        stroke="#fff"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** compact이면 좁은 화면에서 체크 표시만 남긴다. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span
      lang="en"
      data-logo=""
      className="inline-flex items-center gap-2 text-xl font-[750] tracking-[-0.035em]"
    >
      <Tick />
      <span className={compact ? "max-sm:hidden" : undefined}>SolvedBy</span>
    </span>
  );
}
