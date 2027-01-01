"use client";

import { useId, useState } from "react";
import {
  ErrorText,
  inputClass,
  primaryButton,
  TextField,
  useAction,
} from "@/app/me/card/form";
import { EmailVerification } from "@/components/email-verification";
import { Tick } from "@/components/logo";
import { api } from "@/lib/client-api";
import {
  isVerifiedEmail,
  type SessionUser,
  useSession,
  type Verification,
} from "@/lib/session";

const STATUS = {
  PENDING: {
    title: "확인하고 있어요",
    text: "끝나면 회사 이메일로 알려드려요.",
  },
  APPROVED: {
    title: "확인된 기업이에요",
    text: "지원자에게 오퍼를 보낼 수 있어요.",
  },
};

export function CompanyVerification({ user }: { user: SessionUser }) {
  if (!user.company?.intro) return null;
  const { verification } = user.company;
  return (
    <section
      id="verification"
      aria-labelledby="verification-title"
      className="mt-12 scroll-mt-24 border-t border-line pt-10"
    >
      <h2
        id="verification-title"
        className="text-2xl font-bold tracking-[-0.035em]"
      >
        기업 확인
      </h2>
      {verification && verification.status !== "REJECTED" ? (
        <div
          role="status"
          className={`mt-4 flex items-center gap-3.5 rounded-3xl p-5 ${verification.status === "APPROVED" ? "bg-peach" : "bg-face"}`}
        >
          {verification.status === "APPROVED" && <Tick className="size-9" />}
          <div>
            <p className="font-semibold">{STATUS[verification.status].title}</p>
            <p>{STATUS[verification.status].text}</p>
          </div>
        </div>
      ) : (
        <VerificationForm user={user} reason={verification?.rejectReason} />
      )}
    </section>
  );
}

function VerificationForm({
  user,
  reason,
}: {
  user: SessionUser;
  reason: string | null | undefined;
}) {
  const id = useId();
  const { setUser } = useSession();
  const { busy, error, setError, run } = useAction();
  const [values, setValues] = useState({
    businessNumber: "",
    officialName: "",
    representative: "",
    openedOn: "",
  });
  const [workEmail, setWorkEmail] = useState(user.email ?? "");
  const email = workEmail.trim().toLowerCase();
  const isVerified = isVerifiedEmail(user, email);
  // 인증한 적 없는 로그인 이메일은 이때 인증한 주소로 바뀐다.
  const changesLogin =
    email !== user.email &&
    !(user.email && isVerifiedEmail(user, user.email)) &&
    !isVerified;
  const set = (patch: Partial<typeof values>) =>
    setValues({ ...values, ...patch });

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const businessNumber = values.businessNumber.replace(/\D/g, "");
    if (businessNumber.length !== 10)
      return setError("사업자등록번호 10자리를 적어 주세요.");
    if (!values.officialName.trim()) return setError("상호를 적어 주세요.");
    if (!values.representative.trim())
      return setError("대표자 이름을 적어 주세요.");
    if (!values.openedOn) return setError("개업일을 적어 주세요.");
    if (!isVerified) return setError("회사 이메일을 인증해 주세요.");
    run(async () => {
      const verification = await api<Verification>("/me/company/verification", {
        method: "PUT",
        body: { ...values, businessNumber, workEmail: email },
      });
      setUser({ ...user, company: { ...user.company!, verification } });
    });
  }

  return (
    <>
      <p className="mt-1 text-muted">
        확인된 기업만 오퍼를 보낼 수 있어요. 사업자등록증에 적힌 그대로 적어
        주세요.
      </p>
      {reason && (
        <div className="mt-4 rounded-3xl bg-face p-5">
          <p className="font-semibold">다시 신청해 주세요</p>
          <p className="break-words whitespace-pre-line">{reason}</p>
        </div>
      )}
      <form noValidate onSubmit={submit} className="mt-6">
        <fieldset disabled={busy} className="grid min-w-0 gap-6">
          <TextField
            label="사업자등록번호"
            value={values.businessNumber}
            onChange={(businessNumber) => set({ businessNumber })}
            placeholder="123-45-67890"
          />
          <TextField
            label="상호"
            value={values.officialName}
            onChange={(officialName) => set({ officialName })}
            max={100}
          />
          <TextField
            label="대표자 이름"
            value={values.representative}
            onChange={(representative) => set({ representative })}
            max={50}
          />
          <div>
            <label htmlFor={`${id}-opened`} className="font-semibold">
              개업일
            </label>
            <input
              id={`${id}-opened`}
              type="date"
              required
              max="2100-12-31"
              value={values.openedOn}
              onChange={(event) => set({ openedOn: event.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <TextField
              label="회사 이메일"
              hint={
                changesLogin
                  ? "인증하면 로그인 이메일도 바뀌어요"
                  : "홈페이지와 같은 주소가 좋아요"
              }
              type="email"
              autoComplete="email"
              value={workEmail}
              onChange={setWorkEmail}
              max={254}
            />
            <div className="mt-3">
              {isVerified ? (
                <p className="font-semibold text-brand">인증된 이메일이에요.</p>
              ) : (
                <EmailVerification key={email} email={email} />
              )}
            </div>
          </div>
          <ErrorText>{error}</ErrorText>
          <div>
            <button className={primaryButton}>
              {busy ? "국세청에 확인하는 중…" : "확인 신청"}
            </button>
            <p className="mt-3 text-base text-muted">
              대표자 이름과 개업일은 국세청에 확인할 때만 쓰고 저장하지 않아요.
            </p>
          </div>
        </fieldset>
      </form>
    </>
  );
}
