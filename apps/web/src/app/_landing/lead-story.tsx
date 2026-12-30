"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Byline } from "@/components/byline";

export interface Story {
  id: string;
  headline: string;
  result: string | null;
  displayName: string;
}

/** 첫 화면의 큰 칸. 실제 카드 몇 장이 천천히 바뀐다. */
export function LeadStory({ stories }: { stories: Story[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const moving = stories.length > 1 && !paused && !held;

  useEffect(() => {
    if (!moving) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % stories.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [moving, stories.length]);

  return (
    <div
      className="relative grid h-full bg-white text-ink"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {stories.map((story, i) => (
        <Link
          key={story.id}
          href={`/candidates/${story.id}`}
          inert={i !== index}
          className={`col-start-1 row-start-1 flex flex-col justify-between gap-6 p-5 transition-[opacity,visibility] duration-[1400ms] hover:bg-mist lg:p-8 ${i === index ? "visible opacity-100" : "invisible opacity-0 motion-reduce:hidden"}`}
        >
          <span>
            <span className="block max-w-[13em] font-serif text-[27px] leading-[1.3] font-semibold tracking-[-0.04em] text-balance lg:text-[clamp(44px,4.4vw,68px)] lg:leading-[1.2]">
              {story.headline}
            </span>
            {story.result && (
              <span className="mt-3 block max-w-[34em] text-base text-muted lg:text-[17px]">
                {story.result}
              </span>
            )}
          </span>
          <Byline
            name={story.displayName}
            className="text-base font-medium lg:text-[22px]"
          />
        </Link>
      ))}
      {stories.length > 1 && (
        <button
          type="button"
          onClick={() => setPaused(!paused)}
          className="motion-reduce:hidden absolute right-3 bottom-3 min-h-11 px-3 text-sm text-muted hover:text-ink lg:right-6 lg:bottom-5"
        >
          {paused ? "계속 넘기기" : "그만 넘기기"}
        </button>
      )}
    </div>
  );
}
