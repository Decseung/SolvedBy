"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { type CardOffer, useCardStates } from "@/app/candidates/card-states";
import { CompanyForm } from "@/components/company-form";
import { ContactLink } from "@/components/contact-link";
import { EmailVerification } from "@/components/email-verification";
import { Tick } from "@/components/logo";
import { api, ApiError } from "@/lib/client-api";
import { OFFER_QUESTIONS, type OfferDetails } from "@/lib/offer-details";
import {
  EMPLOYMENT_TYPES,
  type EmploymentType,
  SALARY_PERIODS,
  type SalaryPeriod,
  salaryText,
} from "@/lib/offer-terms";
import { isVerifiedEmail, useSession } from "@/lib/session";

const box = "rounded-[28px] p-6 md:p-8";
const floating = `${box} bg-white shadow-lift`;
const heading = "text-2xl font-bold tracking-[-0.04em]";
const primary =
  "button w-full bg-brand text-white hover:bg-brand-deep disabled:bg-hint";
const field =
  "mt-2 w-full rounded-2xl bg-face px-4 text-base focus-visible:bg-white";
const area = `block field-sizing-content resize-none py-3 placeholder:text-hint ${field}`;

export function OfferBox({ candidateId }: { candidateId: string }) {
  const { status, user, reload } = useSession();
  const { find, isLoading } = useCardStates();

  if (status === "loading" || isLoading) {
    return <div className="h-[204px] rounded-[28px] bg-face" />;
  }
  if (status === "error") {
    return (
      <div role="alert" className={`${box} bg-face`}>
        <p className="font-[650]">
          로그인 상태를 확인하지 못해서 오퍼를 보낼 수 없어요.
        </p>
        <button
          type="button"
          onClick={() => reload()}
          className="button mt-5 bg-face-deep hover:bg-line"
        >
          다시 시도
        </button>
      </div>
    );
  }
  if (!user) {
    return (
      <section aria-labelledby="offer-title" className={floating}>
        <h2 id="offer-title" className={heading}>
          오퍼 보내기
        </h2>
        <p className="mt-2 text-base text-muted">
          기업 계정으로 로그인하면 보낼 수 있어요.
        </p>
        <Link
          href={`/login?next=${encodeURIComponent(`/candidates/${candidateId}`)}`}
          className={`mt-6 ${primary}`}
        >
          기업으로 로그인
        </Link>
      </section>
    );
  }
  if (user.role !== "COMPANY") return null;
  const offer = find(candidateId)?.offer;
  if (offer) return <SentOffer offer={offer} />;
  if (!user.email || !isVerifiedEmail(user, user.email)) {
    return <VerifyFirst key={user.id} loginEmail={user.email} />;
  }
  if (!user.company?.intro) {
    return (
      <section aria-labelledby="offer-title" className={floating}>
        <h2 id="offer-title" className={heading}>
          회사를 소개해 주세요
        </h2>
        <p className="mt-2 mb-6 text-base text-muted">
          지원자가 오퍼와 함께 읽어요. 한 번만 적으면 돼요.
        </p>
        <CompanyForm key={user.id} user={user} />
      </section>
    );
  }
  const { verification } = user.company;
  if (verification?.status !== "APPROVED") {
    const waiting = verification?.status === "PENDING";
    return (
      <section aria-labelledby="offer-title" className={floating}>
        <h2 id="offer-title" className={heading}>
          {waiting ? "회사를 확인하고 있어요" : "기업 확인이 필요해요"}
        </h2>
        <p className="mt-2 text-base text-muted">
          {waiting
            ? "확인이 끝나면 회사 이메일로 알려드려요."
            : "지원자가 안심하고 답할 수 있게, 확인된 기업만 오퍼를 보내요."}
        </p>
        <Link
          href="/me/company#verification"
          className={
            waiting
              ? "button mt-6 w-full bg-face-deep hover:bg-line"
              : `mt-6 ${primary}`
          }
        >
          {waiting ? "신청 내용 보기" : "기업 확인하기"}
        </Link>
      </section>
    );
  }
  // 다른 카드나 다른 계정에 입력과 결과가 남지 않게 한다.
  return (
    <OfferForm key={`${user.id}:${candidateId}`} candidateId={candidateId} />
  );
}

const SENT = {
  ACCEPTED: { title: "연락처를 열어 줬어요", text: "", group: "" },
  PENDING: {
    title: "답을 기다리고 있어요",
    text: "지원자가 수락하면 연락처가 여기에 나와요.",
    group: "?group=waiting",
  },
  DECLINED: {
    title: "지원자가 거절했어요",
    text: "한 사람에게는 한 번만 보낼 수 있어요.",
    group: "?group=closed",
  },
  EXPIRED: {
    title: "답 없이 기한이 지났어요",
    text: "한 사람에게는 한 번만 보낼 수 있어요.",
    group: "?group=closed",
  },
  REMOVED: {
    title: "운영자가 내린 오퍼예요",
    text: "이유는 보낸 오퍼에서 볼 수 있어요.",
    group: "?group=closed",
  },
};

/** 이미 오퍼를 보낸 카드에서는 폼 대신 결과를 보여준다. */
function SentOffer({ offer }: { offer: CardOffer }) {
  const { title, text, group } = SENT[offer.status];
  const accepted = offer.status === "ACCEPTED";
  return (
    <section
      aria-labelledby="offer-title"
      className={`${box} ${accepted ? "bg-peach" : "bg-face"}`}
    >
      {accepted && <Tick className="mb-5 size-11" />}
      <h2 id="offer-title" className={heading}>
        {title}
      </h2>
      {offer.contactEmail && <ContactLink email={offer.contactEmail} />}
      {text && <p className="mt-2 text-base text-muted">{text}</p>}
      <Link
        href={`/offers${group}`}
        className={`button mt-5 ${accepted ? "bg-white hover:bg-peach-soft" : "bg-face-deep hover:bg-line"}`}
      >
        보낸 오퍼 보기
      </Link>
    </section>
  );
}

/** 답을 알릴 이메일이 확인되지 않은 기업은 인증부터 한다. */
function VerifyFirst({ loginEmail }: { loginEmail: string | null }) {
  const [value, setValue] = useState(loginEmail ?? "");
  const email = value.trim();
  return (
    <section aria-labelledby="offer-title" className={floating}>
      <h2 id="offer-title" className={heading}>
        이메일을 인증해 주세요
      </h2>
      <p id="offer-email-hint" className="mt-2 mb-6 text-base text-muted">
        지원자가 답하면 이 이메일로 알려드려요. 로그인 이메일로도 써요.
      </p>
      <label htmlFor="offer-email" className="text-base font-[650]">
        이메일
      </label>
      <input
        id="offer-email"
        type="email"
        autoComplete="email"
        maxLength={254}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        aria-describedby="offer-email-hint"
        className={`mb-4 h-[52px] ${field}`}
      />
      <EmailVerification key={email} email={email} main />
    </section>
  );
}

function OfferForm({ candidateId }: { candidateId: string }) {
  const [position, setPosition] = useState("");
  const [message, setMessage] = useState("");
  const [type, setType] = useState<EmploymentType>();
  const [workplace, setWorkplace] = useState("");
  const [salary, setSalary] = useState<Salary>({
    period: "YEAR",
    min: "",
    max: "",
  });
  const [details, setDetails] = useState<Record<keyof OfferDetails, string>>({
    firstTasks: "",
    onboarding: "",
    nextSteps: "",
    team: "",
  });
  /** 적을 것이 많아서 조건과 설명을 나눠 묻는다. */
  const [step, setStep] = useState<1 | 2>(1);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<"sent" | "duplicate">();
  const [error, setError] = useState("");

  function go(next: 1 | 2) {
    setError("");
    // 앞 단계의 끝에 있던 화면을 다음 단계의 처음으로 옮긴다.
    flushSync(() => setStep(next));
    headingRef.current?.focus();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = {
      candidateId,
      position: position.trim(),
      message: message.trim(),
      employmentType: type,
      workplace: workplace.trim(),
      salaryPeriod: salary.period,
      ...toWon(salary),
      firstTasks: details.firstTasks.trim(),
      onboarding: details.onboarding.trim(),
      nextSteps: details.nextSteps.trim(),
      team: details.team.trim() || null,
    };
    if (!body.position) return setError("제안하는 직무를 적어 주세요.");
    if (!type) return setError("고용 형태를 골라 주세요.");
    if (!body.workplace) return setError("근무지를 적어 주세요.");
    if (!body.salaryMin) return setError("급여를 적어 주세요.");
    if (body.salaryMax !== null && body.salaryMax < body.salaryMin) {
      return setError("급여의 뒤 금액이 앞 금액보다 작아요.");
    }
    if (step === 1) return go(2);
    if (body.message.length < 10) {
      return setError("제안하는 이유를 10자 이상 적어 주세요.");
    }
    const short = OFFER_QUESTIONS.find(
      ({ name, required }) => required && (body[name]?.length ?? 0) < 10,
    );
    if (short) {
      return setError(`"${short.ask}"에 10자 이상 적어 주세요.`);
    }
    setSending(true);
    setError("");
    try {
      await api("/offers", { method: "POST", body });
      setDone("sent");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setDone("duplicate");
      } else {
        setError((cause as Error).message);
      }
    } finally {
      setSending(false);
    }
  }

  if (done) return <Done sent={done === "sent"} />;

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-labelledby="offer-title"
      className={floating}
    >
      <h2
        ref={headingRef}
        tabIndex={-1}
        id="offer-title"
        className={`scroll-mt-28 outline-none ${heading}`}
      >
        {step === 1 ? "오퍼 보내기" : "먼저 설명해 주세요"}
      </h2>
      <p className="mt-2 text-base text-muted">
        {step === 1
          ? "1/2 근무 조건"
          : "2/2 처음 일하는 사람도 알 수 있게 적어 주세요."}
      </p>
      {step === 1 && (
        <>
          <div className="mt-6">
            <div className="flex items-baseline justify-between gap-3 text-base">
              <label htmlFor="offer-position" className="font-[650]">
                제안하는 직무
              </label>
              <p id="offer-position-hint" className="text-muted tabular-nums">
                {position.length}/80자
              </p>
            </div>
            <input
              id="offer-position"
              required
              maxLength={80}
              value={position}
              onChange={(event) => setPosition(event.target.value)}
              aria-describedby="offer-position-hint"
              className={`h-[52px] ${field}`}
            />
          </div>
          <fieldset className="mt-5">
            <legend className="text-base font-[650]">고용 형태</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {Object.entries(EMPLOYMENT_TYPES).map(([value, label]) => (
                <label key={value} className={chip}>
                  <input
                    type="radio"
                    name="employment-type"
                    value={value}
                    checked={type === value}
                    onChange={() => {
                      setType(value as EmploymentType);
                      // 금액을 적기 전이면 흔히 쓰는 기준으로 바꿔 준다.
                      if (!salary.min && !salary.max) {
                        setSalary({
                          ...salary,
                          period: USUAL_PERIOD[value as EmploymentType],
                        });
                      }
                    }}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-5">
            <label htmlFor="offer-workplace" className="text-base font-[650]">
              근무지
            </label>
            <input
              id="offer-workplace"
              required
              maxLength={50}
              value={workplace}
              onChange={(event) => setWorkplace(event.target.value)}
              placeholder="예: 서울 성동구, 재택"
              className={`h-[52px] placeholder:text-hint ${field}`}
            />
          </div>
          <SalaryField value={salary} onChange={setSalary} />
        </>
      )}
      {step === 2 && (
        <>
          <div className="mt-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-base">
              <label htmlFor="offer-message" className="font-[650]">
                왜 이 지원자에게 제안하나요?
              </label>
              <p id="offer-message-hint" className="text-muted tabular-nums">
                {message.length > 1600 && `${message.length}/2000자`}
              </p>
            </div>
            <textarea
              id="offer-message"
              required
              minLength={10}
              maxLength={2000}
              rows={3}
              placeholder="카드의 어떤 점을 보고 제안했는지 적어 주세요."
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              aria-describedby="offer-message-hint"
              className={area}
            />
          </div>
          {OFFER_QUESTIONS.map(({ name, ask, placeholder, required }) => (
            <div key={name} className="mt-5">
              <label htmlFor={`offer-${name}`} className="text-base font-[650]">
                {ask}
                {!required && " (선택)"}
              </label>
              <textarea
                id={`offer-${name}`}
                required={required}
                maxLength={1000}
                rows={2}
                placeholder={placeholder}
                value={details[name]}
                onChange={(event) =>
                  setDetails({ ...details, [name]: event.target.value })
                }
                className={area}
              />
            </div>
          ))}
        </>
      )}
      {error && (
        <p role="alert" className="mt-4 text-base text-danger">
          {error}
        </p>
      )}
      <button disabled={sending} className={`mt-6 ${primary}`}>
        {step === 1 ? "다음" : sending ? "보내는 중…" : "오퍼 보내기"}
      </button>
      {step === 2 && (
        <button
          type="button"
          disabled={sending}
          onClick={() => go(1)}
          className="button mt-2 w-full text-muted hover:bg-face-deep hover:text-ink"
        >
          근무 조건 고치기
        </button>
      )}
    </form>
  );
}

interface Salary {
  period: SalaryPeriod;
  /** 숫자만 담는다. 단위는 기간에 따라 만 원이나 원이다. */
  min: string;
  max: string;
}

const USUAL_PERIOD: Record<EmploymentType, SalaryPeriod> = {
  FULL_TIME: "YEAR",
  CONTRACT: "YEAR",
  INTERN: "MONTH",
  PART_TIME: "HOUR",
};

const toWon = ({ period, min, max }: Salary) => ({
  salaryMin: Number(min) * SALARY_PERIODS[period].unit,
  salaryMax: max ? Number(max) * SALARY_PERIODS[period].unit : null,
});

const chip =
  "relative flex min-h-11 cursor-pointer items-center rounded-xl bg-face px-3.5 text-base font-[550] transition-colors hover:bg-face-deep has-checked:bg-brand-soft has-checked:text-brand has-checked:outline-2 has-checked:-outline-offset-2 has-checked:outline-brand has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-brand";

function SalaryField({
  value,
  onChange,
}: {
  value: Salary;
  onChange: (value: Salary) => void;
}) {
  const id = useId();
  const { salaryMin, salaryMax } = toWon(value);
  const unit = value.period === "HOUR" ? "원" : "만 원";
  const amount = (key: "min" | "max", label: string) => (
    <input
      aria-label={`${label} (${unit})`}
      aria-describedby={`${id}-preview`}
      inputMode="numeric"
      autoComplete="off"
      required={key === "min"}
      value={value[key] && Number(value[key]).toLocaleString("ko-KR")}
      onChange={(event) =>
        onChange({
          ...value,
          [key]: event.target.value
            .replace(/\D/g, "")
            .slice(0, value.period === "HOUR" ? 6 : 5),
        })
      }
      placeholder={key === "max" ? "선택" : undefined}
      className={`mt-0! h-[52px] min-w-0 text-right focus-visible:outline-offset-0 tabular-nums placeholder:text-hint ${field}`}
    />
  );
  return (
    <fieldset className="mt-5 min-w-0">
      <legend className="text-base font-[650]">급여</legend>
      <div className="mt-2 flex gap-2">
        {Object.entries(SALARY_PERIODS).map(([period, { label }]) => (
          <label key={period} className={chip}>
            <input
              type="radio"
              name="salary-period"
              value={period}
              checked={value.period === period}
              // 단위가 달라지므로 앞에 적은 금액은 지운다.
              onChange={() =>
                onChange({ period: period as SalaryPeriod, min: "", max: "" })
              }
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {label}
          </label>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2 text-base">
        {amount("min", "최소 금액")}
        <span aria-hidden="true">~</span>
        {amount("max", "최대 금액")}
        <span className="shrink-0">{unit}</span>
      </div>
      <p id={`${id}-preview`} className="mt-1.5 text-base text-muted">
        {salaryMin
          ? `지원자에게 "${salaryText(value.period, salaryMin, salaryMax)}"으로 보여요.`
          : "정해진 금액이면 앞 칸만 적어 주세요."}
      </p>
    </fieldset>
  );
}

function Done({ sent }: { sent: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  // 긴 폼이 사라지면서 결과가 화면 밖으로 밀리지 않게 초점을 옮긴다.
  useEffect(() => ref.current?.focus(), []);

  return (
    <div
      ref={ref}
      role="status"
      tabIndex={-1}
      className={`scroll-mt-24 outline-none ${box} ${sent ? "bg-peach" : "bg-face"}`}
    >
      {sent && <Tick className="mb-5 size-11" />}
      <p className={heading}>
        {sent ? "오퍼를 보냈어요" : "이미 오퍼를 보냈어요"}
      </p>
      <p className={`mt-2 text-base ${sent ? "" : "text-muted"}`}>
        {sent
          ? "상대는 14일 안에 답할 수 있어요."
          : "한 사람에게는 한 번만 보낼 수 있어요."}
      </p>
      <Link
        href="/offers?group=waiting"
        className={`button mt-6 ${sent ? "bg-white hover:bg-peach-soft" : "bg-face-deep hover:bg-line"}`}
      >
        보낸 오퍼 보기
      </Link>
    </div>
  );
}
