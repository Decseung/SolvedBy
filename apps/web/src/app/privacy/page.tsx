import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "개인정보 처리방침",
  description: "SolvedBy가 어떤 정보를 왜 받고 언제 지우는지 알려드려요.",
};

// 내용을 바꾸면 날짜도 바꾼다. 보관 기간은 API의 ExpiredRecordsService와 같아야 한다.
const EFFECTIVE_DATE = "2027년 1월 1일";

// 저장소가 공개라서 담당자 이름과 연락처는 코드 대신 환경 변수에 적는다.
const OFFICER = {
  name: process.env.PRIVACY_OFFICER_NAME,
  email: process.env.PRIVACY_OFFICER_EMAIL,
};

const SUMMARY = [
  "연락처는 내가 오퍼를 수락한 기업에만 보여요.",
  "공개한 카드는 로그인하지 않은 사람도 볼 수 있어요.",
  "탈퇴하면 내 정보를 바로 지워요.",
  "광고에 쓰거나 팔지 않아요.",
];

const COLLECTED = [
  {
    who: "모든 회원",
    items: [
      {
        what: "이메일, 비밀번호",
        why: "로그인, 비밀번호 찾기, 알림 메일",
        until: "탈퇴할 때까지",
      },
      {
        what: "구글·카카오·깃허브의 회원 번호와 이메일",
        why: "소셜 로그인. 쓰는 사람만 받아요.",
        until: "연결을 끊거나 탈퇴할 때까지. 이메일은 탈퇴할 때까지",
      },
      {
        what: "로그인 기록",
        why: "로그인 상태를 이어 가고 훔친 로그인을 막기",
        until: "14일",
      },
      {
        what: "인증번호와 비밀번호 재설정 기록",
        why: "이메일 주인인지 확인하고 너무 자주 보내는 것을 막기",
        until: "하루",
      },
      {
        what: "접속한 IP 주소",
        why: "짧은 시간에 너무 많이 요청하는 것을 막기",
        until: "길어도 한 시간. DB에는 저장하지 않아요.",
      },
    ],
  },
  {
    who: "지원자",
    items: [
      {
        what: "카드에 적은 이름, 직무, 잘 다루는 것, 경험, 참고 링크",
        why: "기업에 나를 소개하기",
        until: "카드에서 지우거나 탈퇴할 때까지",
      },
      {
        what: "연락받을 이메일",
        why: "오퍼 알림, 수락한 기업과 연락하기",
        until: "탈퇴할 때까지",
      },
      {
        what: "받은 오퍼와 답, 신고한 내용",
        why: "오퍼 주고받기, 신고 처리",
        until: "나나 그 기업이 탈퇴할 때까지",
      },
    ],
  },
  {
    who: "기업",
    items: [
      {
        what: "회사 이름, 소개, 위치, 홈페이지",
        why: "지원자에게 회사를 소개하기",
        until: "탈퇴할 때까지",
      },
      {
        what: "사업자등록번호, 상호, 회사 이메일",
        why: "실제로 있는 회사인지 확인하기",
        until: "탈퇴할 때까지",
      },
      {
        what: "대표자 이름, 개업일",
        why: "국세청 정보와 맞는지 확인하기",
        until: "확인할 때만 쓰고 저장하지 않아요.",
      },
      {
        what: "보낸 오퍼, 저장한 카드",
        why: "오퍼 주고받기, 카드 다시 보기",
        until: "나나 그 지원자가 탈퇴할 때까지",
      },
    ],
  },
];

const HELP = [
  ["개인정보침해 신고센터", "118", "https://privacy.kisa.or.kr"],
  ["개인정보 분쟁조정위원회", "1833-6972", "https://www.kopico.go.kr"],
  ["대검찰청", "1301", "https://www.spo.go.kr"],
  ["경찰청", "182", "https://ecrm.police.go.kr"],
];

const link =
  "font-semibold text-brand underline underline-offset-4 hover:text-brand-deep";

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main className="page-x pt-8 pb-24 sm:pt-12">
        <div className="mx-auto max-w-[760px]">
          <h1 className="display text-[34px] sm:text-[44px]">
            개인정보 처리방침
          </h1>
          <p className="mt-2 text-muted">{EFFECTIVE_DATE}부터 적용해요.</p>
          <ul className="mt-8 grid gap-2 rounded-[28px] bg-brand-soft p-6 text-lg sm:p-8">
            {SUMMARY.map((text) => (
              <li key={text} className="font-semibold">
                {text}
              </li>
            ))}
          </ul>

          <Section title="어떤 정보를 왜 받나요">
            <p>
              서비스를 쓰는 데 필요한 정보만 받아요. 주민등록번호, 건강, 종교
              같은 민감한 정보는 받지 않으니 카드에도 적지 말아 주세요.
            </p>
            {COLLECTED.map(({ who, items }) => (
              <div key={who} className="mt-8">
                <h3 className="text-xl font-bold tracking-[-0.03em]">{who}</h3>
                <ul className="mt-2">
                  {items.map(({ what, why, until }) => (
                    <li key={what} className="border-t border-line py-4">
                      <p className="font-semibold">{what}</p>
                      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 text-base">
                        <dt className="text-muted">쓰는 곳</dt>
                        <dd>{why}</dd>
                        <dt className="text-muted">보관</dt>
                        <dd>{until}</dd>
                      </dl>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Section>

          <Section title="누구에게 넘기나요">
            <p>
              <strong>지원자가 오퍼를 수락한 기업.</strong> 수락할 때 동의를
              받고 카드에 적은 연락 이메일을 보여줘요. 기업은 채용 연락에만 쓸
              수 있고, 채용이 끝나면 지워야 해요. 수락하지 않으면 넘기지 않아요.
            </p>
            <p className="mt-4">
              <strong>국세청.</strong> 기업 확인을 신청하면 사업자등록번호,
              상호, 대표자 이름, 개업일을 공공데이터포털의 국세청 조회 서비스에
              보내 맞는지 물어봐요.
            </p>
            <p className="mt-4">
              그 밖에는 법에 따라 요청받은 경우가 아니면 넘기지 않아요. 다른
              회사에 처리를 맡기거나 해외로 보내는 정보도 지금은 없어요. 생기면
              여기에 먼저 적을게요.
            </p>
          </Section>

          <Section title="어떻게 지우나요">
            <p>
              탈퇴하면 DB에서 바로 지우고 되살릴 수 없어요. 기간이 지난 로그인
              기록과 인증 기록은 한 시간마다 자동으로 지워요. 이미 보낸 메일과
              기업이 따로 적어 둔 연락처는 저희가 지울 수 없어요.
            </p>
          </Section>

          <Section title="내 정보를 직접 관리하려면">
            <p>
              <Link href="/me/card" className={link}>
                내 카드
              </Link>
              와{" "}
              <Link href="/me/company" className={link}>
                내 회사
              </Link>
              에서 보고 고칠 수 있고,{" "}
              <Link href="/me/account" className={link}>
                내 계정
              </Link>
              에서 탈퇴할 수 있어요. 화면에서 할 수 없는 열람, 정정, 삭제, 처리
              정지, 동의 철회는 아래 담당자에게 요청해 주세요. 본인인지 확인한
              뒤 10일 안에 답할게요. 대리인이 요청할 때는 위임장이 필요해요.
            </p>
            <p className="mt-4">만 14세 미만은 가입할 수 없어요.</p>
          </Section>

          <Section title="쿠키를 쓰나요">
            <p>
              로그인을 이어 가는 데 필요한 쿠키만 써요. 방문 기록을 모으거나
              광고에 쓰는 쿠키는 없어요. 로그인했다는 표시와 가입 전에 쓰던 카드
              내용은 내 브라우저에만 저장돼요. 브라우저 설정에서 쿠키를 막을 수
              있지만, 그러면 로그인할 수 없어요.
            </p>
          </Section>

          <Section title="어떻게 지키나요">
            <ul className="list-disc space-y-1 pl-5">
              <li>비밀번호는 원래 글자를 알 수 없게 바꿔서 저장해요.</li>
              <li>로그인 쿠키는 화면의 코드가 읽을 수 없게 막아요.</li>
              <li>연락처는 수락한 기업인지 서버에서 확인한 뒤에만 내보내요.</li>
              <li>
                운영 화면은 허락받은 운영자만 열 수 있고, 들어올 때마다
                확인해요.
              </li>
            </ul>
          </Section>

          <Section title="누구에게 물어보나요">
            <p>
              개인정보 보호책임자:{" "}
              <span className="font-semibold">
                {OFFICER.name ?? "아직 정하지 않았어요"}
              </span>
              {OFFICER.email && (
                <>
                  {" · "}
                  <a href={`mailto:${OFFICER.email}`} className={link}>
                    {OFFICER.email}
                  </a>
                </>
              )}
            </p>
            <p className="mt-4">
              답이 충분하지 않다면 아래 기관에 도움을 요청할 수 있어요.
            </p>
            <ul className="mt-2">
              {HELP.map(([name, phone, url]) => (
                <li
                  key={name}
                  className="flex min-h-11 flex-wrap items-center gap-x-3"
                >
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={link}
                  >
                    {name}
                  </a>
                  <span className="tabular-nums">{phone}</span>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="내용이 바뀌면">
            <p>
              바뀌기 7일 전에, 회원에게 불리하게 바뀌면 30일 전에 이 화면에서
              알려드릴게요.
            </p>
          </Section>
        </div>
      </main>
    </>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-14 leading-[1.7]">
      <h2 className="mb-3 text-2xl font-bold tracking-[-0.035em]">{title}</h2>
      {children}
    </section>
  );
}
