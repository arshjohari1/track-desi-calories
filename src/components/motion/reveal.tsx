"use client";

import { type ElementType, type ReactNode, useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "./gsap";

/**
 * Scroll-triggered entrance. Children marked `data-reveal` rise, sharpen and
 * fade in as the group scrolls into view, staggered in document order; with no
 * marked children, the wrapper itself animates.
 *
 * Content is fully visible in the server HTML. GSAP only applies the hidden
 * start state once it is running, so a slow or failed script never leaves a
 * blank section behind.
 */
export function Reveal({
  children,
  as: Tag = "div",
  className,
  stagger = 0.09,
  y = 36,
  delay = 0,
  start = "top 85%",
  ...rest
}: {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  stagger?: number;
  y?: number;
  delay?: number;
  start?: string;
  id?: string;
}) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el || prefersReducedMotion()) return;
      const marked = el.querySelectorAll<HTMLElement>("[data-reveal]");
      const targets = marked.length ? Array.from(marked) : [el];
      gsap.from(targets, {
        y,
        opacity: 0,
        filter: "blur(8px)",
        duration: 1.1,
        delay,
        stagger,
        ease: "expo.out",
        clearProps: "filter,transform",
        scrollTrigger: { trigger: el, start, once: true },
      });
    },
    { scope: ref },
  );

  return (
    <Tag ref={ref} className={className} {...rest}>
      {children}
    </Tag>
  );
}
