import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { ChatsFrame } from "./chats-frame";

export const metadata: Metadata = { title: "대화" };

export default function ChatsLayout({ children }: LayoutProps<"/chats">) {
  return (
    <div className="flex h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex min-h-0 w-full max-w-[1480px] flex-1 flex-col">
        <Suspense
          fallback={
            <p role="status" className="page-x pt-8 text-muted">
              대화를 불러오는 중이에요…
            </p>
          }
        >
          <ChatsFrame>{children}</ChatsFrame>
        </Suspense>
      </main>
    </div>
  );
}
