import { SiteHeader } from "@/components/site-header";

export default function CandidatesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <SiteHeader inCandidates />
      <main className="page-x pt-6 pb-24">{children}</main>
    </>
  );
}
