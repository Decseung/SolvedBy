import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { RequireRole } from "@/lib/session";
import { OfferList } from "./offer-list";

export const metadata: Metadata = { title: "오퍼" };

export default function OffersPage() {
  return (
    <>
      <SiteHeader />
      <main className="page-x pt-8 pb-24 sm:pt-12">
        <div className="mx-auto max-w-[760px]">
          <Suspense
            fallback={
              <p role="status" className="text-muted">
                오퍼를 불러오는 중이에요…
              </p>
            }
          >
            <RequireRole>
              <OfferList />
            </RequireRole>
          </Suspense>
        </div>
      </main>
    </>
  );
}
