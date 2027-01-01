"use client";

import Link from "next/link";
import { Fragment, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Byline } from "@/components/byline";
import { CompanyAbout } from "@/components/company-about";
import { PreferenceList } from "@/app/me/card/preference-section";
import { ContactLink } from "@/components/contact-link";
import { Tick } from "@/components/logo";
import { OfferDetailList } from "@/components/offer-details";
import { ErrorText, useAction } from "@/app/me/card/form";
import { api, ApiError } from "@/lib/client-api";
import { type JobRole, jobLabel } from "@/lib/job-role";
import {
  compareTerms,
  type JobPreference,
  preferenceList,
} from "@/lib/job-preference";
import type { OfferDetails } from "@/lib/offer-details";
import { type OfferTerms, termList } from "@/lib/offer-terms";
import type { CompanyInfo } from "@/lib/session";
import { type MyReport, Report } from "@/components/report";
import { OFFER_REPORT_REASONS } from "@/lib/report-reason";

interface Offer extends OfferTerms, OfferDetails {
  id: string;
  position: string;
  message: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "EXPIRED" | "REMOVED";
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
  /** 이 오퍼로 주고받은 메시지 수 */
  messageCount: number;
}

export interface ReceivedOffer extends Omit<Offer, "position" | "message"> {
  /** 운영자가 내린 오퍼면 내용이 오지 않는다. */
  position: string | null;
  message: string | null;
  company: Omit<CompanyInfo, "id" | "verification"> & {
    /** 국세청과 운영자가 확인한 기업인지 */
    isVerified: boolean;
  };
  /** 이 기업에 내 희망 조건을 열었는지 */
  isPreferenceOpen: boolean;
  /** 내가 신고했으면 처리 상태 */
  report: MyReport | null;
}

export interface SentOffer extends Offer {
  candidate: {
    id: string;
    displayName: string;
    jobRole: JobRole;
    jobDetail: string | null;
    headline: string;
    isPublished: boolean;
  };
  contactEmail: string | null;
  /** 지원자가 열어 줬을 때만 온다. */
  preference: JobPreference | null;
  /** 운영자가 내렸으면 그 이유 */
  removedReason: string | null;
}

const day = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "long",
  day: "numeric",
});
const formatDay = (iso: string) => day.format(new Date(iso));

const primary =
  "button bg-brand text-white hover:bg-brand-deep disabled:cursor-default disabled:bg-muted";
const secondary =
  "button bg-face-deep hover:bg-line disabled:cursor-default disabled:text-muted";
const danger =
  "button bg-danger text-white hover:bg-ink disabled:cursor-default disabled:bg-muted";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** 받은 시각 기준으로 남은 기간. 하루가 안 남으면 시간으로 센다. */
function timeLeft(expiresAt: string, now: number) {
  const left = new Date(expiresAt).getTime() - now;
  if (left >= DAY) return `${Math.ceil(left / DAY)}일 남음`;
  if (left >= HOUR) return `${Math.floor(left / HOUR)}시간 남음`;
  return "곧 마감";
}

const isUrgent = (expiresAt: string, now: number) =>
  new Date(expiresAt).getTime() - now < 3 * DAY;

/** 오른쪽 위에서 상태를 한 단어로 알려준다. */
function Badge({
  offer,
  now,
}: {
  offer: Pick<Offer, "status" | "expiresAt">;
  now: number;
}) {
  const [text, color] = {
    PENDING: [
      timeLeft(offer.expiresAt, now),
      isUrgent(offer.expiresAt, now)
        ? "bg-danger text-white"
        : "bg-brand-soft text-brand-deep",
    ],
    ACCEPTED: ["수락", "bg-peach text-ink"],
    DECLINED: ["거절", "bg-face-deep text-muted"],
    EXPIRED: ["기한 지남", "bg-face-deep text-muted"],
    REMOVED: ["내려짐", "bg-face-deep text-muted"],
  }[offer.status];
  return (
    <span
      className={`shrink-0 rounded-xl px-3 py-1 text-base font-semibold whitespace-nowrap tabular-nums ${color}`}
    >
      {text}
    </span>
  );
}

/** 답할 수 있는 날을 하루 한 칸으로 그린다. */
function DaysLeft({
  offer,
  now,
}: {
  offer: Pick<Offer, "createdAt" | "expiresAt">;
  now: number;
}) {
  const end = new Date(offer.expiresAt).getTime();
  const total = Math.round((end - new Date(offer.createdAt).getTime()) / DAY);
  const left = Math.ceil((end - now) / DAY);
  return (
    <div aria-hidden="true" className="mt-2.5 flex gap-1">
      {Array.from({ length: total }, (_, i) => (
        <i
          key={i}
          className={`h-2 flex-1 rounded-full ${i < left ? "bg-brand-bright" : "bg-face-deep"}`}
        />
      ))}
    </div>
  );
}

/** 수락할지 정할 때 가장 먼저 보는 조건. 급여만 크게 보여주고, 내 희망 조건과 견준다. */
function Terms({
  offer,
  preference,
}: {
  offer: OfferTerms & Pick<Offer, "status">;
  preference: JobPreference | null;
}) {
  const terms = termList(offer);
  const wishes = preference && compareTerms(offer, preference);
  if (terms.length === 0) return null;
  return (
    <dl
      className={`mt-4 grid grid-cols-2 gap-x-6 gap-y-3 rounded-2xl px-4 py-3.5 sm:px-5 ${offer.status === "PENDING" ? "bg-face" : "bg-white"}`}
    >
      {terms.map(({ label, text }) => (
        <div key={label} className={label === "급여" ? "col-span-2" : ""}>
          <dt className="text-base text-muted">{label}</dt>
          <dd
            className={
              label === "급여"
                ? "text-xl font-bold tracking-[-0.03em] tabular-nums"
                : "font-semibold"
            }
          >
            {text}
          </dd>
          <Wish {...wishes?.get(label)} />
        </div>
      ))}
    </dl>
  );
}

/** 이 조건이 내 희망과 맞는지. 지원자 화면에만 나온다. */
function Wish({ wish, fits }: { wish?: string; fits?: boolean | null }) {
  if (!wish) return null;
  return fits ? (
    <dd className="text-base font-semibold text-brand">희망과 맞아요</dd>
  ) : (
    <dd className="text-base text-muted">
      {fits === false && (
        <span className="font-semibold text-ink">희망과 달라요 </span>
      )}
      <span className="inline-block">내 희망: {wish}</span>
    </dd>
  );
}

/** 연락처를 기업에 넘기기 전에 법에서 알리라고 정한 다섯 가지를 보여준다. */
function ContactConsent({
  companyName,
  preference,
  openPreference,
  onOpenPreference,
}: {
  companyName: string;
  preference: JobPreference | null;
  openPreference: boolean;
  onOpenPreference: (open: boolean) => void;
}) {
  const facts = [
    ["받는 곳", companyName],
    ["넘기는 것", "카드에 적은 연락 이메일"],
    ["쓰는 곳", "채용 연락"],
    ["보관", "채용이 끝날 때까지"],
  ];
  return (
    <>
      <p className="font-semibold">내 연락처를 기업에 알려 줄까요?</p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {facts.map(([label, text]) => (
          <Fragment key={label}>
            <dt className="text-muted">{label}</dt>
            <dd className="min-w-0 break-words">{text}</dd>
          </Fragment>
        ))}
      </dl>
      <p className="mt-2 text-base text-muted">
        동의하지 않아도 되지만, 그러면 오퍼를 수락할 수 없어요. 수락한 답은 바꿀
        수 없어요.
      </p>
      {preference && (
        <label className="mt-4 flex cursor-pointer gap-3 rounded-2xl bg-white p-4">
          <input
            type="checkbox"
            checked={openPreference}
            onChange={(event) => onOpenPreference(event.target.checked)}
            className="mt-1 size-5 shrink-0 accent-brand"
          />
          <span className="min-w-0">
            <span className="font-semibold">희망 조건도 보여주기 (선택)</span>
            <span className="mt-0.5 block text-base break-words text-muted">
              {preferenceList(preference)
                .map(({ text }) => text)
                .join(" · ")}
            </span>
            <span className="mt-0.5 block text-base text-muted">
              근무 조건을 이야기할 때만 쓰고, 언제든 다시 닫을 수 있어요.
            </span>
          </span>
        </label>
      )}
    </>
  );
}

/** 수락한 기업에 희망 조건을 열고 닫는다. */
function PreferenceAccess({
  offer,
  hasPreference,
  onChanged,
}: {
  offer: ReceivedOffer;
  hasPreference: boolean;
  onChanged: (offer: ReceivedOffer) => void;
}) {
  const { busy, error, run } = useAction();
  const isOpen = offer.isPreferenceOpen;
  if (!hasPreference) {
    return (
      <p className="mt-3 text-base text-muted">
        <Link
          href="/me/card#preference-title"
          className="underline underline-offset-4 hover:text-ink"
        >
          희망 조건을 적으면
        </Link>{" "}
        이 기업에 보여줄 수 있어요.
      </p>
    );
  }
  if (!isOpen && !offer.company.isVerified) return null;
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p role="status">
          {isOpen
            ? "이 기업에 내 희망 조건을 보여주고 있어요."
            : "이 기업에는 내 희망 조건이 안 보여요."}
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () =>
              onChanged(
                await api<ReceivedOffer>(`/offers/${offer.id}/preference`, {
                  method: "PUT",
                  body: { isOpen: !isOpen },
                }),
              ),
            )
          }
          className={secondary}
        >
          {busy
            ? "바꾸는 중…"
            : isOpen
              ? "그만 보여주기"
              : "희망 조건 보여주기"}
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

/** 이 오퍼의 대화로 간다. 대화할 수 없고 지난 대화도 없으면 나오지 않는다. */
function ChatLink({
  offer,
  canStart,
  className = "",
}: {
  offer: Pick<Offer, "id" | "status" | "messageCount">;
  /** 내가 먼저 말을 걸 수 있는지 */
  canStart: boolean;
  className?: string;
}) {
  if (offer.messageCount === 0 && !canStart) return null;
  return (
    <Link href={`/chats/${offer.id}`} className={`${secondary} ${className}`}>
      {offer.messageCount > 0
        ? "대화 보기"
        : offer.status === "PENDING"
          ? "수락 전에 물어보기"
          : "대화하기"}
    </Link>
  );
}

const panel = "rounded-[28px] p-5 sm:p-7";

export function ReceivedOfferItem({
  offer,
  preference,
  now,
  confirming,
  onConfirm,
  onChanged,
  onConflict,
}: {
  offer: ReceivedOffer;
  preference: JobPreference | null;
  now: number;
  /** 확인 중인 답(true는 수락). 이 오퍼를 확인 중이 아니면 undefined */
  confirming: boolean | undefined;
  onConfirm: (accept: boolean | undefined) => void;
  onChanged: (offer: ReceivedOffer) => void;
  onConflict: (message: string) => void;
}) {
  const [sending, setSending] = useState(false);
  const [openPreference, setOpenPreference] = useState(false);
  const [error, setError] = useState("");
  const acceptRef = useRef<HTMLButtonElement>(null);
  const declineRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);

  async function respond(accept: boolean) {
    setSending(true);
    setError("");
    try {
      const next = await api<ReceivedOffer>(`/offers/${offer.id}/response`, {
        method: "PUT",
        body: { accept, openPreference: accept && openPreference },
      });
      // 누른 버튼이 사라지므로 결과 문장으로 초점을 옮긴다.
      flushSync(() => onChanged(next));
      statusRef.current?.focus();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        onConfirm(undefined);
        onConflict(cause.message);
      } else {
        setError((cause as Error).message);
      }
    } finally {
      setSending(false);
    }
  }

  if (offer.status === "REMOVED") {
    return (
      <article className={`${panel} bg-face`}>
        <div className="flex items-start justify-between gap-4">
          <p className="min-w-0 font-semibold break-words">
            {offer.company.name}
          </p>
          <Badge offer={offer} now={now} />
        </div>
        <p className="mt-2">운영자가 확인하고 내린 오퍼예요.</p>
        <p className="mt-3 text-base text-muted">
          {formatDay(offer.createdAt)}에 받음
        </p>
      </article>
    );
  }

  return (
    <article
      className={`${panel} ${offer.status === "PENDING" ? "bg-white shadow-lift" : "bg-face"}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 font-semibold">
            {offer.company.name}
            {offer.company.isVerified && (
              <span className="text-base text-brand">확인된 기업</span>
            )}
          </p>
          <h2 className="mt-0.5 text-2xl leading-snug font-bold tracking-[-0.035em]">
            {offer.position}
          </h2>
        </div>
        <Badge offer={offer} now={now} />
      </div>
      <Terms offer={offer} preference={preference} />
      <p className="mt-4 whitespace-pre-line">{offer.message}</p>
      <OfferDetailList offer={offer} />
      {offer.company.intro && (
        <section className="mt-5 border-t border-line pt-4">
          <h3 className="mb-1 font-bold">{offer.company.name} 소개</h3>
          <CompanyAbout company={offer.company} />
        </section>
      )}
      <p className="mt-3 text-base text-muted">
        {formatDay(offer.createdAt)}에 받음
      </p>
      <p
        ref={statusRef}
        tabIndex={-1}
        className={
          offer.status === "ACCEPTED"
            ? "mt-5 flex items-center gap-2.5 rounded-2xl bg-peach px-4 py-3.5 font-semibold"
            : "mt-5 font-semibold"
        }
      >
        {offer.status === "PENDING" &&
          (offer.company.isVerified
            ? `${formatDay(offer.expiresAt)}까지 답할 수 있어요.`
            : "확인된 기업이 아니라서 지금은 수락할 수 없어요.")}
        {offer.status === "ACCEPTED" && (
          <>
            <Tick />
            수락했어요. 이 기업에 내 연락처가 열렸어요.
          </>
        )}
        {offer.status === "DECLINED" && "거절했어요."}
        {offer.status === "EXPIRED" && "답할 기한이 지났어요."}
      </p>
      {offer.status === "ACCEPTED" && (
        <PreferenceAccess
          offer={offer}
          hasPreference={preference !== null}
          onChanged={onChanged}
        />
      )}
      {offer.status === "PENDING" && <DaysLeft offer={offer} now={now} />}
      {offer.status === "PENDING" &&
        (confirming !== undefined ? (
          <div className="mt-5 rounded-2xl bg-face p-4 sm:p-5">
            {confirming ? (
              <ContactConsent
                companyName={offer.company.name}
                preference={preference}
                openPreference={openPreference}
                onOpenPreference={setOpenPreference}
              />
            ) : (
              <p>
                거절하면 되돌릴 수 없고, {offer.company.name}에서 다시 제안할 수
                없어요.
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={sending}
                onClick={() => respond(confirming)}
                className={confirming ? primary : danger}
              >
                {sending
                  ? "저장하는 중…"
                  : confirming
                    ? "동의하고 수락"
                    : "거절하기"}
              </button>
              <button
                type="button"
                autoFocus
                disabled={sending}
                onClick={() => {
                  setOpenPreference(false);
                  flushSync(() => onConfirm(undefined));
                  (confirming ? acceptRef : declineRef).current?.focus();
                }}
                className={secondary}
              >
                취소
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-2 sm:flex">
            {offer.company.isVerified && (
              <button
                ref={acceptRef}
                type="button"
                disabled={sending}
                onClick={() => onConfirm(true)}
                className={primary}
              >
                수락
              </button>
            )}
            <button
              ref={declineRef}
              type="button"
              disabled={sending}
              onClick={() => onConfirm(false)}
              className={secondary}
            >
              거절
            </button>
          </div>
        ))}
      <ChatLink
        offer={offer}
        canStart={
          offer.company.isVerified &&
          (offer.status === "PENDING" || offer.status === "ACCEPTED")
        }
        className="mt-2"
      />
      {error && (
        <p role="alert" className="mt-3 text-base font-medium text-danger">
          {error}
        </p>
      )}
      <div className="mt-5 border-t border-line pt-3">
        <Report
          path={`/offers/${offer.id}/report`}
          reasons={OFFER_REPORT_REASONS}
          label="이 오퍼 신고"
          hint={`누가 신고했는지 ${offer.company.name}에 알리지 않아요.${offer.messageCount > 0 ? " 운영자가 주고받은 대화도 확인해요." : ""}`}
          report={offer.report}
          onReported={(report) => onChanged({ ...offer, report })}
        />
      </div>
    </article>
  );
}

export function SentOfferItem({
  offer,
  now,
}: {
  offer: SentOffer;
  now: number;
}) {
  const { candidate, contactEmail } = offer;
  return (
    <article className={`${panel} bg-face`}>
      <div className="flex items-start justify-between gap-4">
        <p className="flex min-w-0 flex-wrap items-center gap-x-3">
          <Byline name={candidate.displayName} className="font-semibold" />
          <span className="text-base text-muted">
            {jobLabel(candidate.jobRole, candidate.jobDetail)}
          </span>
        </p>
        <Badge offer={offer} now={now} />
      </div>
      <h2 className="mt-1 text-2xl leading-snug font-bold tracking-[-0.035em]">
        {candidate.isPublished ? (
          <Link
            href={`/candidates/${candidate.id}`}
            className="inline-block min-h-11 rounded-lg py-1.5 hover:text-brand hover:underline"
          >
            {candidate.headline}
          </Link>
        ) : (
          <span className="inline-block py-1.5">{candidate.headline}</span>
        )}
      </h2>
      {!candidate.isPublished && (
        <p className="text-base text-muted">지금은 비공개인 카드예요.</p>
      )}
      {contactEmail && (
        <div className="mt-3 rounded-2xl bg-peach px-4 py-3">
          <p className="text-base">
            {offer.respondedAt
              ? `${formatDay(offer.respondedAt)}에 연락처를 열어 줬어요`
              : "연락처를 열어 줬어요"}
          </p>
          <ContactLink email={contactEmail} />
          {offer.preference && (
            <div className="mt-2 border-t border-ink/10 pt-3">
              <h3 className="font-bold">지원자의 희망 조건</h3>
              <PreferenceList preference={offer.preference} className="mt-2" />
            </div>
          )}
        </div>
      )}
      {offer.status !== "REMOVED" && (
        <ChatLink
          offer={offer}
          canStart={offer.status === "ACCEPTED"}
          className="mt-3"
        />
      )}
      <p className="mt-3 font-semibold">{offer.position}</p>
      <p className="text-base text-muted">
        {termList(offer)
          .map(({ text }) => text)
          .join(" · ")}
      </p>
      <p className="mt-2 whitespace-pre-line">{offer.message}</p>
      {offer.firstTasks && (
        <details className="mt-2">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand-deep underline underline-offset-4">
            보낸 설명 보기
          </summary>
          <OfferDetailList offer={offer} />
        </details>
      )}
      <p className="mt-3 text-base text-muted">
        {formatDay(offer.createdAt)}에 보냄
      </p>
      {offer.status !== "ACCEPTED" && (
        <p className="mt-5 font-semibold">
          {offer.status === "PENDING" &&
            `답을 기다리는 중이에요. 기한은 ${formatDay(offer.expiresAt)}까지예요.`}
          {offer.status === "DECLINED" && "지원자가 거절했어요."}
          {offer.status === "EXPIRED" && "답 없이 기한이 지났어요."}
          {offer.status === "REMOVED" && "운영자가 내린 오퍼예요."}
        </p>
      )}
      {offer.removedReason && (
        <p className="mt-1 break-words whitespace-pre-line">
          이유: {offer.removedReason}
        </p>
      )}
    </article>
  );
}
