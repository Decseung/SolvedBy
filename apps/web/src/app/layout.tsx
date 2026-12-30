import type { Metadata } from "next";
import { Hahmlet } from "next/font/google";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { SessionProvider } from "@/lib/session";

const hahmlet = Hahmlet({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-hahmlet",
});

export const metadata: Metadata = {
  title: {
    default: "SolvedBy | 해결한 문제로 찾는 신입 개발자",
    template: "%s | SolvedBy",
  },
  description:
    "신입 개발자가 해결한 문제를 카드로 올리면, 그 카드를 본 기업이 먼저 오퍼를 보냅니다.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={hahmlet.variable}>
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
