"use client";

import { type ReactNode, useRef } from "react";
import { cn } from "~/lib/utils";
import { gsap, prefersReducedMotion, ScrollTrigger, useGSAP } from "./gsap";

/**
 * An endless marquee whose speed — and direction — follows the scroll, after
 * React Bits' ScrollVelocity. It drifts slowly on its own; scrolling throws it
 * forward or back, then it eases back to the drift.
 *
 * The track holds the content twice and wraps at the halfway point, so the
 * loop is seamless at any width.
 */
export function ScrollVelocity({
  children,
  baseVelocity = 40,
  reverse = false,
  className,
}: {
  children: ReactNode;
  /** Idle drift in px/second. */
  baseVelocity?: number;
  reverse?: boolean;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = track.current;
      if (!el || prefersReducedMotion()) return;
      let x = 0;
      let boost = 0;
      let dir = reverse ? 1 : -1;

      const st = ScrollTrigger.create({
        trigger: root.current,
        start: "top bottom",
        end: "bottom top",
        onUpdate(self) {
          const v = self.getVelocity();
          boost = gsap.utils.clamp(-12, 12, v / 220);
          if (v !== 0) dir = (v > 0 ? -1 : 1) * (reverse ? -1 : 1);
        },
      });

      const tick = (_t: number, dt: number) => {
        const half = el.scrollWidth / 2;
        if (!half) return;
        const speed = baseVelocity * (1 + Math.abs(boost));
        x += dir * speed * (dt / 1000);
        boost *= 0.92;
        x = gsap.utils.wrap(-half, 0, x);
        el.style.transform = `translate3d(${x}px,0,0)`;
      };
      gsap.ticker.add(tick);
      return () => {
        gsap.ticker.remove(tick);
        st.kill();
      };
    },
    { scope: root },
  );

  return (
    <div ref={root} className={cn("overflow-hidden", className)}>
      <div ref={track} className="flex w-max will-change-transform">
        <div className="flex shrink-0 items-center">{children}</div>
        <div className="flex shrink-0 items-center" aria-hidden="true">
          {children}
        </div>
      </div>
    </div>
  );
}
