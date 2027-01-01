"use client";

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { api } from "@/lib/client-api";
import {
  type JobPreference,
  preferenceList,
  REGIONS,
} from "@/lib/job-preference";
import {
  EMPLOYMENT_TYPES,
  type EmploymentType,
  SALARY_PERIODS,
  type SalaryPeriod,
} from "@/lib/offer-terms";
import {
  errorMessage,
  ErrorText,
  inputClass,
  plainButton,
  secondaryButton,
  TextField,
  useAction,
} from "./form";

interface Saved {
  preference: JobPreference | null;
  /** 내 희망 조건을 보고 있는 기업 수 */
  openedCount: number;
}

const chip =
  "relative flex min-h-11 cursor-pointer items-center rounded-xl bg-face px-3.5 text-base font-[550] transition-colors hover:bg-face-deep has-checked:bg-brand-soft has-checked:text-brand has-checked:outline-2 has-checked:-outline-offset-2 has-checked:outline-brand has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-brand";

/** 나만 보는 희망 조건. 카드에는 나오지 않고, 수락한 기업에 직접 열어 줄 때만 보인다. */
export function PreferenceSection() {
  const [saved, setSaved] = useState<Saved>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    api<Saved>("/me/card/preference", { signal: controller.signal })
      .then((next) => !controller.signal.aborted && setSaved(next))
      .catch((cause) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      });
    return () => controller.abort();
  }, [attempt]);

  function close() {
    flushSync(() => setEditing(false));
    editRef.current?.focus();
  }

  const wish = saved?.preference;
  return (
    <section aria-labelledby="preference-title" className="lg:col-start-1">
      <h2
        id="preference-title"
        className="text-2xl font-bold tracking-[-0.035em]"
      >
        희망 조건
      </h2>
      <p className="mt-1 text-muted">
        카드에는 나오지 않아요. 오퍼를 수락한 기업 중 내가 고른 곳에만 보여줘요.
      </p>
      {!saved ? (
        error ? (
          <div className="mt-4">
            <ErrorText>{error}</ErrorText>
            <button
              type="button"
              onClick={() => {
                setError("");
                setAttempt(attempt + 1);
              }}
              className={`${secondaryButton} mt-3`}
            >
              다시 불러오기
            </button>
          </div>
        ) : (
          <div
            role="status"
            aria-label="희망 조건을 불러오는 중"
            className="mt-5 h-[52px] rounded-2xl bg-face"
          />
        )
      ) : editing ? (
        <PreferenceForm
          saved={saved}
          onSaved={(next) => {
            setSaved(next);
            close();
          }}
          onCancel={close}
        />
      ) : (
        <>
          {wish && (
            <PreferenceList
              preference={wish}
              className="mt-5 rounded-3xl bg-face p-5"
            />
          )}
          <button
            ref={editRef}
            type="button"
            onClick={() => setEditing(true)}
            className={`${secondaryButton} mt-4`}
          >
            {wish ? "희망 조건 수정" : "희망 조건 적기"}
          </button>
        </>
      )}
    </section>
  );
}

export function PreferenceList({
  preference,
  className = "",
}: {
  preference: JobPreference;
  className?: string;
}) {
  return (
    <dl className={`grid gap-x-6 gap-y-3 sm:grid-cols-2 ${className}`}>
      {preferenceList(preference).map(({ label, text }) => (
        <div key={label} className="min-w-0">
          <dt className="text-base text-muted">{label}</dt>
          <dd className="font-semibold break-words">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

const toggle = <T,>(list: T[], item: T) =>
  list.includes(item) ? list.filter((one) => one !== item) : [...list, item];

function PreferenceForm({
  saved: { preference, openedCount },
  onSaved,
  onCancel,
}: {
  saved: Saved;
  onSaved: (saved: Saved) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const { busy, error, run } = useAction();
  const [types, setTypes] = useState(preference?.employmentTypes ?? []);
  const [regions, setRegions] = useState(preference?.regions ?? []);
  const [period, setPeriod] = useState<SalaryPeriod>(
    preference?.salaryPeriod ?? "YEAR",
  );
  const [amount, setAmount] = useState(
    preference?.salaryMin && preference.salaryPeriod
      ? String(
          preference.salaryMin / SALARY_PERIODS[preference.salaryPeriod].unit,
        )
      : "",
  );
  const [startFrom, setStartFrom] = useState(preference?.startFrom ?? "");
  const unit = period === "HOUR" ? "원" : "만 원";

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const salaryMin = Number(amount) * SALARY_PERIODS[period].unit;
    run(async () =>
      onSaved(
        await api<Saved>("/me/card/preference", {
          method: "PUT",
          body: {
            employmentTypes: types,
            // 누른 순서와 상관없이 늘 같은 순서로 보이게 한다.
            regions: REGIONS.filter((region) => regions.includes(region)),
            salaryPeriod: salaryMin ? period : null,
            salaryMin: salaryMin || null,
            startFrom: startFrom.trim() || null,
          },
        }),
      ),
    );
  }

  return (
    <form onSubmit={submit} className="mt-6">
      <fieldset disabled={busy} className="grid min-w-0 gap-7">
        <p className="text-base text-muted">
          적고 싶은 것만 적어요. 모두 비우고 저장하면 지워져요.
        </p>
        <fieldset className="min-w-0">
          <legend className="font-semibold">고용 형태</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {(
              Object.entries(EMPLOYMENT_TYPES) as [EmploymentType, string][]
            ).map(([type, label]) => (
              <label key={type} className={chip}>
                <input
                  type="checkbox"
                  autoFocus={type === "FULL_TIME"}
                  checked={types.includes(type)}
                  onChange={() => setTypes(toggle(types, type))}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="font-semibold">근무지</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {REGIONS.map((region) => (
              <label key={region} className={chip}>
                <input
                  type="checkbox"
                  checked={regions.includes(region)}
                  onChange={() => setRegions(toggle(regions, region))}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
                {region}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="font-semibold">급여</legend>
          <div className="mt-2 flex gap-2">
            {(
              Object.entries(SALARY_PERIODS) as [
                SalaryPeriod,
                { label: string },
              ][]
            ).map(([value, { label }]) => (
              <label key={value} className={chip}>
                <input
                  type="radio"
                  name={`${id}-period`}
                  checked={period === value}
                  // 단위가 달라지므로 앞에 적은 금액은 지운다.
                  onChange={() => {
                    setPeriod(value);
                    setAmount("");
                  }}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
                {label}
              </label>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <input
              aria-label={`가장 적게 받고 싶은 금액 (${unit})`}
              inputMode="numeric"
              autoComplete="off"
              value={amount && Number(amount).toLocaleString("ko-KR")}
              onChange={(event) =>
                setAmount(
                  event.target.value
                    .replace(/\D/g, "")
                    .slice(0, period === "HOUR" ? 6 : 5),
                )
              }
              className={`${inputClass} mt-0! max-w-40 text-right tabular-nums`}
            />
            <span>{unit}부터</span>
          </div>
        </fieldset>
        <TextField
          label="시작할 수 있는 때"
          value={startFrom}
          onChange={setStartFrom}
          max={50}
          placeholder="예: 3월부터, 바로"
          required={false}
        />
        {openedCount > 0 && (
          <p className="font-semibold">
            지금 기업 {openedCount}곳이 보고 있어요. 저장하면 바뀐 내용이
            보여요.
          </p>
        )}
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap gap-2">
          <button className={secondaryButton}>
            {busy ? "저장하는 중…" : "희망 조건 저장"}
          </button>
          <button type="button" onClick={onCancel} className={plainButton}>
            취소
          </button>
        </div>
      </fieldset>
    </form>
  );
}
