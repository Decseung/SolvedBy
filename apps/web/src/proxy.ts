import { type NextRequest, NextResponse } from "next/server";

// Next는 방문자가 보낸 X-Forwarded-For를 그대로 API에 넘기고, API는 이 서버를 믿는다.
// 지우지 않으면 누구나 IP를 바꿔 가며 로그인 횟수 제한을 피할 수 있다.
export function proxy(request: NextRequest) {
  // 앞단 프록시가 이 헤더를 새로 써 주는 배포에서만 그대로 넘긴다.
  if (process.env.TRUST_FORWARDED_FOR === "true") return NextResponse.next();
  const headers = new Headers(request.headers);
  headers.delete("x-forwarded-for");
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/api/:path*", "/auth/:path*"] };
