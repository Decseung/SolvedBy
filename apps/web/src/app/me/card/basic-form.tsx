"use client";

import { useId, useState } from "react";
import { EmailVerification } from "@/components/email-verification";
import { api } from "@/lib/client-api";
import { JOB_DETAILS, JOB_ROLES, type JobRole } from "@/lib/job-role";
import { isVerifiedEmail, useSession } from "@/lib/session";
import {
  ErrorText,
  inputClass,
  primaryButton,
  secondaryButton,
  TextField,
  useAction,
} from "./form";
import type { BasicValues, MyCard } from "./types";

/** 인증번호를 보내 볼 만큼 다 적었는지만 본다. 정확한 검사는 서버가 한다. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_SKILLS = 10;
const MAX_SKILL_LENGTH = 50;

/** 대소문자만 다른 항목은 처음 쓴 표기로 합친다. */
function parseSkills(text: string) {
  const skills = new Map<string, string>();
  for (const part of text.split(",")) {
    const skill = part.trim();
    const key = skill.toLowerCase();
    if (skill && !skills.has(key)) skills.set(key, skill);
  }
  return [...skills.values()];
}

export function BasicForm({
  values,
  main,
  onChange,
  onSaved,
}: {
  values: BasicValues;
  /** 지금 화면에서 가장 먼저 할 일인지 */
  main: boolean;
  onChange: (values: BasicValues) => void;
  onSaved: (card: MyCard) => void;
}) {
  const id = useId();
  const { busy, error, setError, run } = useAction();
  const [saved, setSaved] = useState(false);
  const { user } = useSession();
  const email = values.contactEmail.trim();
  const verified = isVerifiedEmail(user, email);
  const skills = parseSkills(values.skills);
  const details = values.jobRole
    ? Object.entries(JOB_DETAILS[values.jobRole])
    : [];

  const set = (patch: Partial<BasicValues>) => {
    setSaved(false);
    onChange({ ...values, ...patch });
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    const displayName = values.displayName.trim();
    const headline = values.headline.trim();
    if (!displayName || !headline) {
      return setError("이름과 해본 일은 빈칸만으로 저장할 수 없어요.");
    }
    if (skills.length > MAX_SKILLS) {
      return setError(`잘 다루는 것은 ${MAX_SKILLS}개까지 적을 수 있어요.`);
    }
    if (skills.some((skill) => skill.length > MAX_SKILL_LENGTH)) {
      return setError(
        `잘 다루는 것은 하나에 ${MAX_SKILL_LENGTH}자까지 적을 수 있어요.`,
      );
    }
    run(async () => {
      const card = await api<MyCard>("/me/card", {
        method: "PUT",
        body: {
          displayName,
          jobRole: values.jobRole,
          jobDetail: values.jobDetail || null,
          headline,
          skills,
          contactEmail: email,
        },
      });
      onSaved(card);
      setSaved(true);
    });
  }

  return (
    <form onSubmit={submit} className="mt-6">
      <fieldset disabled={busy} className="grid min-w-0 gap-7">
        <TextField
          label="이름이나 별명"
          value={values.displayName}
          onChange={(displayName) => set({ displayName })}
          max={30}
          placeholder="예: 민서"
        />
        <div>
          <label htmlFor={`${id}-role`} className="font-semibold">
            직무
          </label>
          <div className="relative mt-2">
            <select
              id={`${id}-role`}
              required
              value={values.jobRole}
              onChange={(event) =>
                set({ jobRole: event.target.value as JobRole, jobDetail: "" })
              }
              className={`${inputClass} mt-0 cursor-pointer appearance-none pr-12 ${values.jobRole ? "" : "text-hint"}`}
            >
              <option value="" disabled>
                골라 주세요
              </option>
              {Object.entries(JOB_ROLES).map(([role, label]) => (
                <option key={role} value={role} className="text-ink">
                  {label}
                </option>
              ))}
            </select>
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 fill-none stroke-current stroke-[2.2]"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m6 9.5 6 6 6-6" />
            </svg>
          </div>
          {details.length > 0 && (
            <fieldset className="mt-4 min-w-0">
              <legend className="text-base text-muted">세부 직무 (선택)</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {[["", "정하지 않음"], ...details].map(([detail, label]) => (
                  <label
                    key={detail}
                    className="relative flex min-h-11 cursor-pointer items-center rounded-xl bg-face px-3.5 text-base font-[550] transition-colors hover:bg-face-deep has-checked:bg-brand-soft has-checked:text-brand has-checked:outline-2 has-checked:-outline-offset-2 has-checked:outline-brand has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-brand"
                  >
                    <input
                      type="radio"
                      name={`${id}-detail`}
                      value={detail}
                      checked={values.jobDetail === detail}
                      onChange={() => set({ jobDetail: detail })}
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
        <TextField
          label="무엇을 해봤나요?"
          value={values.headline}
          onChange={(headline) => set({ headline })}
          max={80}
          placeholder="예: 되풀이되던 문의를 줄였어요"
        />
        <TextField
          label="잘 다루는 것 (선택)"
          value={values.skills}
          onChange={(text) => set({ skills: text })}
          placeholder="예: 엑셀, 피그마, 고객 응대"
          hint={`쉼표로 구분, ${skills.length}/${MAX_SKILLS}개`}
          required={false}
        />
        <div>
          <TextField
            label="연락받을 이메일"
            type="email"
            autoComplete="email"
            value={values.contactEmail}
            onChange={(contactEmail) => set({ contactEmail })}
            max={254}
            placeholder="name@example.com"
            hint="내가 수락한 기업에만 보여요"
          />
          <p
            role="status"
            className="mt-2 text-base font-semibold text-brand empty:hidden"
          >
            {verified ? "인증한 이메일이에요." : ""}
          </p>
          {!verified && EMAIL.test(email) && (
            <div className="mt-3">
              <EmailVerification key={email} email={email} />
            </div>
          )}
        </div>
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button className={main ? primaryButton : secondaryButton}>
            {busy ? "저장하는 중…" : "기본 정보 저장"}
          </button>
          <p role="status" className="text-base font-semibold text-brand">
            {saved ? "저장했어요." : ""}
          </p>
        </div>
      </fieldset>
    </form>
  );
}
