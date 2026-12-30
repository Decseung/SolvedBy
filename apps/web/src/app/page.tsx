import Link from "next/link";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { ContactStages } from "./_landing/contact-stages";
import { Latest, LatestFallback, LatestList } from "./_landing/latest";
import { Masthead, MastheadFallback } from "./_landing/masthead";
import { OfferStrip } from "./_landing/offer-strip";
import { Questions } from "./_landing/questions";
import { Signature } from "./_landing/signature";
import { Writer } from "./_landing/writer";
import { WriterNameProvider } from "./_landing/writer-name";

export default function Home() {
  return (
    <WriterNameProvider>
      <SiteHeader onBlue />
      <main>
        <section className="bg-blue text-white">
          <Suspense fallback={<MastheadFallback />}>
            <Masthead />
          </Suspense>
          <div className="page-x grid gap-8 pt-9 pb-12 md:grid-cols-[42%_1fr] md:gap-0 md:pt-12 md:pb-14">
            <div className="order-2 flex flex-wrap items-center gap-x-6 gap-y-3 md:order-none md:flex-col md:items-start md:justify-end">
              <Link
                href="/candidates"
                className="button load bg-green text-ink hover:bg-white"
                style={{ "--i": 4 } as React.CSSProperties}
              >
                해결한 문제 보러 가기
              </Link>
              <a
                href="#write"
                className="load py-2 font-medium underline underline-offset-4 hover:text-yellow"
                style={{ "--i": 5 } as React.CSSProperties}
              >
                내 문제 써보기
              </a>
            </div>
            <div>
              <h1 className="display text-[clamp(42px,6.9vw,116px)]">
                <span
                  className="load block"
                  style={{ "--i": 1 } as React.CSSProperties}
                >
                  해결한 문제가{" "}
                </span>
                <span
                  className="load block"
                  style={{ "--i": 2 } as React.CSSProperties}
                >
                  이력서가 됩니다
                </span>
              </h1>
              <p
                className="load mt-6 max-w-[31em] text-lg leading-relaxed text-balance lg:text-[22px]"
                style={{ "--i": 3 } as React.CSSProperties}
              >
                신입 개발자가 해결한 문제를 카드로 올리면, 그 카드를 본 기업이
                먼저 오퍼를 보냅니다.
              </p>
            </div>
          </div>
        </section>

        <Writer />
        <ContactStages />
        <Latest>
          <Suspense fallback={<LatestFallback />}>
            <LatestList />
          </Suspense>
        </Latest>
        <Questions />
        <OfferStrip />

        <section className="page-x grid gap-8 bg-yellow py-16 md:grid-cols-[42%_1fr] md:gap-0 lg:py-24">
          <p className="enter order-2 max-w-[24em] self-end pr-8 text-[17px] md:order-none">
            사람을 찾고 있다면{" "}
            <Link
              href="/candidates"
              className="font-semibold underline underline-offset-4 hover:text-blue"
            >
              지원자들이 해결한 문제
            </Link>
            부터 읽어 보세요.
          </p>
          <div>
            <h2 className="display enter text-[38px] md:text-[clamp(40px,4.4vw,68px)]">
              문제 하나면 시작됩니다
            </h2>
            <a
              href="#write"
              className="button enter mt-8 bg-ink text-white hover:bg-blue"
            >
              내 문제 써보기
            </a>
          </div>
        </section>
      </main>

      <footer className="page-x bg-ink pt-10 pb-8 text-white">
        <div className="flex flex-wrap justify-between gap-x-10 gap-y-1 text-base">
          <p className="flex min-h-11 items-center">
            해결한 문제로 신입 개발자를 찾는 곳, SolvedBy
          </p>
          <div className="flex gap-6">
            <Link
              href="/candidates"
              className="flex h-11 items-center underline-offset-4 hover:underline"
            >
              지원자 보기
            </Link>
            <a
              href="https://github.com/Decseung/SolvedBy"
              className="flex h-11 items-center underline-offset-4 hover:underline"
            >
              GitHub
            </a>
          </div>
        </div>
        <div className="mt-20 lg:mt-28">
          <Signature />
        </div>
      </footer>
    </WriterNameProvider>
  );
}
