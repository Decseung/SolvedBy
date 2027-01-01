import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { AccountScreen } from "./account-screen";

export const metadata: Metadata = { title: "내 계정" };

export default function MyAccountPage() {
  return (
    <>
      <SiteHeader />
      <main className="page-x pt-8 pb-24 sm:pt-12">
        <div className="mx-auto max-w-[640px]">
          <h1 className="display text-[34px] sm:text-[44px]">내 계정</h1>
          <Suspense>
            <AccountScreen />
          </Suspense>
        </div>
      </main>
    </>
  );
}
