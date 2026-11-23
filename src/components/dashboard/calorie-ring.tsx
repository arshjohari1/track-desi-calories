"use client";

import { useEffect, useState } from "react";
import { CountUp } from "~/components/motion/count-up";

/**
 * Today's calories as a ring that sweeps round to the share of the target
 * eaten so far. Over target, the ring completes and a second chili-red lap
 * shows the overshoot. With no target there's nothing to measure against, so
 * the ring stays a quiet track around the number.
 *
 * The centre shows the share of the goal (the calorie figure itself sits next
 * to the ring). Starts empty and animates in after mount; the numbers are
 * server-rendered, so they're right even before it moves.
 */
export function CalorieRing({
  consumed,
  target,
}: {
  consumed: number;
  target: number | null;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 60);
    return () => window.clearTimeout(t);
  }, []);

  const R = 52;
  const C = 2 * Math.PI * R;
  const ratio = target ? consumed / target : 0;
  const main = Math.min(1, ratio);
  const over = Math.min(1, Math.max(0, ratio - 1));
  const pct = target ? Math.round(ratio * 100) : null;

  return (
    <div className="relative size-40 shrink-0 sm:size-44">
      <svg
        viewBox="0 0 120 120"
        className="size-full -rotate-90"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ring-saffron" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--turmeric)" />
            <stop offset="0.6" stopColor="var(--brand)" />
            <stop offset="1" stopColor="var(--color-orange-700)" />
          </linearGradient>
        </defs>
        <circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          stroke="currentColor"
          strokeWidth="9"
          className="text-foreground/[0.07]"
        />
        <circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          stroke="url(#ring-saffron)"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={ready ? C * (1 - main) : C}
          style={{
            transition: "stroke-dashoffset 1.6s cubic-bezier(0.16, 1, 0.3, 1)",
            filter:
              "drop-shadow(0 0 6px color-mix(in oklch, var(--brand) 45%, transparent))",
          }}
        />
        {over > 0 && (
          <circle
            cx="60"
            cy="60"
            r={R}
            fill="none"
            stroke="var(--chili)"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={ready ? C * (1 - over) : C}
            style={{
              transition:
                "stroke-dashoffset 1.2s cubic-bezier(0.16, 1, 0.3, 1) 1.2s",
            }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {pct !== null ? (
          <>
            <span className="text-[2.1rem] leading-none font-semibold tracking-[-0.04em] sm:text-[2.4rem]">
              <CountUp to={pct} duration={1.6} />
              <span className="text-lg text-muted-foreground">%</span>
            </span>
            <span className="eyebrow mt-1.5 !text-[0.6rem]">of daily goal</span>
          </>
        ) : (
          <>
            <span className="text-[2.1rem] leading-none font-semibold tracking-[-0.04em] sm:text-[2.4rem]">
              <CountUp to={consumed} duration={1.6} />
            </span>
            <span className="eyebrow mt-1.5 !text-[0.6rem]">kcal today</span>
          </>
        )}
      </div>
    </div>
  );
}
