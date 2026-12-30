"use client";

import { useId, useState } from "react";
import { api } from "@/lib/client-api";
import { JOB_ROLES, type JobRole } from "@/lib/job-role";
import {
  ErrorText,
  primaryButton,
  secondaryButton,
  TextField,
  useAction,
} from "./form";
import type { BasicValues, MyCard } from "./types";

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
  const skills = parseSkills(values.skills);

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
          headline,
          skills,
          contactEmail: values.contactEmail.trim(),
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
        <fieldset className="min-w-0">
          <legend className="font-semibold">직무</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 min-[380px]:gap-1.5 sm:grid-cols-4 sm:gap-2">
            {Object.entries(JOB_ROLES).map(([role, label]) => (
              <label
                key={role}
                className="relative flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-face px-1 text-center text-base font-[550] transition-colors hover:bg-face-deep has-checked:font-bold has-checked:text-brand has-checked:bg-brand-soft has-checked:outline-2 has-checked:-outline-offset-2 has-checked:outline-brand has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-brand"
              >
                {/* 고르지 않고 저장하면 브라우저 안내가 이 자리에 뜨도록, 숨기지 않고 투명하게 겹친다. */}
                <input
                  type="radio"
                  name={`${id}-role`}
                  required
                  value={role}
                  checked={values.jobRole === role}
                  onChange={() => set({ jobRole: role as JobRole })}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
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
