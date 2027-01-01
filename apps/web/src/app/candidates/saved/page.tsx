import type { Metadata } from "next";
import { Suspense } from "react";
import { RequireRole } from "@/lib/session";
import { BackToCards } from "../back-to-cards";
import { SavedCards } from "./saved-cards";

export const metadata: Metadata = {
  title: "저장한 카드",
  robots: { index: false },
};

export default function SavedCardsPage() {
  return (
    <>
      <BackToCards />
      <h1 className="display mt-2 mb-6 text-[32px] md:mb-8 md:text-[44px]">
        저장한 카드
      </h1>
      <Suspense>
        <RequireRole role="COMPANY">
          <SavedCards />
        </RequireRole>
      </Suspense>
    </>
  );
}
