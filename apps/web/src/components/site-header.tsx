"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { useSession } from "@/lib/session";

const item =
  "flex h-11 min-w-11 items-center justify-center decoration-2 underline-offset-8 hover:underline aria-[current]:text-blue aria-[current]:underline";

export function SiteHeader({ onBlue = false }: { onBlue?: boolean }) {
  return (
    <header
      className={`page-x flex min-h-16 flex-wrap items-center justify-between gap-x-4 ${onBlue ? "bg-blue text-white" : "bg-white"}`}
    >
      <Link
        href="/"
        lang="en"
        className="flex h-11 items-center font-serif text-[22px] font-semibold tracking-tight"
      >
        SolvedBy
      </Link>
      {/* 동적 주소에서는 usePathname이 요청 시점까지 기다려서, 그동안 현재 위치 표시 없이 그린다. */}
      <Suspense fallback={<Menu pathname={null} onBlue={onBlue} />}>
        <CurrentMenu onBlue={onBlue} />
      </Suspense>
    </header>
  );
}

function CurrentMenu({ onBlue }: { onBlue: boolean }) {
  return <Menu pathname={usePathname()} onBlue={onBlue} />;
}

function Menu({
  pathname,
  onBlue,
}: {
  pathname: string | null;
  onBlue: boolean;
}) {
  const { status, user, logout } = useSession();
  const [leaving, setLeaving] = useState(false);
  const [failure, setFailure] = useState("");

  const link = (href: string, label: string, className = "") => (
    <Link
      href={href}
      aria-current={
        pathname === href
          ? "page"
          : pathname?.startsWith(`${href}/`)
            ? "true"
            : undefined
      }
      className={`${item} ${className}`}
    >
      {label}
    </Link>
  );

  async function onLogout() {
    setLeaving(true);
    setFailure("");
    try {
      await logout();
    } catch (error) {
      setFailure((error as Error).message);
    }
    setLeaving(false);
  }

  // 확인하는 동안에는 비로그인 메뉴의 자리를 잡아 둬서 덜컥거리지 않게 한다.
  const pending = status === "loading" ? "invisible" : "";

  return (
    <>
      <nav
        aria-label="주요 메뉴"
        className="ml-auto flex flex-wrap justify-end gap-x-3 text-[15px] font-medium sm:gap-x-6 sm:text-base"
      >
        {!user && link("/#write", "내 문제 써보기", pending)}
        {link("/candidates", "지원자 보기")}
        {user?.role === "CANDIDATE" && link("/me/card", "내 카드")}
        {user &&
          link("/offers", user.role === "COMPANY" ? "보낸 오퍼" : "오퍼")}
        {user ? (
          <button
            type="button"
            onClick={() => void onLogout()}
            disabled={leaving}
            className={item}
          >
            {leaving ? "나가는 중…" : "로그아웃"}
          </button>
        ) : (
          link("/login", "로그인", pending)
        )}
      </nav>
      {failure && (
        <p
          role="alert"
          className={`w-full pb-2 text-right text-[15px] ${onBlue ? "text-white" : "text-[#b3261e]"}`}
        >
          로그아웃하지 못했어요. {failure}
        </p>
      )}
    </>
  );
}
