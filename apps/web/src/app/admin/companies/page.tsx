import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { CompaniesScreen } from "./companies-screen";

export const metadata: Metadata = {
  title: "기업 확인 처리",
  robots: { index: false },
};

export default function AdminCompaniesPage() {
  return (
    <>
      <SiteHeader />
      <main className="page-x pt-8 pb-24 sm:pt-12">
        <div className="mx-auto max-w-[760px]">
          <h1 className="display text-[34px] sm:text-[44px]">기업 확인 처리</h1>
          <Suspense>
            <CompaniesScreen />
          </Suspense>
        </div>
      </main>
    </>
  );
}
