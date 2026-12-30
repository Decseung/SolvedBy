"use client";

export default function CandidatesError({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="py-12 md:py-20">
      <h1 className="display text-[30px] md:text-[44px]">
        카드를 불러오지 못했어요
      </h1>
      <p className="mt-4 text-lg text-muted">
        연결이 잠시 끊긴 것 같아요. 조금 뒤에 다시 시도해 주세요.
      </p>
      <button
        type="button"
        onClick={retry}
        className="button mt-8 bg-brand text-white hover:bg-brand-deep"
      >
        다시 불러오기
      </button>
    </div>
  );
}
