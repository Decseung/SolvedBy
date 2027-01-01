"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import type { MyReport } from "@/components/report";
import { api } from "@/lib/client-api";
import { useSession } from "@/lib/session";

/** 우리 회사가 이 카드에 보낸 오퍼 */
export interface CardOffer {
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "EXPIRED" | "REMOVED";
  /** 수락했을 때만 있다. */
  contactEmail: string | null;
}

interface CardState {
  candidateId: string;
  isSaved: boolean;
  offer: CardOffer | null;
  /** 우리 회사가 신고했으면 처리 상태 */
  report: MyReport | null;
}

interface CardStates {
  /** 아직 모르면 undefined */
  find: (id: string) => Omit<CardState, "candidateId"> | undefined;
  isLoading: boolean;
  toggle: (id: string) => Promise<void>;
  setReport: (id: string, report: MyReport) => void;
}

const UNTOUCHED = { isSaved: false, offer: null, report: null };

const CardStatesContext = createContext<CardStates | null>(null);

/**
 * 안에 있는 카드들의 저장과 오퍼 상태를 한 번에 불러온다.
 * 카드 목록은 누구에게나 같은 내용으로 서버에서 그리고, 기업마다 다른 표시만 나중에 얹는다.
 */
export function CardStatesProvider({
  ids,
  children,
}: {
  ids: string[];
  children: ReactNode;
}) {
  const { status, user } = useSession();
  const company = user?.role === "COMPANY" ? user.id : null;
  const key = ids.join(",");
  const source = `${company}:${key}`;
  const [loaded, setLoaded] = useState<{
    source: string;
    /** 불러오지 못했으면 null */
    states: Map<string, CardState> | null;
  }>();
  const [error, setError] = useState("");

  useEffect(() => {
    if (!company || !key) return;
    const controller = new AbortController();
    api<CardState[]>(`/me/company/card-states?ids=${key}`, {
      signal: controller.signal,
    })
      .then(
        (found) => new Map(found.map((state) => [state.candidateId, state])),
      )
      // 못 불러와도 카드는 읽을 수 있어야 하므로 표시만 빼고 그대로 둔다.
      .catch(() => null)
      .then((states) => {
        if (!controller.signal.aborted) setLoaded({ source, states });
      });
    return () => controller.abort();
  }, [company, key, source]);

  const current = company && loaded?.source === source ? loaded : undefined;
  const find = (id: string) =>
    current?.states ? (current.states.get(id) ?? UNTOUCHED) : undefined;

  const change = (id: string, next: Partial<CardState>) =>
    setLoaded((prev) => {
      if (prev?.source !== source || !prev.states) return prev;
      const states = new Map(prev.states);
      const before = states.get(id) ?? { ...UNTOUCHED, candidateId: id };
      return { source, states: states.set(id, { ...before, ...next }) };
    });

  async function toggle(id: string) {
    const isSaved = !find(id)?.isSaved;
    setError("");
    // 누르자마자 바꾸고, 저장하지 못했으면 되돌린다.
    change(id, { isSaved });
    try {
      await api(`/me/company/saved-cards/${id}`, {
        method: isSaved ? "PUT" : "DELETE",
      });
    } catch (cause) {
      change(id, { isSaved: !isSaved });
      setError((cause as Error).message);
    }
  }

  return (
    <CardStatesContext
      value={{
        find,
        isLoading: status === "loading" || Boolean(company && !current),
        toggle,
        setReport: (id, report) => change(id, { report }),
      }}
    >
      {children}
      {error && (
        <p
          role="alert"
          className="fixed inset-x-4 bottom-6 z-20 mx-auto w-fit max-w-[440px] rounded-2xl bg-ink px-5 py-3.5 text-base text-white shadow-lift"
        >
          {error}
        </p>
      )}
    </CardStatesContext>
  );
}

export function useCardStates() {
  const states = useContext(CardStatesContext);
  if (!states) throw new Error("CardStatesProvider 안에서만 쓸 수 있어요.");
  return states;
}
