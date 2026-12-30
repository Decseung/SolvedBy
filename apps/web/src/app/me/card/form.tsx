"use client";

import { useId, useState } from "react";
import { ApiError } from "@/lib/client-api";

export const inputClass =
  "w-full border border-[#8a8fa8] px-3 text-base disabled:bg-mist";
export const primaryButton =
  "h-11 bg-ink px-5 text-[15px] font-semibold text-white hover:bg-blue disabled:cursor-default disabled:bg-muted";
export const secondaryButton =
  "h-11 border border-[#8a8fa8] px-4 font-medium hover:border-ink hover:bg-mist disabled:cursor-default disabled:text-muted";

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
    <p role="alert" className="text-[15px] text-[#b3261e]">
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
  rows?: number;
  type?: "text" | "email" | "url";
  required?: boolean;
  autoComplete?: string;
}) {
  const id = useId();
  const props = {
    id,
    value,
    required,
    maxLength: max,
    "aria-describedby": `${id}-hint`,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => onChange(event.target.value),
  };
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        <span id={`${id}-hint`} className="text-[15px] text-muted tabular-nums">
          {hint}
          {hint && max ? " " : ""}
          {max ? `${value.length}/${max}자` : ""}
        </span>
      </div>
      {rows ? (
        <textarea
          {...props}
          rows={rows}
          className={`${inputClass} mt-1.5 py-2.5`}
        />
      ) : (
        <input
          {...props}
          type={type}
          autoComplete={autoComplete}
          className={`${inputClass} mt-1.5 h-11`}
        />
      )}
    </div>
  );
}
