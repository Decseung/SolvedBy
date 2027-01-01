"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Logo } from "./logo";
import { onUnreadChanged } from "@/lib/chat";
import { api } from "@/lib/client-api";
import { useSession } from "@/lib/session";

const item =
  "relative flex h-11 min-w-11 items-center justify-center rounded-xl px-1.5 hover:bg-face min-[360px]:px-2.5 aria-[current]:text-brand aria-[current]:font-bold sm:px-3.5";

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

/** 안 읽은 대화의 수. 화면을 옮기거나 탭으로 돌아올 때 다시 센다. */
function useUnread(isSignedIn: boolean, pathname: string | null) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!isSignedIn || pathname === null) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      api<{ count: number }>("/chats/unread", { signal: controller.signal })
        .then((next) => setCount(next.count))
        // 세지 못해도 메뉴는 그대로 쓸 수 있다.
        .catch(() => undefined);
    };
    // 메시지가 잇달아 와도 한 번만 센다.
    const loadSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 500);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") loadSoon();
    };
    load();
    const unsubscribe = onUnreadChanged(loadSoon);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      clearTimeout(timer);
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isSignedIn, pathname]);
  return isSignedIn ? count : 0;
}

function Menu({ pathname }: { pathname: string | null }) {
  const { status, user } = useSession();

  const unread = useUnread(Boolean(user), pathname);

  const link = (href: string, label: React.ReactNode, className = "") => (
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

  // 확인하는 동안에는 비로그인 메뉴의 자리를 잡아 둬서 덜컥거리지 않게 한다.
  const pending = status === "loading" ? "invisible" : "";

  return (
    <nav
      aria-label="주요 메뉴"
      className="-mr-2.5 ml-auto flex flex-wrap justify-end font-[550] text-base sm:-mr-3.5"
    >
      {link(
        "/candidates",
        // 로그인하면 메뉴가 많아서 좁은 화면에서는 짧게 적는다.
        <>
          카드
          <span className={user ? "max-sm:sr-only" : ""}>&nbsp;둘러보기</span>
        </>,
      )}
      {user?.role === "CANDIDATE" && link("/me/card", "내 카드")}
      {user?.role === "COMPANY" && link("/me/company", "내 회사")}
      {user && link("/offers", "오퍼")}
      {user &&
        link(
          "/chats",
          <>
            대화
            {unread > 0 && (
              // 숫자가 생겨도 메뉴가 밀려 두 줄이 되지 않게 글자 위에 띄운다.
              <span className="absolute -top-1.5 -right-1 rounded-full bg-brand px-1.5 text-sm leading-5 font-bold text-white tabular-nums">
                <span className="sr-only">안 읽은 대화 </span>
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </>,
        )}
      {user
        ? link("/me/account", "내 계정")
        : link("/login", "로그인", pending)}
    </nav>
  );
}
