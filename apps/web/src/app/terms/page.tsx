import type { Metadata } from "next";
import Link from "next/link";
import { legalLink, LegalPage, LegalSection } from "@/components/legal";

export const metadata: Metadata = {
  title: "이용약관",
  description: "SolvedBy를 쓸 때 서로 지킬 약속이에요.",
};

// 내용을 바꾸면 날짜도 바꾼다. 회원이 동의한 시각(User.termsAgreedAt)과 비교해 어느 약관에 동의했는지 안다.
const EFFECTIVE_DATE = "2027년 1월 1일";

const SUMMARY = [
  "카드에는 내가 직접 해본 일만 적어요.",
  "기업은 실제로 있는 일자리와 실제 조건만 제안해요.",
  "기업은 돈을 요구할 수 없고, 채용 전에 계좌나 신분증도 요구할 수 없어요.",
  "받은 연락처는 채용 연락에만 써요.",
];

const list = "mt-2 list-disc space-y-1.5 pl-5";

export default function TermsPage() {
  return (
    <LegalPage
      title="이용약관"
      effectiveDate={EFFECTIVE_DATE}
      summary={SUMMARY}
    >
      <LegalSection title="1. 어떤 서비스인가요">
        <p>
          지원자가 해본 일을 카드로 올리면 기업이 읽고 먼저 오퍼를 보내는
          곳이에요. 무료로 쓸 수 있어요. 이 약관은 SolvedBy를 운영하는 사람(이하
          운영자)과 회원 사이의 약속이에요.
        </p>
      </LegalSection>

      <LegalSection title="2. 가입과 계정">
        <ul className={list}>
          <li>만 14세 이상이면 가입할 수 있어요.</li>
          <li>
            이 약관에 동의하고 가입을 마치면 계약이 시작되고, 탈퇴하면 끝나요.
          </li>
          <li>다른 사람의 정보로 가입하거나 계정을 빌려주거나 팔 수 없어요.</li>
          <li>기업 계정은 그 회사를 대신해 채용할 수 있는 사람만 만들어요.</li>
        </ul>
      </LegalSection>

      <LegalSection title="3. 지원자가 지킬 것">
        <ul className={list}>
          <li>
            직접 해본 일을 사실대로 적고, 여럿이 한 일이면 내가 맡은 부분을
            밝혀요.
          </li>
          <li>
            회사의 비밀이나 다른 사람의 개인정보, 허락받지 않은 글과 사진은
            올리지 않아요.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="4. 기업이 지킬 것">
        <ul className={list}>
          <li>
            실제로 뽑으려는 일자리만 제안하고, 급여와 고용 형태, 근무지를
            사실대로 적어요.
          </li>
          <li>
            채용을 이유로 돈이나 물건을 받거나, 채용이 정해지기 전에 계좌번호나
            신분증을 요구하지 않아요.
          </li>
          <li>
            키와 몸무게, 출신 지역, 결혼, 재산, 가족의 직업처럼 일과 관계없는
            정보를 묻지 않아요.
          </li>
          <li>
            성별, 나이, 장애, 종교 같은 이유로 차별하거나 불쾌한 말을 하지
            않아요.
          </li>
          <li>
            지원자의 연락처와 카드는 채용 연락에만 쓰고, 다른 곳에 넘기지 않고,
            채용이 끝나면 지워요.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="5. 오퍼">
        <ul className={list}>
          <li>
            확인된 기업만 보낼 수 있고, 한 기업은 한 지원자에게 한 번만 보내요.
          </li>
          <li>
            지원자는 14일 안에 수락하거나 거절할 수 있고, 답은 바꿀 수 없어요.
          </li>
          <li>
            지원자가 먼저 말을 걸거나 오퍼를 수락하면 서로 대화할 수 있어요.
            대화하다가 커피챗을 요청할 수 있고, 언제든 대화를 끝낼 수 있어요.
          </li>
          <li>
            <strong>수락은 연락을 시작한다는 뜻이에요.</strong> 취업이
            정해지거나 근로계약을 맺은 것은 아니에요.
          </li>
          <li>
            근로계약은 지원자와 기업이 직접 맺어요. 운영자는 계약의 당사자가
            아니에요.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="6. 기업 확인">
        <p>
          운영자는 사업자 정보와 회사 이메일을 보고 실제로 있는 회사인지
          확인해요. &lsquo;확인된 기업&rsquo;은 이 확인을 마쳤다는 뜻이고,
          회사나 근무 조건이 좋다고 보증하는 표시는 아니에요.
        </p>
      </LegalSection>

      <LegalSection title="7. 약속을 어기면">
        <p>
          운영자는 신고나 직접 확인으로 약관을 어긴 것을 알게 되면 그 정도에
          맞게 아래와 같이 할 수 있어요.
        </p>
        <ul className={list}>
          <li>
            기업 확인을 취소해요. 새 오퍼를 보낼 수 없고, 이미 보낸 오퍼도
            지원자가 수락할 수 없어요.
          </li>
          <li>문제가 있는 카드나 오퍼를 내려요.</li>
          <li>여러 번 어기거나 피해가 크면 계정을 쓸 수 없게 해요.</li>
        </ul>
        <p className="mt-4">
          이유를 알려드리고, 잘못된 결정이라고 생각하면 아래 연락처로 다시 살펴
          달라고 할 수 있어요. 급하게 피해를 막아야 할 때는 먼저 조치하고 바로
          알려드려요.
        </p>
      </LegalSection>

      <LegalSection title="8. 내가 쓴 글">
        <p>
          카드와 오퍼의 권리는 쓴 사람에게 있어요. 운영자는 서비스 안에서
          보여주는 데에만 쓰고, 광고 같은 다른 곳에 쓰려면 먼저 허락을 받아요.
          카드를 비공개로 바꾸거나 탈퇴하면 더 보여주지 않아요.
        </p>
      </LegalSection>

      <LegalSection title="9. 서비스가 멈추거나 끝날 때">
        <p>
          점검이나 고장으로 잠시 멈출 수 있어요. 미리 알 수 있으면 먼저 알리고,
          서비스를 끝낼 때는 30일 전에 알려드려요.
        </p>
      </LegalSection>

      <LegalSection title="10. 책임">
        <ul className={list}>
          <li>운영자의 잘못으로 회원에게 손해가 생기면 법에 따라 책임져요.</li>
          <li>
            회원이 쓴 내용이 사실인지, 회원끼리 정한 약속이 지켜지는지는
            보증하지 않아요. 다만 신고를 받으면 확인하고 조치해요.
          </li>
          <li>
            천재지변처럼 운영자가 막을 수 없는 일로 생긴 손해는 책임지지 않아요.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="11. 약관이 바뀌면">
        <p>
          바뀌기 7일 전에 이 화면에서 알려드려요. 회원에게 불리하게 바뀌면 30일
          전에 이메일로도 알려드려요. 동의하지 않으면 적용되기 전에 탈퇴할 수
          있어요. 이 내용을 함께 알렸는데도 적용되는 날까지 거절하지 않으면
          동의한 것으로 봐요.
        </p>
      </LegalSection>

      <LegalSection title="12. 다툼이 생기면">
        <p>
          먼저 이야기해서 풀고, 그래도 안 되면 대한민국 법에 따르며 법에서 정한
          법원에서 해결해요.
        </p>
        <p className="mt-4">
          문의:{" "}
          {process.env.PRIVACY_OFFICER_EMAIL ? (
            <a
              href={`mailto:${process.env.PRIVACY_OFFICER_EMAIL}`}
              className={legalLink}
            >
              {process.env.PRIVACY_OFFICER_EMAIL}
            </a>
          ) : (
            <span className="font-semibold">아직 정하지 않았어요</span>
          )}
        </p>
        <p className="mt-4">
          개인정보를 어떻게 다루는지는{" "}
          <Link href="/privacy" className={legalLink}>
            개인정보 처리방침
          </Link>
          에 있어요.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
