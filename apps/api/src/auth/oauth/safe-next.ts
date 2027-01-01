const BASE = 'http://same.invalid';
// 쿠키 하나에 담을 수 있는 크기를 넘지 않게 한다.
const MAX_LENGTH = 1000;

/** next가 같은 사이트의 경로일 때만 돌려주고, 아니면 null */
export function safeNext(next: unknown) {
  if (typeof next !== 'string' || next.length > MAX_LENGTH) return null;
  if (!/^\/(?![/\\])/.test(next)) return null;
  // 브라우저는 주소 속 탭·줄바꿈을 지우므로, 같은 규칙으로 해석한 결과로 다시 확인한다.
  const url = URL.parse(next, BASE);
  if (!url || url.origin !== BASE || url.pathname.startsWith('//')) return null;
  const path = url.pathname + url.search + url.hash;
  return path.length > MAX_LENGTH ? null : path;
}
