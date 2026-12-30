"use client";

import Link from "next/link";
import { useRef } from "react";

interface Role {
  href: string;
  label: string;
  current: boolean;
}

/**
 * 직무가 많아서 버튼 하나로 접어 둔다. 휴대폰에서는 아래에서, 넓은 화면에서는
 * 버튼 밑에서 열린다. 바깥을 누르거나 Esc를 누르면 닫히는 것은 popover가 맡는다.
 */
export function RolePicker({
  roles,
  filtered,
}: {
  roles: Role[];
  filtered: boolean;
}) {
  const panelRef = useRef<HTMLElement>(null);

  return (
    <>
      <button
        type="button"
        popoverTarget="role-panel"
        className={`flex h-[60px] items-center gap-2.5 rounded-2xl pr-4 pl-5 text-base [anchor-name:--role] md:min-w-[210px] ${
          filtered
            ? "bg-brand-soft text-brand"
            : "bg-face text-ink hover:bg-face-deep"
        }`}
      >
        <span className={filtered ? "" : "font-[650]"}>직무</span>
        <span className={filtered ? "font-bold" : "text-muted"}>
          {roles.find((role) => role.current)?.label}
        </span>
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="ml-auto size-5 fill-none stroke-current stroke-[2.2]"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 9.5 6 6 6-6" />
        </svg>
      </button>
      <nav
        ref={panelRef}
        id="role-panel"
        popover="auto"
        aria-label="직무"
        className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-[28px] bg-white p-5 pb-8 text-ink shadow-lift backdrop:bg-ink/40 md:inset-0 md:m-auto md:h-fit md:w-[600px] md:rounded-3xl md:p-4 md:backdrop:bg-transparent md:supports-[top:anchor(bottom)]:inset-auto md:supports-[top:anchor(bottom)]:top-[calc(anchor(bottom)+8px)] md:supports-[top:anchor(bottom)]:left-[anchor(left)] md:supports-[top:anchor(bottom)]:m-0 md:supports-[top:anchor(bottom)]:[position-anchor:--role]"
      >
        <p className="mb-3 px-3 text-xl font-bold tracking-[-0.035em] md:hidden">
          직무 고르기
        </p>
        <ul className="grid grid-cols-2 gap-1 md:grid-cols-3">
          {roles.map(({ href, label, current }) => (
            <li key={label}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                onClick={() => panelRef.current?.hidePopover()}
                className="flex min-h-12 items-center rounded-xl px-3 text-base font-[550] hover:bg-face aria-[current]:bg-brand aria-[current]:font-[650] aria-[current]:text-white md:px-4"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
