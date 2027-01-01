"use client";

import { useState } from "react";
import {
  ErrorText,
  primaryButton,
  TextField,
  useAction,
} from "@/app/me/card/form";
import { api } from "@/lib/client-api";
import { type CompanyInfo, type SessionUser, useSession } from "@/lib/session";

/** 회사 정보를 저장하면 로그인 정보에도 바로 반영한다. */
export function CompanyForm({ user }: { user: SessionUser }) {
  const { setUser } = useSession();
  const { busy, error, setError, run } = useAction();
  const [saved, setSaved] = useState(false);
  const [values, setValues] = useState({
    name: user.company?.name ?? "",
    intro: user.company?.intro ?? "",
    location: user.company?.location ?? "",
    website: user.company?.website ?? "",
  });
  const approved = user.company?.verification?.status === "APPROVED";
  const set = (patch: Partial<typeof values>) => {
    setSaved(false);
    setValues({ ...values, ...patch });
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    const name = values.name.trim();
    const intro = values.intro.trim();
    if (!name) return setError("회사 이름을 적어 주세요.");
    if (intro.length < 10)
      return setError("회사 소개를 10자 이상 적어 주세요.");
    const site = values.website.trim();
    run(async () => {
      const company = await api<CompanyInfo>("/me/company", {
        method: "PUT",
        body: {
          name,
          intro,
          location: values.location.trim() || null,
          // 흔히 https:// 없이 적으므로 대신 붙여 준다.
          website:
            site && !/^https?:\/\//i.test(site)
              ? `https://${site}`
              : site || null,
        },
      });
      setValues({
        name: company.name,
        intro: company.intro ?? "",
        location: company.location ?? "",
        website: company.website ?? "",
      });
      setSaved(true);
      setUser({ ...user, company });
    });
  }

  return (
    <form noValidate onSubmit={submit}>
      <fieldset disabled={busy} className="grid min-w-0 gap-6">
        <TextField
          label="회사 이름"
          value={values.name}
          onChange={(name) => set({ name })}
          max={100}
          autoComplete="organization"
        />
        <TextField
          label="무엇을 하는 회사인가요?"
          value={values.intro}
          onChange={(intro) => set({ intro })}
          max={300}
          rows={3}
          placeholder="예: 동네 가게의 예약을 돕는 앱을 만들어요. 열두 명이 함께 일해요."
        />
        <TextField
          label="위치 (선택)"
          value={values.location}
          onChange={(location) => set({ location })}
          max={50}
          placeholder="예: 서울 성동구"
          required={false}
        />
        <TextField
          label="홈페이지 (선택)"
          value={values.website}
          onChange={(website) => set({ website })}
          max={300}
          type="url"
          placeholder="example.com"
          required={false}
        />
        {approved && (
          <p className="text-base text-muted">
            회사 이름이나 홈페이지를 바꾸면 기업 확인을 다시 받아야 해요.
          </p>
        )}
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button className={primaryButton}>
            {busy ? "저장하는 중…" : "저장"}
          </button>
          <p role="status" className="text-base font-semibold text-brand">
            {saved ? "저장했어요." : ""}
          </p>
        </div>
      </fieldset>
    </form>
  );
}
