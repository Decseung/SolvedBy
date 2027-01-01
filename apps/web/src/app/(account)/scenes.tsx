import { Tick } from "@/components/logo";
import s from "./scene.module.css";

// 예시 이름과 회사는 모두 지어낸 것이다.

/** 자리를 비운 사이 도착한 편지. 맨 위 봉투에서 편지가 올라온다. */
export function LetterScene() {
  return (
    <div className={s.letters}>
      <div className={`${s.closed} ${s.closedA}`}>
        <p>예시 스튜디오</p>
        <span className={s.stamp}>
          <Tick className="size-[2.1em]" />
        </span>
      </div>
      <div className={`${s.closed} ${s.closedB}`} />
      <div className={s.open}>
        <svg viewBox="0 0 520 500" className={s.openBack}>
          <path d="M14 196 244 18q16-12 32 0l230 178Z" fill="#fff6ee" />
          <rect y="180" width="520" height="320" rx="30" fill="#f3d9c4" />
        </svg>
        <div className={s.letter}>
          <p className={s.from}>
            <span>샘</span>샘플 회사
          </p>
          <p className={s.words}>
            해본 이야기가 <br />
            정말 좋았어요
          </p>
          <p className={s.more}>저희와 이야기해 보실래요?</p>
        </div>
        <svg viewBox="0 0 520 500" className={s.openFront}>
          <path
            d="M0 193c0-7 7-11 13-7l225 163q22 15 44 0l225-163c6-4 13 0 13 7v277q0 30-30 30H30q-30 0-30-30Z"
            fill="#fffaf5"
          />
          <path
            d="M12 492 226 341M508 492 294 341"
            fill="none"
            stroke="#f1e2d6"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}

const ROWS = [
  ["상황", "작품을 걸 자리가 없었어요"],
  ["한 일", "학교 복도를 전시장으로 썼어요"],
  ["결과", "이틀 동안 80명이 다녀갔어요"],
];

/** 빈 카드가 한 줄씩 채워지고 마지막에 체크가 붙는다. */
export function CardScene() {
  return (
    <div className={s.cards}>
      <div className={`${s.blank} ${s.blankB}`} />
      <div className={`${s.blank} ${s.blankA}`}>
        <i />
        <i />
        <i />
      </div>
      <div className={s.card}>
        <p className={s.ask}>무엇을 해봤나요?</p>
        <p className={s.title}>
          <Line at={0}>동아리 첫 전시를</Line>
          <Line at={1}>열었어요</Line>
        </p>
        <dl>
          {ROWS.map(([label, text], i) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <Line at={i + 2}>{text}</Line>
              </dd>
            </div>
          ))}
        </dl>
        <p className={s.name}>
          <Tick className="size-[1.6em]" />
          민서
        </p>
      </div>
    </div>
  );
}

function Line({ at, children }: { at: number; children: string }) {
  return (
    <span className={s.line} style={{ "--at": at } as React.CSSProperties}>
      <span>{children}</span>
    </span>
  );
}
