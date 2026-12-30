"use client";

import { type ElementType, type ReactNode, useRef } from "react";
import { cn } from "~/lib/utils";
import {
  SplitText as GSAPSplitText,
  gsap,
  prefersReducedMotion,
  ScrollTrigger,
  useGSAP,
} from "./gsap";

/**
 * Masked line/word reveal, adapted from React Bits' SplitText
 * (reactbits.dev/text-animations/split-text) and trimmed to the two effects the
 * site uses.
 *
 * The text is server-rendered as normal markup, so it is readable and indexable
 * before JS runs; GSAP's SplitText only wraps it on the client, then each
 * line or word rises out of its own clipping mask. Screen readers get the
 * original string via `aria-label` on the wrapper, which SplitText sets.
 */
export function SplitText({
  children,
  as: Tag = "div",
  className,
  type = "lines",
  stagger = 0.08,
  delay = 0,
  duration = 1.2,
  trigger = "view",
  start = "top 88%",
}: {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  type?: "lines" | "words" | "chars";
  stagger?: number;
  delay?: number;
  duration?: number;
  /** "view" plays when scrolled into view; "load" plays on mount. */
  trigger?: "view" | "load";
  start?: string;
}) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el || prefersReducedMotion()) return;

      let split: GSAPSplitText | null = null;
      const run = () => {
        split = GSAPSplitText.create(el, {
          type: type === "chars" ? "words,chars" : type,
          mask: type === "chars" ? "words" : type,
          linesClass: "split-line",
          autoSplit: type === "lines",
          onSplit(self) {
            const targets =
              type === "lines"
                ? self.lines
                : type === "words"
                  ? self.words
                  : self.chars;
            return gsap.from(targets, {
              yPercent: 110,
              rotate: type === "chars" ? 6 : 2,
              opacity: 0,
              duration,
              delay,
              stagger,
              ease: "expo.out",
              scrollTrigger:
                trigger === "view"
                  ? { trigger: el, start, once: true }
                  : undefined,
            });
          },
        });
        gsap.set(el, { visibility: "visible" });
      };

      // Split on the final font metrics, or line breaks are measured against
      // the fallback face and land in the wrong place.
      if (document.fonts?.status === "loaded") run();
      else document.fonts.ready.then(run);

      return () => {
        split?.revert();
        ScrollTrigger.refresh();
      };
    },
    { scope: ref },
  );

  return (
    <Tag ref={ref} className={cn("split-text", className)}>
      {children}
    </Tag>
  );
}
