"use client";

import Link from "next/link";
import { useState } from "react";
import { ReasonForm } from "@/app/admin/review";
import {
  ErrorText,
  plainButton,
  secondaryButton,
  useAction,
} from "@/app/me/card/form";
import { api } from "@/lib/client-api";
import { useSession } from "@/lib/session";

const ACTIONS = {
  removal: {
    label: "카드 내리기",
    reason: "카드를 내리는 이유",
    hint: "카드 주인에게 그대로 보여요.",
  },
  suspension: {
    label: "계정 정지",
    reason: "계정을 정지하는 이유",
    hint: "카드도 함께 내려요. 카드 주인에게 그대로 보여요.",
  },
};
type Action = keyof typeof ACTIONS;

/** 운영자에게만 보인다. 문제가 있는 카드를 읽던 자리에서 바로 내린다. */
export function ModerateCard({ id }: { id: string }) {
  const { user } = useSession();
  const { busy, error, setError, run } = useAction();
  const [action, setAction] = useState<Action>();
  const [done, setDone] = useState(false);
  if (!user?.isAdmin) return null;

  return (
    <section
      aria-labelledby="moderate-title"
      className="mt-5 rounded-[28px] bg-face p-6"
    >
      <h2 id="moderate-title" className="text-xl font-bold tracking-[-0.03em]">
        카드 관리
      </h2>
      {done ? (
        <>
          <p role="status" className="mt-2">
            카드를 내렸어요.
          </p>
          <Link href="/admin/moderation" className={`${secondaryButton} mt-4`}>
            조치한 것 보기
          </Link>
        </>
      ) : action ? (
        <ReasonForm
          key={action}
          label={ACTIONS[action].reason}
          hint={ACTIONS[action].hint}
          submit={ACTIONS[action].label}
          busy={busy}
          setError={setError}
          onSubmit={(reason) =>
            void run(async () => {
              await api(`/admin/cards/${id}/${action}`, {
                method: "PUT",
                body: { reason },
              });
              setDone(true);
            })
          }
          onCancel={() => setAction(undefined)}
        />
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAction("removal")}
            className={secondaryButton}
          >
            카드 내리기
          </button>
          <button
            type="button"
            onClick={() => setAction("suspension")}
            className={plainButton}
          >
            계정 정지
          </button>
        </div>
      )}
      <div className="mt-3 empty:hidden">
        <ErrorText>{error}</ErrorText>
      </div>
    </section>
  );
}
