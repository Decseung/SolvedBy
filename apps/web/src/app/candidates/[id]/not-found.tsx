import Link from "next/link";

export default function CandidateNotFound() {
  return (
    <div className="py-10 md:py-16">
      <h1 className="display text-[30px] md:text-[44px]">
        카드를 찾을 수 없어요
      </h1>
      <p className="mt-4 text-lg text-muted">
        지원자가 비공개로 바꿨거나 주소가 잘못됐을 수 있어요.
      </p>
      <Link
        href="/candidates"
        className="button mt-8 bg-brand text-white hover:bg-brand-deep"
      >
        다른 카드 보기
      </Link>
    </div>
  );
}
