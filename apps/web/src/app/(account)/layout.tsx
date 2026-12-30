import { SiteHeader } from "@/components/site-header";

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <SiteHeader />
      <main className="page-x pt-10 pb-24">
        <div className="mx-auto max-w-[420px]">{children}</div>
      </main>
    </>
  );
}
