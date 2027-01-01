import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { ReportsScreen } from "./reports-screen";

export const metadata: Metadata = {
  title: "신고 처리",
  robots: { index: false },
};

export default function AdminReportsPage() {
  return (
    <>
      <SiteHeader />
      <main className="page-x pt-8 pb-24 sm:pt-12">
        <div className="mx-auto max-w-[760px]">
          <h1 className="display text-[34px] sm:text-[44px]">신고 처리</h1>
          <Suspense>
            <ReportsScreen />
          </Suspense>
        </div>
      </main>
    </>
  );
}
