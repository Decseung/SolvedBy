"use client";

import { useSearchParams } from "next/navigation";
import { type ReactNode, useState } from "react";
import {
  ErrorText,
  plainButton,
  primaryButton,
  secondaryButton,
  useAction,
} from "@/app/me/card/form";
import { CompanyAbout } from "@/components/company-about";
import type { ProblemCase } from "@/lib/api";
import { api } from "@/lib/client-api";
import { OfferDetailList } from "@/components/offer-details";
import type { OfferDetails } from "@/lib/offer-details";
import { type OfferTerms, termList } from "@/lib/offer-terms";
import {
  CARD_REPORT_REASONS,
  OFFER_REPORT_REASONS,
  type ReportStatus,
} from "@/lib/report-reason";
import type { ChatMessage } from "@/lib/realtime";
import type { CompanyInfo, Verification } from "@/lib/session";
import {
  CardCases,
  formatDateTime,
  ReasonForm,
  ReviewError,
  ReviewScreen,
} from "../review";

interface Item {
  id: string;
  detail: string | null;
  status: ReportStatus;
  reportedAt: string;
}

interface CardItem extends Item {
  reason: keyof typeof CARD_REPORT_REASONS;
  card: {
    displayName: string;
    headline: string;
    skills: string[];
    cases: ProblemCase[];
    isPublished: boolean;
    isRemoved: boolean;
    isSuspended: boolean;
    /** 문제없다고 본 것을 뺀, 이 카드가 받은 신고 수 */
    reportCount: number;
  };
}

interface OfferItem extends Item {
  reason: keyof typeof OFFER_REPORT_REASONS;
  offer: OfferTerms &
    OfferDetails & {
      messageCount: number;
      position: string;
      message: string;
      createdAt: string;
      isRemoved: boolean;
    };
  company: Pick<CompanyInfo, "name" | "intro" | "location" | "website"> & {
    verificationStatus: Verification["status"] | null;
    /** 문제없다고 본 것을 뺀, 이 회사가 받은 신고 수 */
    reportCount: number;
    isSuspended: boolean;
  };
}

const TABS = {
  OPEN: "기다리는 중",
  RESOLVED: "조치함",
  DISMISSED: "문제없음",
};

const VERIFICATION = {
  APPROVED: "확인된 기업",
  PENDING: "기업 확인 기다리는 중",
  REJECTED: "기업 확인 취소됨",
};

interface Action {
  label: string;
  /** 이유를 적는 칸의 이름 */
  reason: string;
  hint: string;
}

const CARD_ACTIONS = {
  REMOVE_CARD: {
    label: "카드 내리기",
    reason: "카드를 내리는 이유",
    hint: "풀어 줄 때까지 다시 공개할 수 없어요.",
  },
  SUSPEND: {
    label: "계정 정지",
    reason: "계정을 정지하는 이유",
    hint: "이 카드를 내리고, 주인이 로그인할 수 없게 돼요.",
  },
};

const OFFER_ACTIONS = {
  REMOVE_OFFER: {
    label: "오퍼 내리기",
    reason: "오퍼를 내리는 이유",
    hint: "이 오퍼만 지원자에게 보이지 않게 돼요.",
  },
  REVOKE: {
    label: "기업 확인 취소",
    reason: "기업 확인을 취소하는 이유",
    hint: "다시 확인받을 때까지 오퍼를 보낼 수 없고, 보낸 오퍼도 수락할 수 없어요.",
  },
  SUSPEND: {
    label: "계정 정지",
    reason: "계정을 정지하는 이유",
    hint: "이 오퍼를 내리고, 기업이 로그인할 수 없게 돼요.",
  },
};

const KINDS = { offer: "받은 오퍼", card: "공개 카드" };

export function ReportsScreen() {
  // 카드 신고만 있을 때 온 알림 메일은 ?kind=card로 연다.
  const params = useSearchParams();
  const [kind, setKind] = useState<keyof typeof KINDS>(
    params.get("kind") === "card" ? "card" : "offer",
  );
  const list = {
    tabs: TABS,
    empty: "신고가 없어요.",
    unit: "건",
    keyOf: (item: Item) => item.id + item.reportedAt,
    top: (
      <div
        role="group"
        aria-label="신고한 것"
        className="mb-4 flex gap-6 border-b border-line"
      >
        {Object.entries(KINDS).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value as keyof typeof KINDS)}
            className="-mb-px min-h-11 border-b-2 border-transparent text-lg font-bold text-muted hover:text-ink aria-pressed:border-ink aria-pressed:text-ink"
          >
            {label}
          </button>
        ))}
      </div>
    ),
  };
  return kind === "offer" ? (
    <ReviewScreen<OfferItem> key={kind} path="/admin/offer-reports" {...list}>
      {(item, reload) => <OfferReport item={item} onReviewed={reload} />}
    </ReviewScreen>
  ) : (
    <ReviewScreen<CardItem> key={kind} path="/admin/card-reports" {...list}>
      {(item, reload) => <CardReport item={item} onReviewed={reload} />}
    </ReviewScreen>
  );
}

function CardReport({
  item,
  onReviewed,
}: {
  item: CardItem;
  onReviewed: () => void;
}) {
  const { card } = item;
  return (
    <ReportItem
      item={item}
      path={`/admin/card-reports/${item.id}/review`}
      title={CARD_REPORT_REASONS[item.reason]}
      actions={{
        ...(!card.isRemoved && { REMOVE_CARD: CARD_ACTIONS.REMOVE_CARD }),
        ...(!card.isSuspended && { SUSPEND: CARD_ACTIONS.SUSPEND }),
      }}
      reader="카드 주인에게"
      canClose={card.isRemoved}
      onReviewed={onReviewed}
    >
      <h3 className="font-semibold">{card.headline}</h3>
      <p className="flex flex-wrap gap-x-3">
        <span>{card.displayName}</span>
        {card.isSuspended && <span className="text-danger">정지한 계정</span>}
        {card.isRemoved ? (
          <span className="text-danger">내린 카드</span>
        ) : (
          !card.isPublished && <span className="text-muted">비공개 카드</span>
        )}
        {card.reportCount > 1 && (
          <span className="text-danger">신고 {card.reportCount}건</span>
        )}
      </p>
      {card.skills.length > 0 && (
        <p className="text-base text-muted">{card.skills.join(" · ")}</p>
      )}
      {card.cases.length > 0 && (
        <div className="mt-4 border-t border-line pt-4">
          <CardCases cases={card.cases} />
        </div>
      )}
    </ReportItem>
  );
}

function OfferReport({
  item,
  onReviewed,
}: {
  item: OfferItem;
  onReviewed: () => void;
}) {
  const { offer, company } = item;
  const status = company.verificationStatus;
  const canRevoke = status === "APPROVED" || status === "PENDING";
  return (
    <ReportItem
      item={item}
      path={`/admin/offer-reports/${item.id}/review`}
      title={OFFER_REPORT_REASONS[item.reason]}
      actions={{
        ...(!offer.isRemoved && { REMOVE_OFFER: OFFER_ACTIONS.REMOVE_OFFER }),
        ...(canRevoke && { REVOKE: OFFER_ACTIONS.REVOKE }),
        ...(!company.isSuspended && { SUSPEND: OFFER_ACTIONS.SUSPEND }),
      }}
      reader="기업에"
      canClose={offer.isRemoved || !canRevoke}
      onReviewed={onReviewed}
    >
      <h3 className="flex flex-wrap gap-x-3 font-semibold">
        <span className="break-words">{company.name}</span>
        <span className={status === "APPROVED" ? "text-brand" : "text-muted"}>
          {status ? VERIFICATION[status] : "기업 확인 안 함"}
        </span>
        {company.isSuspended && (
          <span className="text-danger">정지한 계정</span>
        )}
        {company.reportCount > 1 && (
          <span className="text-danger">신고 {company.reportCount}건</span>
        )}
      </h3>
      <CompanyAbout company={company} />
      <div className="mt-4 border-t border-line pt-4">
        <p className="font-semibold break-words">{offer.position}</p>
        {offer.isRemoved && <p className="text-base text-danger">내린 오퍼</p>}
        <p className="text-base text-muted">
          {termList(offer)
            .map(({ text }) => text)
            .join(" · ")}
        </p>
        <p className="mt-2 break-words whitespace-pre-line">{offer.message}</p>
        <OfferDetailList offer={offer} />
        {offer.messageCount > 0 && <ReportedChat reportId={item.id} />}
      </div>
    </ReportItem>
  );
}

/** 신고한 오퍼의 대화. 꼭 필요할 때만 보도록 눌러야 불러온다. */
function ReportedChat({ reportId }: { reportId: string }) {
  const { busy, error, run } = useAction();
  const [messages, setMessages] =
    useState<Pick<ChatMessage, "number" | "sender" | "text" | "createdAt">[]>();
  if (!messages) {
    return (
      <div className="mt-3">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const { items } = await api<{ items: ChatMessage[] }>(
                `/admin/offer-reports/${reportId}/messages`,
              );
              setMessages(items);
            })
          }
          className={secondaryButton}
        >
          {busy ? "불러오는 중…" : "주고받은 대화 보기"}
        </button>
        <ErrorText>{error}</ErrorText>
      </div>
    );
  }
  return (
    <section className="mt-4 border-t border-line pt-4">
      <h4 className="font-semibold">주고받은 대화</h4>
      <ol className="mt-2 grid max-h-96 gap-3 overflow-y-auto">
        {messages.map(({ number, sender, text, createdAt }) => (
          <li key={number}>
            <p className="text-base text-muted">
              {sender === "COMPANY" ? "기업" : "지원자"} ·{" "}
              {formatDateTime(createdAt)}
            </p>
            <p className="break-words whitespace-pre-line">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** 신고한 이유와 대상을 보여주고, 조치하거나 닫는다. */
function ReportItem({
  item,
  path,
  title,
  actions,
  reader,
  canClose,
  onReviewed,
  children,
}: {
  item: Item;
  /** 처리한 결과를 보내는 API의 주소 */
  path: string;
  title: string;
  /** 지금 할 수 있는 조치 */
  actions: Record<string, Action>;
  /** 조치하는 이유를 읽는 사람 */
  reader: string;
  /** 다른 신고를 처리하면서 이미 조치했으면 그대로 닫을 수 있다. */
  canClose: boolean;
  onReviewed: () => void;
  children: ReactNode;
}) {
  const { busy, error, setError, run } = useAction();
  const [action, setAction] = useState<string>();
  const chosen = action ? actions[action] : undefined;

  const review = (body: {
    status: "RESOLVED" | "DISMISSED";
    action?: string;
    reason?: string;
  }) =>
    run(async () => {
      await api(path, {
        method: "PUT",
        body: { ...body, reportedAt: item.reportedAt },
      });
      onReviewed();
    });

  return (
    <article className="rounded-[28px] bg-face p-5 break-words sm:p-7">
      <h2 className="text-2xl leading-snug font-bold tracking-[-0.035em]">
        {title}
      </h2>
      <p className="text-base text-muted">
        {formatDateTime(item.reportedAt)} 신고
      </p>
      {item.detail && <p className="mt-3 whitespace-pre-line">{item.detail}</p>}
      <section className="mt-4 rounded-2xl bg-white p-4 sm:px-5">
        {children}
      </section>
      <ReviewError error={error} onReload={onReviewed} />
      {item.status === "OPEN" &&
        (chosen ? (
          <ReasonForm
            key={action}
            label={chosen.reason}
            hint={`${chosen.hint} 이유는 ${reader} 그대로 보여요. 누가 신고했는지 짐작할 수 있는 내용은 빼 주세요.`}
            submit={chosen.label}
            busy={busy}
            setError={setError}
            onSubmit={(reason) =>
              void review({ status: "RESOLVED", action, reason })
            }
            onCancel={() => setAction(undefined)}
          />
        ) : (
          <div className="mt-5 flex flex-wrap gap-2">
            {Object.entries(actions).map(([value, { label }], index) => (
              <button
                key={value}
                type="button"
                disabled={busy}
                onClick={() => setAction(value)}
                className={index === 0 ? primaryButton : secondaryButton}
              >
                {label}
              </button>
            ))}
            {canClose && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void review({ status: "RESOLVED" })}
                className={secondaryButton}
              >
                조치함으로 닫기
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void review({ status: "DISMISSED" })}
              className={plainButton}
            >
              문제없음
            </button>
          </div>
        ))}
    </article>
  );
}
