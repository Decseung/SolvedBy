import { SiteHeader } from "@/components/site-header";

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <SiteHeader />
      <main className="page-x pt-8 pb-24 sm:pt-16">
        <div className="mx-auto max-w-[420px]">{children}</div>
      </main>
    </>
  );
}
