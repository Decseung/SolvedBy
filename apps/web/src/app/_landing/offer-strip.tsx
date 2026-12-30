"use client";

import { useState } from "react";

type Answer = "accepted" | "declined";

const OUTCOME = {
  waiting: {
    title: "답을 기다리는 중",
    contact: "연락처 숨김",
    note: "기업은 지원자가 수락하기 전까지 연락처를 볼 수 없어요.",
  },
  accepted: {
    title: "민서 님이 수락했습니다",
    contact: "minseo@example.com",
    note: "이제 두 사람이 직접 이야기해요. 다른 기업에는 여전히 보이지 않아요.",
  },
  declined: {
    title: "민서 님이 거절했습니다",
    contact: "연락처 숨김",
    note: "연락처는 공개되지 않고, 이 기업은 다시 제안할 수 없어요.",
  },
};

/** 오퍼가 오고, 답하고, 기업에 보이는 결과까지. 눌러 볼 수 있는 예시다. */
export function OfferStrip() {
  const [answer, setAnswer] = useState<Answer>();
  const outcome = OUTCOME[answer ?? "waiting"];
  const panel =
    "flex min-h-[220px] flex-col justify-between gap-8 px-5 py-7 md:min-h-[340px] lg:p-8";
  const choice =
    "min-h-[48px] px-6 font-semibold aria-pressed:bg-green aria-pressed:text-ink";

  return (
    <section
      aria-label="오퍼 답하기 예시"
      data-ui="offer"
      className="grid md:grid-cols-3"
    >
      <div className={`bg-mist ${panel}`}>
        <div className="enter">
          <p className="font-semibold">샘플 회사가 보낸 오퍼</p>
          <p className="mt-1 text-[22px] leading-snug font-semibold">
            프론트엔드 개발자
          </p>
        </div>
        <p>
          로그인이 풀리는 원인을 찾아간 과정을 읽었습니다. 저희도 같은 문제를
          겪고 있어 이야기를 나누고 싶습니다.
        </p>
      </div>
      <div className={`bg-ink text-white ${panel}`}>
        <h2 className="enter text-[22px] leading-snug font-semibold">
          이 오퍼를 수락할까요?
        </h2>
        <div>
          <p>수락하면 샘플 회사에 연락처가 공개됩니다.</p>
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              aria-pressed={answer === "accepted"}
              onClick={() => setAnswer("accepted")}
              className={`${choice} bg-white text-ink hover:bg-green`}
            >
              수락
            </button>
            <button
              type="button"
              aria-pressed={answer === "declined"}
              onClick={() => setAnswer("declined")}
              className={`${choice} bg-coal text-white hover:bg-white hover:text-ink`}
            >
              거절
            </button>
          </div>
        </div>
      </div>
      <div aria-live="polite" className={`bg-mist-deep ${panel}`}>
        <div className="enter">
          <p className="font-semibold">{outcome.title}</p>
          <p className="mt-1 text-[22px] leading-snug font-semibold">
            {outcome.contact}
          </p>
        </div>
        <p>{outcome.note}</p>
      </div>
    </section>
  );
}
