import Link from "next/link";

export default function CandidateNotFound() {
  return (
    <div className="mt-6 bg-mist p-6">
      <h1 className="text-xl font-bold">카드를 찾을 수 없어요</h1>
      <p className="mt-1 text-base">
        지원자가 비공개로 바꿨거나 주소가 잘못됐을 수 있어요.
      </p>
      <Link
        href="/candidates"
        className="mt-5 inline-flex h-11 items-center bg-ink px-5 text-[15px] font-semibold text-white hover:bg-blue"
      >
        다른 카드 보기
      </Link>
    </div>
  );
}
