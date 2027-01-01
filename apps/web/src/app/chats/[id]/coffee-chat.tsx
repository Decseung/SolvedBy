"use client";

import { useId, useState } from "react";
import {
  ErrorText,
  inputClass,
  plainButton,
  primaryButton,
  secondaryButton,
  TextField,
  useAction,
} from "@/app/me/card/form";
import {
  type ChatDetail,
  type CoffeeChat,
  formatSlot,
  fromSeoulInput,
  toSeoulInput,
} from "@/lib/chat";
import { api } from "@/lib/client-api";

const MAX_SLOTS = 5;
const MINUTE_MS = 60_000;

const where = ({ mode, place }: CoffeeChat) =>
  mode === "ONLINE" ? "온라인" : `만나서 · ${place}`;

/** 진행 중인 커피챗. 대화가 길어져도 찾을 수 있게 대화창 위에 둔다. */
export function CoffeeChatPanel({
  chatId,
  coffeeChat,
  onDone,
}: {
  chatId: string;
  coffeeChat: CoffeeChat;
  onDone: (chat: ChatDetail) => void;
}) {
  const { id, status, isMine, slots, pickedAt } = coffeeChat;
  const [isOpen, setIsOpen] = useState(false);
  const [picked, setPicked] = useState(slots.length === 1 ? slots[0] : "");
  const { busy, error, run } = useAction();
  const name = useId();

  const answer = (action: "ACCEPT" | "DECLINE" | "CANCEL") =>
    run(async () => {
      onDone(
        await api<ChatDetail>(`/chats/${chatId}/coffee-chats/${id}`, {
          method: "PUT",
          body: { action, ...(action === "ACCEPT" && { slot: picked }) },
        }),
      );
    });

  const isSet = status === "ACCEPTED" && pickedAt !== null;
  const canAnswer = !isSet && !isMine;
  return (
    <section
      aria-label="커피챗"
      className="max-h-[50dvh] shrink-0 overflow-y-auto bg-brand-soft px-4 py-2.5 sm:px-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0" role="status">
          <p className="font-bold">
            {isSet
              ? `커피챗 ${formatSlot(pickedAt)}`
              : isMine
                ? "커피챗 답을 기다리고 있어요"
                : "커피챗 요청이 왔어요"}
          </p>
          <p className="text-base break-words text-muted">
            {where(coffeeChat)}
          </p>
        </div>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className={`${canAnswer && !isOpen ? primaryButton : plainButton} shrink-0 px-4`}
        >
          {isOpen ? "접기" : canAnswer ? "답하기" : isSet ? "취소" : "보기"}
        </button>
      </div>
      {isOpen && (
        <div className="pt-2 pb-1.5">
          {canAnswer ? (
            <fieldset>
              <legend className="font-semibold">언제가 좋으세요?</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {slots.map((slot) => (
                  <label
                    key={slot}
                    className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 has-checked:font-semibold"
                  >
                    <input
                      type="radio"
                      name={name}
                      checked={picked === slot}
                      onChange={() => setPicked(slot)}
                      className="size-5 shrink-0 accent-brand"
                    />
                    {formatSlot(slot)}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : isSet ? (
            <p>커피챗을 취소할까요? 상대에게 메시지로 알려요.</p>
          ) : (
            <ul className="grid gap-1">
              {slots.map((slot) => (
                <li key={slot}>{formatSlot(slot)}</li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {canAnswer ? (
              <>
                <button
                  type="button"
                  disabled={busy || !slots.includes(picked)}
                  onClick={() => answer("ACCEPT")}
                  className={primaryButton}
                >
                  이 시간으로 정하기
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => answer("DECLINE")}
                  className={plainButton}
                >
                  거절
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => answer("CANCEL")}
                className={secondaryButton}
              >
                {isSet ? "커피챗 취소" : "요청 취소"}
              </button>
            )}
          </div>
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </section>
  );
}

const MODES = [
  ["ONLINE", "온라인"],
  ["IN_PERSON", "만나서"],
] as const;

/** 방식과 가능한 시간을 골라 커피챗을 요청한다. */
export function CoffeeChatForm({
  chatId,
  until,
  onDone,
  onCancel,
}: {
  chatId: string;
  /** 시간은 이때보다 앞이어야 한다 */
  until: string;
  onDone: (chat: ChatDetail) => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<CoffeeChat["mode"]>("ONLINE");
  const [place, setPlace] = useState("");
  const [slots, setSlots] = useState([""]);
  // 응답을 못 받아 다시 눌러도 같은 요청으로 보낸다.
  const [clientId] = useState(() => crypto.randomUUID());
  const [range] = useState(() => ({
    min: toSeoulInput(Date.now() + 10 * MINUTE_MS),
    max: toSeoulInput(new Date(until).getTime() - MINUTE_MS),
  }));
  const { busy, error, setError, run } = useAction();
  const name = useId();

  return (
    <form
      aria-label="커피챗 요청"
      onSubmit={(event) => {
        event.preventDefault();
        if (new Set(slots).size < slots.length) {
          setError("같은 시간이 두 번 있어요.");
          return;
        }
        void run(async () => {
          onDone(
            await api<ChatDetail>(`/chats/${chatId}/coffee-chats`, {
              method: "POST",
              body: {
                clientId,
                mode,
                ...(mode === "IN_PERSON" && { place }),
                slots: slots.map(fromSeoulInput),
              },
            }),
          );
        });
      }}
      className="max-h-[75dvh] shrink-0 overflow-y-auto border-t border-line px-4 py-4 sm:px-6"
    >
      <h3 className="text-lg font-bold">커피챗 요청</h3>
      <fieldset className="mt-3">
        <legend className="sr-only">방식</legend>
        <div className="flex gap-2">
          {MODES.map(([value, label]) => (
            <label
              key={value}
              className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-2xl bg-face px-4 has-checked:bg-brand-soft has-checked:font-semibold"
            >
              <input
                type="radio"
                name={name}
                checked={mode === value}
                onChange={() => setMode(value)}
                className="size-5 accent-brand"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {mode === "IN_PERSON" && (
        <div className="mt-4">
          <TextField
            label="장소"
            value={place}
            onChange={setPlace}
            max={100}
            placeholder="카페처럼 사람이 많은 곳"
          />
        </div>
      )}
      <fieldset className="mt-4">
        <legend className="font-semibold">가능한 시간</legend>
        {slots.map((slot, index) => (
          <div key={index} className="flex items-center gap-1">
            <input
              type="datetime-local"
              required
              aria-label={`가능한 시간 ${index + 1}`}
              min={range.min}
              max={range.max}
              value={slot}
              onChange={(event) =>
                setSlots(
                  slots.map((one, i) =>
                    i === index ? event.target.value : one,
                  ),
                )
              }
              className={`${inputClass} min-w-0`}
            />
            {slots.length > 1 && (
              <button
                type="button"
                aria-label={`가능한 시간 ${index + 1} 빼기`}
                onClick={() => setSlots(slots.filter((_, i) => i !== index))}
                className={`${plainButton} mt-2 shrink-0 px-3`}
              >
                빼기
              </button>
            )}
          </div>
        ))}
        {slots.length < MAX_SLOTS && (
          <button
            type="button"
            onClick={() => setSlots([...slots, ""])}
            className={`${plainButton} -ml-4`}
          >
            시간 추가
          </button>
        )}
      </fieldset>
      <div className="mt-3 flex gap-2">
        <button disabled={busy} className={primaryButton}>
          {busy ? "보내는 중…" : "요청 보내기"}
        </button>
        <button type="button" onClick={onCancel} className={plainButton}>
          닫기
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
