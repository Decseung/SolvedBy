"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { JOB_DETAILS, JOB_ROLES, jobLabel, type JobRole } from "@/lib/job-role";

const all = Object.keys(JOB_ROLES) as JobRole[];
const hasDetails = (role: JobRole) => Object.keys(JOB_DETAILS[role]).length > 0;
const roles = all.filter(hasDetails);
/** 세부 직무가 없는 "기타"는 누르면 바로 걸러진다. */
const plainRoles = all.filter((role) => !hasDetails(role));
/** 두 줄로 세웠을 때 한 줄의 개수 */
const ROWS = 8;

const cell =
  "flex min-h-12 w-full items-center gap-1 rounded-xl px-3 text-left text-base font-[550] hover:bg-face md:min-h-11";
const link = `${cell} md:[[role=tabpanel]_&]:hover:bg-face-deep aria-[current]:hover:bg-brand-deep! aria-[current]:bg-brand aria-[current]:font-[650] aria-[current]:text-white`;

/**
 * 큰 직무를 고르면 세부 직무가 보인다. 넓은 화면에서는 나란히, 휴대폰에서는 같은
 * 판 안에서 다음 단계로 넘어간다. 바깥을 누르거나 Esc를 누르면 닫히는 것은
 * popover가 맡는다.
 */
export function RolePicker({
  jobRole,
  jobDetail,
  skill,
}: {
  jobRole?: JobRole;
  jobDetail?: string;
  skill?: string;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const detailsRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef(new Map<JobRole, HTMLButtonElement>());
  const [browsing, setBrowsing] = useState<JobRole>(roles[0]);
  /** 휴대폰에서만 쓰는 단계 */
  const [inDetails, setInDetails] = useState(false);

  const href = (role?: JobRole, detail?: string) => {
    const params = new URLSearchParams();
    if (role) params.set("jobRole", role);
    if (detail) params.set("jobDetail", detail);
    if (skill) params.set("skill", skill);
    const query = params.toString();
    return query ? `/candidates?${query}` : "/candidates";
  };
  const close = () => panelRef.current?.hidePopover();

  function openRole(role: JobRole) {
    flushSync(() => {
      setBrowsing(role);
      setInDetails(true);
    });
    // 휴대폰에서는 누른 버튼이 가려지므로 새로 보이는 쪽으로 초점을 옮긴다.
    const tab = tabRefs.current.get(role);
    if (tab && getComputedStyle(tab).visibility === "hidden") {
      detailsRef.current?.focus();
    }
  }

  function goBack() {
    flushSync(() => setInDetails(false));
    tabRefs.current.get(browsing)?.focus();
  }

  function onTabKey(event: React.KeyboardEvent, index: number) {
    const target = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      ArrowRight: index + ROWS,
      ArrowLeft: index - ROWS,
      Home: 0,
      End: roles.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const role = roles[target];
    if (role) tabRefs.current.get(role)?.focus();
  }

  return (
    <>
      <button
        type="button"
        popoverTarget="role-panel"
        className={`flex min-h-[60px] items-center gap-2.5 rounded-2xl pr-4 pl-5 text-left text-base [anchor-name:--role] md:min-w-[210px] ${
          jobRole
            ? "bg-brand-soft text-brand"
            : "bg-face text-ink hover:bg-face-deep"
        }`}
      >
        <span className={`shrink-0 ${jobRole ? "" : "font-[650]"}`}>직무</span>
        <span className={jobRole ? "font-bold" : "text-muted"}>
          {jobRole ? jobLabel(jobRole, jobDetail) : "전체"}
        </span>
        <Chevron d="m6 9.5 6 6 6-6" className="ml-auto" />
      </button>
      <nav
        ref={panelRef}
        id="role-panel"
        popover="auto"
        aria-label="직무"
        onBeforeToggle={(event) => {
          if (event.newState !== "open") return;
          setBrowsing(jobRole && hasDetails(jobRole) ? jobRole : roles[0]);
          setInDetails(false);
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-[28px] bg-white p-4 pb-8 text-ink shadow-lift backdrop:bg-ink/40 md:inset-0 md:m-auto md:h-fit md:w-[min(720px,calc(100vw-52px))] md:rounded-3xl md:p-4 md:backdrop:bg-transparent md:supports-[top:anchor(bottom)]:inset-auto md:supports-[top:anchor(bottom)]:top-[calc(anchor(bottom)+8px)] md:supports-[top:anchor(bottom)]:left-[anchor(left)] md:supports-[top:anchor(bottom)]:m-0 md:supports-[top:anchor(bottom)]:max-h-[calc(100dvh-anchor(bottom)-24px)] md:supports-[top:anchor(bottom)]:[position-anchor:--role]"
      >
        {/* 휴대폰에서는 두 단계를 한 칸에 겹쳐서, 넘어갈 때 판의 높이가 바뀌지 않는다. */}
        <div className="grid *:[grid-area:1/1] md:grid-cols-[9fr_10fr] md:gap-4 md:*:[grid-area:auto]">
          <div className={inDetails ? "max-md:invisible" : ""}>
            <Link
              href={href()}
              aria-current={jobRole ? undefined : "page"}
              onClick={close}
              className={link}
            >
              직무 전체
            </Link>
            <div className="mt-1 grid grid-flow-col grid-cols-2 grid-rows-8 gap-1">
              <div
                role="tablist"
                aria-label="큰 직무"
                aria-orientation="vertical"
                className="contents"
              >
                {roles.map((role, index) => (
                  <button
                    key={role}
                    ref={(node) => {
                      if (node) tabRefs.current.set(role, node);
                      else tabRefs.current.delete(role);
                    }}
                    type="button"
                    role="tab"
                    id={`role-${role}`}
                    aria-controls="role-details"
                    aria-selected={role === browsing}
                    tabIndex={role === browsing ? 0 : -1}
                    onClick={() => openRole(role)}
                    onKeyDown={(event) => onTabKey(event, index)}
                    className={`${cell} md:aria-selected:bg-face-deep ${role === jobRole ? "font-bold text-brand max-md:bg-brand-soft" : ""}`}
                  >
                    {JOB_ROLES[role]}
                    <Chevron
                      d="m9.5 6 6 6-6 6"
                      className={`ml-auto ${role === jobRole ? "" : "text-hint"} ${role === browsing ? "" : "md:hidden"}`}
                    />
                  </button>
                ))}
              </div>
              {plainRoles.map((role) => (
                <Link
                  key={role}
                  href={href(role)}
                  aria-current={role === jobRole ? "page" : undefined}
                  onClick={close}
                  className={link}
                >
                  {JOB_ROLES[role]}
                </Link>
              ))}
            </div>
          </div>
          <div
            ref={detailsRef}
            id="role-details"
            role="tabpanel"
            aria-labelledby={`role-${browsing}`}
            tabIndex={-1}
            className={`outline-none md:rounded-2xl md:bg-face md:p-2 ${inDetails ? "" : "max-md:invisible"}`}
          >
            <button
              type="button"
              onClick={goBack}
              aria-label="큰 직무로 돌아가기"
              className={`${cell} mb-1 pl-1 text-xl font-bold tracking-[-0.035em] md:hidden`}
            >
              <Chevron d="m14.5 6-6 6 6 6" className="mx-1" />
              {JOB_ROLES[browsing]}
            </button>
            <ul className="grid grid-cols-2 gap-1">
              <li className="col-span-2">
                <Link
                  href={href(browsing)}
                  aria-current={
                    browsing === jobRole && !jobDetail ? "page" : undefined
                  }
                  onClick={close}
                  className={link}
                >
                  {JOB_ROLES[browsing]} 전체
                </Link>
              </li>
              {Object.entries(JOB_DETAILS[browsing]).map(([detail, label]) => (
                <li key={detail} className="grid">
                  <Link
                    href={href(browsing, detail)}
                    aria-current={
                      browsing === jobRole && detail === jobDetail
                        ? "page"
                        : undefined
                    }
                    onClick={close}
                    className={link}
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </nav>
    </>
  );
}

function Chevron({ d, className }: { d: string; className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`size-5 shrink-0 fill-none stroke-current stroke-[2.2] ${className}`}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}
