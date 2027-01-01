import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { CompanyScreen } from "./company-screen";

export const metadata: Metadata = { title: "내 회사" };

export default function MyCompanyPage() {
  return (
    <>
      <SiteHeader />
      <main className="page-x pt-8 pb-24 sm:pt-12">
        <div className="mx-auto max-w-[640px]">
          <h1 className="display text-[34px] sm:text-[44px]">내 회사</h1>
          <p className="mt-2 mb-8 text-muted sm:mb-10">
            지원자가 오퍼와 함께 읽어요.
          </p>
          <Suspense>
            <CompanyScreen />
          </Suspense>
        </div>
      </main>
    </>
  );
}
