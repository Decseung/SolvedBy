import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { ModerationScreen } from "./moderation-screen";

export const metadata: Metadata = {
  title: "조치한 것",
  robots: { index: false },
};

export default function AdminModerationPage() {
  return (
    <>
      <SiteHeader />
      <main className="page-x pt-8 pb-24 sm:pt-12">
        <div className="mx-auto max-w-[760px]">
          <h1 className="display text-[34px] sm:text-[44px]">조치한 것</h1>
          <Suspense>
            <ModerationScreen />
          </Suspense>
        </div>
      </main>
    </>
  );
}
