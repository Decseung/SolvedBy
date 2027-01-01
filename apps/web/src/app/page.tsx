import Link from "next/link";
import { Suspense } from "react";
import s from "./_landing/landing.module.css";
import { Logo, Tick } from "@/components/logo";
import { SiteHeader } from "@/components/site-header";
import { Latest, LatestFallback } from "./_landing/latest";
import { Story } from "./_landing/story";
import { Writer } from "./_landing/writer";

const QUESTIONS = [
  [
    "경력이 없어도 되나요?",
    "네, 어떤 직무든 신입을 위한 곳이에요. 학교, 동아리, 아르바이트에서 해본 일도 좋아요.",
  ],
  [
    "꼭 문제를 해결한 일이어야 하나요?",
    "아니요. 처음 해본 일도 좋아요. 내가 무엇을 했고 뭐가 달라졌는지만 적어 주세요.",
  ],
  [
    "카드를 올리면 연락처도 보이나요?",
    "아니요. 내가 오퍼를 수락한 기업에만 열려요.",
  ],
  ["오퍼에 바로 답해야 하나요?", "14일 안에 답하면 돼요."],
  [
    "거절한 기업이 또 제안할 수 있나요?",
    "아니요. 한 기업은 한 사람에게 한 번만 제안할 수 있어요.",
  ],
];

export default function Home() {
  return (
    <div className={s.page}>
      <SiteHeader />
      <main>
        <Story />
        <Writer />

        <section className={s.latest} aria-labelledby="latest-title">
          <div className={s.latestHead}>
            <h2 id="latest-title" className={s.h2}>
              방금 올라온 카드예요
            </h2>
            <Link href="/candidates" className={s.textLink}>
              카드 모두 보기
              <Arrow />
            </Link>
          </div>
          <Suspense fallback={<LatestFallback />}>
            <Latest />
          </Suspense>
        </section>

        <section className={s.faq} aria-labelledby="faq-title">
          <h2 id="faq-title" className={s.h2}>
            자주 묻는 것
          </h2>
          <div>
            {QUESTIONS.map(([question, answer]) => (
              <details key={question} className={s.question}>
                <summary>
                  {question}
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m6 9.5 6 6 6-6" />
                  </svg>
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={s.closing}>
          <div className={s.closingMain}>
            <div className={s.closingText}>
              <h2>
                가장 기억에 남는
                <br />
                일부터 적어 보세요
              </h2>
              <a href="#write" className={`${s.button} ${s.onGreen}`}>
                내 경험 써보기
              </a>
            </div>
            <div className={s.closingCard} aria-hidden="true">
              <p>당신이 해본 일</p>
              <span>
                <Tick />
                당신
              </span>
            </div>
          </div>
          <div className={s.closingSide}>
            <div>
              <h2>신입을 찾고 있나요?</h2>
              <p>해본 일부터 읽어 보세요.</p>
            </div>
            <Link href="/candidates" className={`${s.button} ${s.plain}`}>
              카드 둘러보기
            </Link>
          </div>
        </section>
      </main>

      <footer className={s.footer}>
        <div>
          <Logo />
          <p>해본 일로 만나는 신입과 기업</p>
        </div>
        <nav aria-label="바닥 메뉴">
          <Link href="/candidates">카드 둘러보기</Link>
          <Link href="/terms">이용약관</Link>
          <Link href="/privacy">개인정보 처리방침</Link>
          <a href="https://github.com/Decseung/SolvedBy">GitHub</a>
        </nav>
      </footer>
    </div>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="m7.5 4.5 5.5 5.5-5.5 5.5" />
    </svg>
  );
}
