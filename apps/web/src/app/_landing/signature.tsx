"use client";

import { useWriterName } from "./writer-name";

/** 페이지 끝의 큰 서명. 위에서 이름을 썼으면 그 이름으로 끝난다. */
export function Signature() {
  const [name] = useWriterName();
  const signed = name.trim() || "당신";
  // 한글은 글자 폭이 넓어서 이름 길이에 맞춰 한 줄에 들어갈 크기를 구한다.
  const size = Math.min(15, 90 / (4.7 + signed.length * 0.95));
  return (
    <p
      className="display whitespace-nowrap"
      style={{ fontSize: `${size.toFixed(2)}vw` }}
    >
      <span lang="en">Solved by</span> {signed}
    </p>
  );
}
