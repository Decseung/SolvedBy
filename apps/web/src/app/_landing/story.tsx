"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import s from "./landing.module.css";
import { Logo } from "@/components/logo";
import {
  Accepted,
  AnswerDialog,
  ArrivedOffer,
  Deadline,
  Letter,
  OfferList,
  ProblemCard,
  SentOffers,
  WriteForm,
} from "./pieces";

const STEPS = [
  {
    id: "card",
    title: ["해본 일을 적으면", "카드가 돼요"],
    text: "상황, 한 일, 결과만 적어 보세요.",
    piece: <WriteForm />,
  },
  {
    id: "offer",
    title: ["읽어 본 기업이", "먼저 말을 걸어요"],
    text: "한 기업은 한 번만 제안할 수 있어요.",
    piece: <Letter />,
  },
  {
    id: "answer",
    title: ["답은 14일 안에", "내가 정해요"],
    text: "화면의 수락 버튼을 눌러 보세요.",
    piece: (
      <>
        <Deadline />
        <AnswerDialog next="#opened-flow" />
      </>
    ),
  },
  {
    id: "opened",
    title: ["수락한 기업에만", "연락처가 열려요"],
    text: "이제 둘이 직접 이야기하면 돼요.",
    piece: <SentOffers />,
  },
];

/**
 * 첫 화면부터 연락처가 열릴 때까지 제품 화면 하나가 이야기를 끌고 간다.
 * 넓은 화면에서는 한 화면이 고정된 채 장면마다 글과 무대의 자리가 바뀌고,
 * 좁거나 낮은 화면과 스크립트가 없는 환경에서는 글과 조각이 차례로 놓인다.
 */
export function Story() {
  const [step, setStep] = useState(0);
  const root = useRef<HTMLElement>(null);
  const marks = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // 화면 한가운데를 지나는 단계를 지금 단계로 본다.
    const observer = new IntersectionObserver(
      (entries) => {
        const pinned = marks.current!.offsetHeight > 0;
        const hit = entries.find(
          (entry) =>
            entry.isIntersecting &&
            marks.current!.contains(entry.target) === pinned,
        );
        if (hit) setStep(Number((hit.target as HTMLElement).dataset.step));
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    root
      .current!.querySelectorAll("[data-step]")
      .forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={root}
      className={s.story}
      data-at={step}
      aria-label="SolvedBy 소개"
    >
      {/* 고정된 동안 스크롤 위치를 장면으로 바꿔 주는 빈 구간 */}
      <div ref={marks} className={s.marks}>
        <div data-step={0} />
        {STEPS.map(({ id }, i) => (
          <div key={id} id={id} data-step={i + 1} />
        ))}
      </div>
      <div className={s.pin}>
        <div className={s.steps}>
          <div
            className={`${s.step} ${s.hero}`}
            data-step={0}
            data-on={step === 0}
          >
            <div className={s.words}>
              <h1 className={s.h1}>
                <span>해본 일을 올리면 </span>
                <span>기업이 먼저 제안해요</span>
              </h1>
              <p className={s.lead}>
                신입이 이력 대신 해본 일로 말하는 곳이에요.
              </p>
              <div className={s.actions}>
                <a href="#write" className={`${s.button} ${s.primary}`}>
                  내 경험 써보기
                </a>
                <Link href="/candidates" className={`${s.button} ${s.plain}`}>
                  카드 둘러보기
                </Link>
              </div>
            </div>
            <div className={s.inlineHero} role="group" aria-label="예시 카드">
              <ProblemCard />
              <ArrivedOffer />
            </div>
          </div>
          {STEPS.map(({ id, title, text, piece }, i) => (
            <div
              key={id}
              id={`${id}-flow`}
              className={s.step}
              data-step={i + 1}
              data-on={step === i + 1}
            >
              <div className={s.words}>
                <h2 className={s.h2}>
                  <span>{title[0]} </span>
                  <span>{title[1]}</span>
                </h2>
                <p className={s.stepText}>{text}</p>
              </div>
              <div
                className={s.inlinePiece}
                data-piece={id}
                role="group"
                aria-label="예시 화면"
              >
                {piece}
              </div>
            </div>
          ))}
        </div>
        <Stage step={step} />
      </div>
    </section>
  );
}

function Stage({ step }: { step: number }) {
  const on = (index: number) => ({
    "data-on": step === index,
    inert: step !== index,
  });
  // 마지막 장면의 창은 오퍼를 보낸 기업이 보는 화면이다.
  const tabs = step < 4 ? ["내 카드", "오퍼"] : ["카드 둘러보기", "보낸 오퍼"];
  return (
    <div className={s.stage} role="group" aria-label="예시 화면">
      <div className={s.ground}>
        <div className={s.glow} />
      </div>
      <div className={s.world}>
        <div className={s.screenWindow}>
          <div className={s.siteBar} aria-hidden="true">
            <Logo />
            <span data-now={step < 2}>{tabs[0]}</span>
            <span data-now={step >= 2}>{tabs[1]}</span>
          </div>
          <div className={s.screen} {...on(0)}>
            <ProblemCard />
          </div>
          <div className={s.screen} {...on(1)}>
            <p className={s.screenTitle}>해본 일 적기</p>
            <WriteForm />
          </div>
          <div className={s.screen} {...on(2)}>
            <p className={s.screenTitle}>받은 오퍼</p>
            <OfferList />
          </div>
          <div className={s.screen} {...on(3)}>
            <p className={s.screenTitle}>받은 오퍼</p>
            <OfferList single />
            <div className={s.dim} />
            <AnswerDialog next="#opened" />
          </div>
          <div className={s.screen} {...on(4)}>
            <p className={s.screenTitle}>보낸 오퍼</p>
            <SentOffers />
          </div>
        </div>
        <div className={`${s.float} ${s.floatOffer}`} {...on(0)}>
          <ArrivedOffer />
        </div>
        <div className={`${s.float} ${s.floatCard}`} {...on(1)}>
          <ProblemCard />
        </div>
        <div className={`${s.float} ${s.floatLetter}`} {...on(2)}>
          <Letter />
        </div>
        <div className={`${s.float} ${s.floatDeadline}`} {...on(3)}>
          <Deadline />
        </div>
        <div className={`${s.float} ${s.floatAccepted}`} {...on(4)}>
          <Accepted />
        </div>
      </div>
    </div>
  );
}
