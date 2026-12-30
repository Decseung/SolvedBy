"use client";

export default function CandidatesError({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="mt-8 bg-mist p-6">
      <h1 className="text-xl font-bold">카드를 불러오지 못했어요</h1>
      <p className="mt-1 text-base">
        서버와 연결이 잠시 끊긴 것 같아요. 조금 뒤에 다시 시도해 주세요.
      </p>
      <button
        type="button"
        onClick={retry}
        className="mt-5 h-11 bg-ink px-5 text-[15px] font-semibold text-white hover:bg-blue"
      >
        다시 불러오기
      </button>
    </div>
  );
}
