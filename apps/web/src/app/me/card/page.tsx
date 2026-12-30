import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { CardScreen } from "./card-screen";

export const metadata: Metadata = { title: "내 카드" };

export default function MyCardPage() {
  return (
    <>
      <SiteHeader />
      <main className="page-x pt-8 pb-24 sm:pt-12">
        <div className="mx-auto max-w-[1120px]">
          <h1 className="display text-[34px] sm:text-[44px]">내 카드</h1>
          <p className="mt-2 mb-8 text-muted sm:mb-10">짧게 써도 괜찮아요.</p>
          <Suspense>
            <CardScreen />
          </Suspense>
        </div>
      </main>
    </>
  );
}
