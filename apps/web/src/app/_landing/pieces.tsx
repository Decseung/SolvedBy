import { Tick } from "@/components/logo";
import s from "./landing.module.css";

/** 이야기 전체가 함께 쓰는 예시. 실제 사람이나 회사가 아니다. */
const SAMPLE = {
  name: "민서",
  email: "minseo@example.com",
  company: "샘플 회사",
  position: "매장 운영 담당",
};

const STEPS = [
  ["상황", "토요일이면 상품이 동났어요"],
  ["한 일", "주문하는 날을 이틀 당겼어요"],
  ["결과", "일요일까지 상품이 남아요"],
];

function Contact({ open = false }: { open?: boolean }) {
  return (
    <span className={s.contact} data-open={open}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className={s.lock}>
        <rect x="5" y="10.5" width="14" height="10" rx="3" />
        <path
          d={
            open
              ? "M8.5 10.5V7a3.5 3.5 0 0 1 6.8-1.2"
              : "M8.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5"
          }
        />
      </svg>
      {open ? SAMPLE.email : "연락처 숨김"}
    </span>
  );
}

function CompanyMark({ letter = "샘" }: { letter?: string }) {
  return (
    <span className={s.mark} aria-hidden="true">
      {letter}
    </span>
  );
}

/** 완성된 카드 */
export function ProblemCard() {
  return (
    <div className={s.problemCard}>
      <p className={s.cardTitle}>
        <span>주말마다 생기던 </span>
        <span>품절을 막았어요</span>
      </p>
      <p className={s.byline}>
        <Tick />
        {SAMPLE.name}
      </p>
      <dl>
        {STEPS.map(([label, text]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** 카드를 쓰는 화면. 칸이 위에서부터 차례로 채워진다. */
export function WriteForm() {
  return (
    <div className={s.form}>
      {STEPS.map(([label, text], i) => (
        <div
          key={label}
          className={s.formField}
          style={{ "--i": i } as React.CSSProperties}
        >
          <p>{label}</p>
          <div>
            <span>{text}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** 막 도착한 오퍼 */
export function ArrivedOffer() {
  return (
    <div className={s.arrived}>
      <CompanyMark />
      <div>
        <p>오퍼가 도착했어요</p>
        <p>{SAMPLE.company}</p>
      </div>
    </div>
  );
}

export function OfferList({ single = false }: { single?: boolean }) {
  return (
    <div className={s.offerList}>
      <div data-new="">
        <CompanyMark />
        <b>{SAMPLE.company}</b>
        <span>14일 남음</span>
      </div>
      {!single && (
        <div>
          <CompanyMark letter="예" />
          <b>예시 스튜디오</b>
          <span>9일 남음</span>
        </div>
      )}
    </div>
  );
}

/** 오퍼에 담긴 메시지 */
export function Letter() {
  return (
    <div className={s.letter}>
      <div className={s.letterFrom}>
        <CompanyMark />
        <div>
          <p>{SAMPLE.company}</p>
          <p>{SAMPLE.position}</p>
        </div>
      </div>
      <p>
        <span>직접 바꿔 본 경험이 좋았어요.</span>{" "}
        <span>저희와 이야기해 보실래요?</span>
      </p>
    </div>
  );
}

/** 답할 수 있는 14일 */
export function Deadline() {
  return (
    <div className={s.deadline}>
      <p>
        답할 수 있는 기간 <b>14일</b>
      </p>
      <div>
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} style={{ "--i": i } as React.CSSProperties} />
        ))}
      </div>
    </div>
  );
}

/** 수락 확인 창. 수락을 누르면 다음 장면으로 간다. */
export function AnswerDialog({ next }: { next: string }) {
  return (
    <div className={s.dialog}>
      <p>오퍼를 수락할까요?</p>
      <p>{SAMPLE.company}에 내 이메일이 열려요.</p>
      <div>
        <span>거절</span>
        <a href={next}>수락</a>
      </div>
    </div>
  );
}

export function Accepted() {
  return (
    <div className={s.accepted}>
      <Tick />
      <div>
        <p>수락했어요</p>
        <p>내 연락처를 열었어요</p>
      </div>
    </div>
  );
}

/** 기업이 보는 보낸 오퍼. 수락한 사람의 연락처만 열려 있다. */
export function SentOffers() {
  return (
    <div className={s.sent}>
      <div className={s.sentHit}>
        <p>{SAMPLE.name} 님이 수락했어요</p>
        <Contact open />
      </div>
      {["지우", "현서"].map((name) => (
        <div key={name} className={s.sentRow}>
          <p>{name} 님 답 대기 중</p>
          <Contact />
        </div>
      ))}
    </div>
  );
}
