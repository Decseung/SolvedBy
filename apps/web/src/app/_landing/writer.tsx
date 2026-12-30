"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Byline } from "@/components/byline";
import { saveCardDraft, type CardDraft } from "@/lib/card-draft";
import { useWriterName } from "./writer-name";

const EXAMPLE = {
  headline: "자꾸 풀리는 로그인을 고쳤어요",
  problem: "여러 화면이 동시에 토큰을 새로 받으면서 로그인이 풀렸습니다.",
  decision: "요청을 막지 않고, 겹친 재발급을 하나로 합쳤습니다.",
  result: "여러 요청이 한꺼번에 와도 로그인이 유지됩니다.",
};
type Field = keyof typeof EXAMPLE;

const QUESTIONS: { field: Field; label: string; max: number }[] = [
  { field: "headline", label: "무엇을 해결했나요?", max: 40 },
  { field: "problem", label: "어떤 문제였나요?", max: 120 },
  { field: "decision", label: "왜 그렇게 풀었나요?", max: 120 },
  { field: "result", label: "무엇이 달라졌나요?", max: 120 },
];

export function Writer() {
  const id = useId();
  const [text, setText] = useState(EXAMPLE);
  const [name, setName] = useWriterName();
  const shown = (field: Field) => text[field].trim() || EXAMPLE[field];
  // 고치지 않은 예시는 남의 경험이라 카드로 옮기지 않는다.
  const keepDraft = () => {
    const draft: CardDraft = {};
    for (const { field } of QUESTIONS) {
      const value = text[field].trim();
      if (value && value !== EXAMPLE[field]) draft[field] = value;
    }
    if (name.trim()) draft.displayName = name.trim();
    saveCardDraft(draft);
  };
  const input =
    "mt-1.5 w-full resize-none bg-coal px-4 py-3 text-[17px] leading-normal text-white placeholder:text-blue-soft hover:bg-[#262938] focus-visible:outline-offset-0";

  return (
    <section
      id="write"
      aria-labelledby={`${id}-title`}
      className="grid md:grid-cols-2 md:grid-rows-[1fr_auto]"
    >
      <form
        className="page-x order-2 grid content-start gap-4 bg-ink pt-6 pb-14 text-white md:order-none md:pt-24 md:pb-16"
        onSubmit={(event) => event.preventDefault()}
      >
        {QUESTIONS.map(({ field, label, max }) => (
          <label key={field} className="enter block max-w-[34rem] font-medium">
            {label}
            <textarea
              rows={field === "headline" ? 1 : 2}
              maxLength={max}
              value={text[field]}
              onChange={(e) => setText({ ...text, [field]: e.target.value })}
              className={input}
            />
          </label>
        ))}
        <label className="enter block max-w-[16rem] font-medium">
          이름이나 별명
          <input
            maxLength={8}
            value={name}
            placeholder="예: 민서"
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
            className={input}
          />
        </label>
        <div className="enter mt-4">
          <Link
            href="/me/card"
            onClick={keepDraft}
            className="button bg-green text-ink hover:bg-white"
          >
            이 내용으로 카드 만들기
          </Link>
          <p className="mt-2 text-[15px] text-blue-soft">
            고치지 않은 예시 문구는 옮기지 않아요.
          </p>
        </div>
      </form>

      <div className="page-x order-4 bg-mist pt-6 pb-16 md:order-none md:pt-24">
        <article
          data-ui="card-preview"
          aria-live="polite"
          className="enter flex h-full flex-col bg-white p-6 md:max-h-[640px] lg:p-10"
        >
          <p className="font-serif text-[28px] leading-[1.32] font-semibold tracking-[-0.04em] text-balance lg:text-[clamp(36px,3.6vw,56px)] lg:leading-[1.22]">
            {shown("headline")}
          </p>
          <p className="mt-5 text-[17px] font-semibold lg:text-[22px]">
            <Byline name={name.trim() || "당신"} />
          </p>
          <dl className="mt-10 grid gap-5 md:mt-auto md:pt-10">
            {(
              [
                ["문제", "problem"],
                ["판단", "decision"],
                ["결과", "result"],
              ] as const
            ).map(([label, field]) => (
              <div key={field} className="grid grid-cols-[3.5rem_1fr]">
                <dt className="font-semibold text-blue">{label}</dt>
                <dd>{shown(field)}</dd>
              </div>
            ))}
          </dl>
        </article>
      </div>

      <h2
        id={`${id}-title`}
        className="display contents text-[40px] md:text-[clamp(40px,5vw,80px)]"
      >
        <span className="page-x order-1 bg-ink pt-16 text-white md:order-none md:pt-0 md:pb-8">
          겪은 일을 쓰면{" "}
        </span>
        <span className="page-x order-3 bg-mist pt-14 md:order-none md:pt-0 md:pb-8">
          카드가 됩니다
        </span>
      </h2>
    </section>
  );
}
