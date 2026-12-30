import type { SessionUser } from "@/lib/session";

/** next가 같은 사이트의 경로일 때만 돌려주고, 아니면 null */
export function safeNext(next: string | null) {
  if (!next || !/^\/(?![/\\])/.test(next)) return null;
  // 브라우저는 주소 속 탭·줄바꿈을 지우므로, 해석한 결과로 다시 확인한다.
  const base = "http://same.invalid";
  const url = new URL(next, base);
  if (url.origin !== base || url.pathname.startsWith("//")) return null;
  if (url.pathname === "/login" || url.pathname === "/signup") return null;
  return url.pathname + url.search + url.hash;
}

export function destination(next: string | null, role: SessionUser["role"]) {
  return safeNext(next) ?? (role === "COMPANY" ? "/candidates" : "/me/card");
}
