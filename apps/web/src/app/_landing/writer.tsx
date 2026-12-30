"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { saveCardDraft, type CardDraft } from "@/lib/card-draft";
import s from "./landing.module.css";

type Field = "headline" | "problem" | "decision" | "result";

// 해본 일과 해결한 일을 번갈아 보여 준다.
const EXAMPLES: Record<Field, string>[] = [
  {
    headline: "동아리 첫 전시를 열었어요",
    problem: "작품은 있는데 보여 줄 곳이 없었어요.",
    decision: "동네 카페에 부탁해 벽 한쪽을 빌렸어요.",
    result: "모르는 사람에게 처음으로 감상을 들었어요.",
  },
  {
    headline: "되풀이되던 문의를 줄였어요",
    problem: "같은 질문이 매일 수십 번 들어왔어요.",
    decision: "자주 묻는 다섯 가지를 먼저 보여줬어요.",
    result: "기다리는 사람이 눈에 띄게 줄었어요.",
  },
  {
    headline: "우리 동네 지도를 만들었어요",
    problem: "이사 온 친구들이 갈 만한 가게를 몰랐어요.",
    decision: "직접 가 본 곳만 골라 지도에 적었어요.",
    result: "이제 친구들이 약속 장소를 여기서 골라요.",
  },
  {
    headline: "안 읽히던 안내문을 바꿨어요",
    problem: "신청 방법을 몰라 되묻는 사람이 많았어요.",
    decision: "글을 줄이고 순서를 그림으로 그렸어요.",
    result: "안내문만 보고 신청할 수 있게 됐어요.",
  },
];

const DETAILS: { field: Field; label: string }[] = [
  { field: "problem", label: "어떤 상황이었나요?" },
  { field: "decision", label: "무엇을, 왜 그렇게 했나요?" },
  { field: "result", label: "무엇이 달라졌거나, 무엇을 배웠나요?" },
];
const FIELDS: Field[] = ["headline", "problem", "decision", "result"];
const EMPTY = { headline: "", problem: "", decision: "", result: "" };

/** 카드 위에 바로 쓴다. 회색 예시가 내 글로 바뀌면서 카드가 완성된다. */
export function Writer() {
  const id = useId();
  const [text, setText] = useState<Record<Field, string>>(EMPTY);
  const [name, setName] = useState("");
  const [turn, setTurn] = useState(0);
  const example = EXAMPLES[turn % EXAMPLES.length];
  const filled = FIELDS.filter((field) => text[field].trim()).length;
  const done = filled === FIELDS.length;

  // 예시와 똑같은 칸은 내 경험이 아니라서 옮기지 않는다.
  function keepDraft() {
    const draft: CardDraft = {};
    for (const field of FIELDS) {
      const value = text[field].trim();
      if (value && !EXAMPLES.some((item) => item[field] === value)) {
        draft[field] = value;
      }
    }
    if (name.trim()) draft.displayName = name.trim();
    saveCardDraft(draft);
  }

  const area = (field: Field, max: number) => (
    // 뒤에 깔린 같은 글이 높이를 정해서 입력 칸이 글 길이만큼 늘어난다.
    <span className={s.grow} data-text={text[field] || example[field]}>
      <textarea
        id={`${id}-${field}`}
        rows={1}
        maxLength={max}
        value={text[field]}
        placeholder={example[field]}
        onChange={(event) =>
          setText({ ...text, [field]: event.target.value.replace(/\n/g, " ") })
        }
      />
    </span>
  );

  return (
    <section id="write" className={s.writer} aria-labelledby={`${id}-title`}>
      <div className={s.writerHead}>
        <h2 id={`${id}-title`} className={s.h2}>
          카드에 바로 써 보세요
        </h2>
        <p>회색 예시를 누르고 내 이야기로 바꿔 보세요.</p>
      </div>

      <form
        className={s.paper}
        data-done={done}
        onSubmit={(event) => event.preventDefault()}
      >
        <div className={s.paperMain}>
          <label htmlFor={`${id}-headline`}>무엇을 해봤나요?</label>
          <div className={s.paperTitle}>{area("headline", 40)}</div>
          <div className={s.paperName}>
            <svg viewBox="0 0 48 48" aria-hidden="true" className={s.ring}>
              <circle cx="24" cy="24" r="20" />
              <circle
                cx="24"
                cy="24"
                r="20"
                pathLength={4}
                strokeDasharray="4 4"
                strokeDashoffset={4 - filled}
              />
              <path d="m15.5 24.6 6 6 11.2-12.4" pathLength={1} />
            </svg>
            <input
              aria-label="이름이나 별명"
              maxLength={8}
              value={name}
              placeholder="이름"
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
        </div>
        <div className={s.paperDetails}>
          {DETAILS.map(({ field, label }) => (
            <div key={field}>
              <label htmlFor={`${id}-${field}`}>{label}</label>
              {area(field, 120)}
            </div>
          ))}
        </div>
      </form>

      <div className={s.writerFoot}>
        <p role="status">
          {done
            ? "카드가 완성됐어요."
            : filled > 0
              ? `${FIELDS.length - filled}칸 남았어요.`
              : ""}
        </p>
        <button
          type="button"
          className={`${s.button} ${s.plain}`}
          onClick={() => setTurn(turn + 1)}
        >
          다른 예시 보기
        </button>
        <Link
          href="/me/card"
          onClick={keepDraft}
          className={`${s.button} ${s.primary}`}
        >
          내 카드로 만들기
        </Link>
      </div>
    </section>
  );
}
