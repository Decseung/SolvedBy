"use client";

import { useId, useState } from "react";
import { ApiError } from "@/lib/client-api";

export const inputClass =
  "mt-2 block min-h-[52px] w-full rounded-2xl bg-face px-4 placeholder:text-hint focus-visible:bg-white focus-visible:outline-offset-0";
const disabled =
  "disabled:cursor-default disabled:bg-face-deep disabled:text-muted disabled:active:transform-none";
export const primaryButton = `button bg-brand text-white hover:bg-brand-deep ${disabled}`;
export const secondaryButton = `button bg-face-deep hover:bg-line ${disabled}`;
export const dangerButton = `button bg-danger text-white hover:bg-ink ${disabled}`;
/** 면 없이 글자만 있는 버튼. 취소처럼 덜 중요한 동작에 쓴다. */
export const plainButton =
  "button px-4 text-muted hover:bg-face-deep hover:text-ink";

export const errorMessage = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : "문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.";

/** 보내는 동안의 상태와 실패 문구 */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, setError, run };
}

export function ErrorText({ children }: { children: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-base font-medium text-danger">
      {children}
    </p>
  );
}

export function TextField({
  label,
  value,
  onChange,
  max,
  hint,
  placeholder,
  rows,
  type = "text",
  required = true,
  autoComplete = "off",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max?: number;
  hint?: string;
  placeholder?: string;
  rows?: number;
  type?: "text" | "email" | "url";
  required?: boolean;
  autoComplete?: string;
}) {
  const id = useId();
  // 글자 수는 한도에 가까워졌을 때만 보여서 길게 써야 한다는 부담을 줄인다.
  const nearLimit = max !== undefined && value.length > max * 0.8;
  const props = {
    id,
    value,
    required,
    placeholder,
    maxLength: max,
    "aria-describedby": `${id}-hint`,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => onChange(event.target.value),
  };
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <span id={`${id}-hint`} className="text-base text-muted tabular-nums">
          {hint}
          {max && (
            <span className={nearLimit ? "" : "sr-only"}>
              {" "}
              {value.length}/{max}자
            </span>
          )}
        </span>
      </div>
      {rows ? (
        <textarea
          {...props}
          rows={rows}
          className={`${inputClass} field-sizing-content resize-none py-3`}
        />
      ) : (
        <input
          {...props}
          type={type}
          autoComplete={autoComplete}
          className={inputClass}
        />
      )}
    </div>
  );
}
