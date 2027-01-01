import Link from "next/link";
import type { SessionUser } from "@/lib/session";

type Role = SessionUser["role"];

const ROLES = [
  { value: "CANDIDATE", label: "지원자", text: "카드를 올려요" },
  { value: "COMPANY", label: "기업", text: "오퍼를 보내요" },
] as const;

export const titleClass = "display text-[28px] lg:text-[38px]";
export const inputClass =
  "mt-1.5 h-[54px] w-full rounded-xl bg-face px-4 focus-visible:bg-white focus-visible:outline-offset-0";
export const submitClass =
  "button h-[54px] w-full rounded-xl bg-brand text-white hover:bg-brand-deep disabled:cursor-default disabled:bg-muted";
export const linkClass =
  "inline-flex min-h-11 items-center px-1 font-semibold text-brand underline underline-offset-4";

/** 가입 주소에 next를 이어 붙인다. */
export const withNext = (path: string, next: string | null) =>
  next ? `${path}?next=${encodeURIComponent(next)}` : path;

export function RoleField({
  legend,
  value,
  onChange,
}: {
  legend: string;
  value: Role | null;
  onChange: (role: Role) => void;
}) {
  return (
    <fieldset>
      <legend className="font-semibold">{legend}</legend>
      <div className="mt-1.5 grid grid-cols-2 gap-2">
        {ROLES.map((role) => (
          <label
            key={role.value}
            className="relative cursor-pointer rounded-xl bg-face px-4 py-3 transition-colors hover:bg-face-deep has-checked:bg-brand-soft has-checked:outline-2 has-checked:-outline-offset-2 has-checked:outline-brand has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-brand"
          >
            <input
              type="radio"
              name="role"
              required
              value={role.value}
              checked={value === role.value}
              onChange={() => onChange(role.value)}
              className="absolute top-4 right-4 size-5 accent-brand focus-visible:outline-none"
            />
            <span className="block text-lg font-bold">{role.label}</span>
            <span className="block text-base text-muted">{role.text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** 가입하기 전에 꼭 확인할 것 */
export interface Consent {
  isOver14: boolean;
  agreesToTerms: boolean;
}
export const NO_CONSENT: Consent = { isOver14: false, agreesToTerms: false };

const checkLabel =
  "flex min-h-11 cursor-pointer items-center gap-3 font-semibold";

/** 가입 버튼 바로 위에서 나이와 약관 동의를 확인하고, 정보를 어디에 쓰는지 알려준다. */
export function ConsentField({
  value,
  onChange,
}: {
  value: Consent;
  onChange: (value: Consent) => void;
}) {
  const check = (key: keyof Consent) => (
    <input
      type="checkbox"
      required
      checked={value[key]}
      onChange={(e) => onChange({ ...value, [key]: e.target.checked })}
      className="size-5 shrink-0 accent-brand"
    />
  );
  return (
    <div>
      <label className={checkLabel}>
        {check("isOver14")}만 14세 이상이에요
      </label>
      <div className="flex flex-wrap items-center gap-x-2">
        <label className={checkLabel}>
          {check("agreesToTerms")}이용약관에 동의해요
        </label>
        {/* 적던 내용이 사라지지 않게 새 탭에서 연다. */}
        <Link
          href="/terms"
          target="_blank"
          aria-label="이용약관 읽기"
          className={linkClass}
        >
          읽기
        </Link>
      </div>
      <p className="text-base text-muted">
        가입하면 적은 내용을 로그인과 오퍼 연결에 쓰고, 탈퇴하면 지워요.{" "}
        <Link href="/privacy" target="_blank" className={linkClass}>
          개인정보 처리방침
        </Link>
      </p>
    </div>
  );
}

export function CompanyField({
  value,
  onChange,
}: {
  value: string;
  onChange: (name: string) => void;
}) {
  return (
    <div>
      <label htmlFor="company" className="font-semibold">
        회사 이름
      </label>
      <span id="company-rule" className="ml-2 text-base text-muted">
        100자까지
      </span>
      <input
        id="company"
        name="organization"
        autoComplete="organization"
        required
        // 공백만 적으면 서버에서 거절되기 전에 브라우저가 알려준다.
        pattern=".*\S.*"
        maxLength={100}
        aria-describedby="company-rule"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    </div>
  );
}
