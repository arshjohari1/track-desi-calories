"use client";

import Image from "next/image";
import { useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "~/components/motion/gsap";

/**
 * The hero shot: a real result screen, not a mockup — shown in a browser frame
 * that starts tipped back in 3D and settles flat as it scrolls up the page.
 *
 * A genuine screenshot is a stronger claim than a hand-built card and can't
 * drift away from what the product actually renders.
 */
export function ProductReveal() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.fromTo(
        "[data-frame]",
        { rotateX: 28, scale: 0.88, y: 40 },
        {
          rotateX: 0,
          scale: 1,
          y: 0,
          ease: "none",
          scrollTrigger: {
            trigger: root.current,
            start: "top 95%",
            end: "top 25%",
            scrub: 0.6,
          },
        },
      );
      gsap.fromTo(
        "[data-frame-glow]",
        { opacity: 0 },
        {
          opacity: 1,
          ease: "none",
          scrollTrigger: {
            trigger: root.current,
            start: "top 80%",
            end: "top 30%",
            scrub: true,
          },
        },
      );
    },
    { scope: root },
  );

  return (
    <div ref={root} className="relative px-4 pb-8 sm:px-6 lg:px-12">
      <div className="mx-auto max-w-6xl [perspective:1600px]">
        <div
          data-frame
          className="relative origin-bottom [transform-style:preserve-3d] will-change-transform"
        >
          <div
            data-frame-glow
            aria-hidden="true"
            className="absolute -inset-x-10 -top-10 -bottom-20 -z-10 rounded-[3rem] bg-[radial-gradient(ellipse_at_center,var(--glow),transparent_70%)] blur-3xl"
          />
          <div className="surface overflow-hidden rounded-[1.6rem] p-1.5 sm:p-2">
            {/* Browser chrome */}
            <div className="flex items-center gap-2 px-3 py-2.5">
              <span className="size-2.5 rounded-full bg-[oklch(0.7_0.17_25)]" />
              <span className="size-2.5 rounded-full bg-[oklch(0.82_0.15_85)]" />
              <span className="size-2.5 rounded-full bg-[oklch(0.75_0.14_150)]" />
              <span className="mx-auto hidden rounded-full bg-muted px-16 py-1 font-mono text-[0.68rem] text-muted-foreground sm:block">
                trackdesicalories.com/scan
              </span>
              <span className="w-12" />
            </div>
            <div className="overflow-hidden rounded-[1.1rem] border border-border bg-background">
              <Image
                src="/screens/v2/macros.png"
                alt="A finished scan in TrackDesiCalories: rajma chawal at 550 kcal with protein, carbs, fat, fiber and sugar, a high-confidence badge, and the assumptions behind the estimate"
                width={1888}
                height={1372}
                priority
                className="h-auto w-full"
              />
            </div>
          </div>
        </div>
        <p className="eyebrow mt-6 text-center">
          A real result screen — not a mockup
        </p>
      </div>
    </div>
  );
}
