import { Tick } from "./logo";

/** 카드의 주인. 체크 표시와 이름만 보여 준다. */
export function Byline({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Tick />
      {name}
    </span>
  );
}
