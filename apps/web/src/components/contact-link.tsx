/** 오퍼를 수락한 지원자의 연락처. 누르면 메일 쓰기가 열린다. */
export function ContactLink({ email }: { email: string }) {
  return (
    <a
      href={`mailto:${encodeURIComponent(email).replace("%40", "@")}`}
      aria-label={`${email}로 메일 쓰기`}
      className="inline-flex min-h-11 items-center rounded-lg text-[17px] font-bold tracking-[-0.03em] break-all sm:text-xl underline decoration-2 underline-offset-4 hover:text-brand-deep"
    >
      {email}
    </a>
  );
}
