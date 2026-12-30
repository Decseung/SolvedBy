import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { CardScreen } from "./card-screen";

export const metadata: Metadata = { title: "내 카드" };

export default function MyCardPage() {
  return (
    <>
      <SiteHeader />
      <main className="page-x pt-6 pb-24">
        <h1 className="text-[28px] leading-tight font-bold tracking-tight">
          내 카드
        </h1>
        <p className="mt-1 text-base text-muted">
          해결한 문제를 적어 두면 기업이 읽고 오퍼를 보내요.
        </p>
        <Suspense>
          <CardScreen />
        </Suspense>
      </main>
    </>
  );
}
