import { SiteHeader } from "@/components/site-header";

export default function CandidatesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <SiteHeader />
      <main className="page-x mx-auto max-w-[1480px] pt-6 pb-24 md:pt-10 md:pb-32">
        {children}
      </main>
    </>
  );
}
