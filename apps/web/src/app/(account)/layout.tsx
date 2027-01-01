import Link from "next/link";
import { Logo } from "@/components/logo";

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      {/* 할 일이 하나뿐인 화면이라 메뉴 없이 로고만 둔다. */}
      <header className="absolute inset-x-0 top-0 z-10 px-5 pt-3 lg:left-1/2 lg:px-10 lg:pt-7">
        <Link
          href="/"
          aria-label="SolvedBy 홈"
          className="inline-flex h-11 items-center rounded-lg"
        >
          <Logo />
        </Link>
      </header>
      {children}
    </div>
  );
}
