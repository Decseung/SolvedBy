import type { Metadata } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { SessionProvider } from "@/lib/session";

export const metadata: Metadata = {
  title: {
    default: "SolvedBy | 해본 일로 만나는 신입과 기업",
    template: "%s | SolvedBy",
  },
  description:
    "신입이 해본 일을 카드로 올리면, 그 카드를 본 기업이 먼저 오퍼를 보내요.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" data-scroll-behavior="smooth">
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
