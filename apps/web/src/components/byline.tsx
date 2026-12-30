/** 문제 문장 아래에 붙는 서명. 서비스 이름이 그대로 문장이 된다. */
export function Byline({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
        className="size-[1.15em] shrink-0 bg-green"
      >
        <path
          d="m3.5 8.3 3 3 6-6.4"
          fill="none"
          stroke="#0b0c14"
          strokeWidth="2"
        />
      </svg>
      <span lang="en">
        Solved by <span lang="ko">{name}</span>
      </span>
    </span>
  );
}
