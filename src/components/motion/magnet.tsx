"use client";

import { type ReactNode, useRef } from "react";
import { cn } from "~/lib/utils";
import { gsap, prefersReducedMotion, useGSAP } from "./gsap";

/**
 * Pulls its child a little toward the pointer while it's nearby, then springs
 * back — React Bits' Magnet, driven by GSAP quickTo so it stays smooth.
 * Mouse only: on touch there's no hover to be attracted by.
 */
export function Magnet({
  children,
  strength = 0.3,
  padding = 60,
  className,
}: {
  children: ReactNode;
  strength?: number;
  padding?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el || prefersReducedMotion()) return;
      if (!window.matchMedia("(pointer: fine)").matches) return;
      const xTo = gsap.quickTo(el, "x", {
        duration: 0.8,
        ease: "elastic.out(1, 0.4)",
      });
      const yTo = gsap.quickTo(el, "y", {
        duration: 0.8,
        ease: "elastic.out(1, 0.4)",
      });

      const onMove = (e: MouseEvent) => {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const near =
          Math.abs(e.clientX - cx) < r.width / 2 + padding &&
          Math.abs(e.clientY - cy) < r.height / 2 + padding;
        xTo(near ? (e.clientX - cx) * strength : 0);
        yTo(near ? (e.clientY - cy) * strength : 0);
      };
      window.addEventListener("mousemove", onMove, { passive: true });
      return () => window.removeEventListener("mousemove", onMove);
    },
    { scope: ref },
  );

  return (
    <span
      ref={ref}
      className={cn("inline-block will-change-transform", className)}
    >
      {children}
    </span>
  );
}
