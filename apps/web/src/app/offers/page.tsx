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
      <main className="page-x pt-6 pb-24">
        <div className="max-w-[760px]">
          <Suspense fallback={<p role="status">오퍼를 불러오는 중이에요…</p>}>
            <RequireRole>
              <OfferList />
            </RequireRole>
          </Suspense>
        </div>
      </main>
    </>
  );
}
