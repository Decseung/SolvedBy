"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { Logo } from "./logo";
import { useSession } from "@/lib/session";

const item =
  "flex h-11 min-w-11 items-center justify-center rounded-xl px-2.5 hover:bg-face aria-[current]:text-brand aria-[current]:font-bold sm:px-3.5";

export function SiteHeader() {
  // 로그인하면 메뉴가 늘어서, 휴대폰에서도 한 줄에 들어가게 로고를 줄인다.
  const { user } = useSession();

  return (
    <header className="sticky top-0 z-10 bg-white">
      <div className="page-x mx-auto flex min-h-[68px] max-w-[1480px] flex-wrap items-center justify-between">
        <Link
          href="/"
          aria-label="SolvedBy 홈"
          className="flex h-11 items-center rounded-lg"
        >
          <Logo compact={Boolean(user)} />
        </Link>
        {/* 동적 주소에서는 usePathname이 요청 시점까지 기다려서, 그동안 현재 위치 표시 없이 그린다. */}
        <Suspense fallback={<Menu pathname={null} />}>
          <CurrentMenu />
        </Suspense>
      </div>
    </header>
  );
}

function CurrentMenu() {
  return <Menu pathname={usePathname()} />;
}

function Menu({ pathname }: { pathname: string | null }) {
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
        className="-mr-2.5 ml-auto flex flex-wrap justify-end font-[550] text-base sm:-mr-3.5"
      >
        {link("/candidates", "카드 둘러보기")}
        {user?.role === "CANDIDATE" && link("/me/card", "내 카드")}
        {user?.role === "COMPANY" && link("/me/company", "내 회사")}
        {user && link("/offers", "오퍼")}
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
          className="w-full pb-2 text-right text-[15px] text-danger"
        >
          로그아웃하지 못했어요. {failure}
        </p>
      )}
    </>
  );
}
