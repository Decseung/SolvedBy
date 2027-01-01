import type { CompanyInfo } from "@/lib/session";

/** 지원자가 오퍼에서 보는 회사 소개. 아직 적지 않은 회사면 아무것도 그리지 않는다. */
export function CompanyAbout({
  company,
}: {
  company: Pick<CompanyInfo, "intro" | "location" | "website">;
}) {
  const { intro, location, website } = company;
  if (!intro) return null;
  return (
    <>
      <p className="whitespace-pre-line">{intro}</p>
      {(location || website) && (
        <p className="mt-1 flex flex-wrap items-center gap-x-4 text-base text-muted">
          {location && <span>{location}</span>}
          {website && (
            <a
              href={website}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              className="inline-flex min-h-11 items-center break-all underline underline-offset-4 hover:text-brand"
            >
              {/* 어디로 가는지 숨길 수 없게 주소를 그대로 보여준다. */}
              {website.replace(/^https?:\/\//i, "").replace(/\/$/, "")}
            </a>
          )}
        </p>
      )}
    </>
  );
}
