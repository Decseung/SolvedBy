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
