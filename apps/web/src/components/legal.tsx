import { SiteHeader } from "@/components/site-header";

export const legalLink =
  "font-semibold text-brand underline underline-offset-4 hover:text-brand-deep";

/** 이용약관과 개인정보 처리방침이 함께 쓰는 틀. 꼭 알아야 할 것을 맨 위에 모은다. */
export function LegalPage({
  title,
  effectiveDate,
  summary,
  children,
}: {
  title: string;
  effectiveDate: string;
  summary: string[];
  children: React.ReactNode;
}) {
  return (
    <>
      <SiteHeader />
      <main className="page-x pt-8 pb-24 sm:pt-12">
        <div className="mx-auto max-w-[760px]">
          <h1 className="display text-[34px] sm:text-[44px]">{title}</h1>
          <p className="mt-2 text-muted">{effectiveDate}부터 적용해요.</p>
          <ul className="mt-8 grid gap-2 rounded-[28px] bg-brand-soft p-6 text-lg sm:p-8">
            {summary.map((text) => (
              <li key={text} className="font-semibold">
                {text}
              </li>
            ))}
          </ul>
          {children}
        </div>
      </main>
    </>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-14 leading-[1.7]">
      <h2 className="mb-3 text-2xl font-bold tracking-[-0.035em]">{title}</h2>
      {children}
    </section>
  );
}
