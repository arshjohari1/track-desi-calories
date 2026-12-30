"use client";

import { useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "./gsap";

/**
 * Counts from `from` to `to` the first time it scrolls into view, in the spirit
 * of React Bits' CountUp. The final value is what the server renders, so the
 * number is correct with JS off, for screen readers, and in a frozen tab.
 */
export function CountUp({
  to,
  from = 0,
  duration = 1.6,
  delay = 0,
  className,
  format = (n: number) => Math.round(n).toLocaleString(),
}: {
  to: number;
  from?: number;
  duration?: number;
  delay?: number;
  className?: string;
  format?: (n: number) => string;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el || prefersReducedMotion() || from === to) return;
      const state = { n: from };
      el.textContent = format(from);
      gsap.to(state, {
        n: to,
        duration,
        delay,
        ease: "expo.out",
        onUpdate: () => {
          el.textContent = format(state.n);
        },
        onComplete: () => {
          el.textContent = format(to);
        },
        scrollTrigger: { trigger: el, start: "top 95%", once: true },
      });
    },
    { dependencies: [to], revertOnUpdate: true },
  );

  return (
    <span
      ref={ref}
      className={className}
      style={{ fontVariantNumeric: "tabular-nums" }}
    >
      {format(to)}
    </span>
  );
}
