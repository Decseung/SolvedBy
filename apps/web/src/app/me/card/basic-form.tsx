"use client";

import { useId, useState } from "react";
import { api } from "@/lib/client-api";
import { JOB_ROLES, type JobRole } from "@/lib/job-role";
import {
  ErrorText,
  inputClass,
  primaryButton,
  TextField,
  useAction,
} from "./form";
import type { BasicValues, MyCard } from "./types";

const MAX_SKILLS = 10;
const MAX_SKILL_LENGTH = 50;

/** 대소문자만 다른 기술은 처음 쓴 표기로 합친다. */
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
  onChange,
  onSaved,
}: {
  values: BasicValues;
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
      return setError("이름과 한 문장은 빈칸만으로 저장할 수 없어요.");
    }
    if (skills.length > MAX_SKILLS) {
      return setError(`기술은 ${MAX_SKILLS}개까지 적을 수 있어요.`);
    }
    if (skills.some((skill) => skill.length > MAX_SKILL_LENGTH)) {
      return setError(
        `기술 이름은 하나에 ${MAX_SKILL_LENGTH}자까지 적을 수 있어요.`,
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
    <form onSubmit={submit} className="mt-5">
      <fieldset disabled={busy} className="grid min-w-0 gap-5">
        <TextField
          label="이름이나 별명"
          value={values.displayName}
          onChange={(displayName) => set({ displayName })}
          max={30}
        />
        <div>
          <label htmlFor={`${id}-role`} className="font-medium">
            직무
          </label>
          <select
            id={`${id}-role`}
            required
            value={values.jobRole}
            onChange={(e) => set({ jobRole: e.target.value as JobRole })}
            className={`${inputClass} mt-1.5 h-11 bg-white`}
          >
            <option value="" disabled>
              골라 주세요
            </option>
            {Object.entries(JOB_ROLES).map(([role, label]) => (
              <option key={role} value={role}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <TextField
          label="해결한 문제 한 문장"
          value={values.headline}
          onChange={(headline) => set({ headline })}
          max={80}
        />
        <TextField
          label="쓰는 기술"
          value={values.skills}
          onChange={(text) => set({ skills: text })}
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
          hint="오퍼를 수락한 기업에만 공개"
        />
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button className={primaryButton}>
            {busy ? "저장하는 중…" : "기본 정보 저장"}
          </button>
          <p role="status" className="text-[15px] font-medium">
            {saved ? "저장했어요." : ""}
          </p>
        </div>
      </fieldset>
    </form>
  );
}
