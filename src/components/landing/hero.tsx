"use client";

import dynamic from "next/dynamic";
import { useRef } from "react";
import {
  gsap,
  prefersReducedMotion,
  SplitText,
  useGSAP,
} from "~/components/motion/gsap";
import { Magnet } from "~/components/motion/magnet";
import { PillLink } from "~/components/ui/pill-link";

/* three.js is ~600 KB, so the scene loads after the page is interactive and
   never runs on the server. The placeholder is a soft glow the same size, so
   nothing shifts when the canvas arrives. */
const ThaliScene = dynamic(() => import("~/components/three/thali-scene"), {
  ssr: false,
  loading: () => (
    <div className="flex size-full items-center justify-center">
      <div className="aspect-square w-3/5 rounded-full border border-foreground/10 bg-[radial-gradient(circle,var(--glow),transparent_70%)]" />
    </div>
  ),
});

const DISHES = [
  "your mum's dal,",
  "Sunday biryani,",
  "tiffin parathas,",
  "every roti,",
  "late-night Maggi,",
];

/** Glass readouts that orbit the plate, like an instrument's callouts. The
 *  figures are copied from the real rajma chawal scan in /screens/v2/macros.png —
 *  keep them in step with that screenshot rather than inventing numbers. */
function Chip({
  className,
  label,
  value,
  unit,
  dot,
}: {
  className: string;
  label: string;
  value: string;
  unit?: string;
  dot: string;
}) {
  return (
    <div
      data-chip
      className={`glass pointer-events-none absolute z-10 hidden rounded-2xl px-3.5 py-2.5 shadow-lg sm:block ${className}`}
    >
      <p className="eyebrow flex items-center gap-1.5 !text-[0.62rem]">
        <span className="size-1.5 rounded-full" style={{ background: dot }} />
        {label}
      </p>
      <p className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums">
        {value}
        {unit && (
          <span className="ml-0.5 text-xs font-medium text-muted-foreground">
            {unit}
          </span>
        )}
      </p>
    </div>
  );
}

export function Hero() {
  const root = useRef<HTMLElement>(null);
  const word = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      // Hold the entrance until the intro curtain (first visit only) has lifted.
      const introPlaying = document.documentElement.hasAttribute("data-intro");
      const tl = gsap.timeline({ delay: introPlaying ? 1.95 : 0.15 });

      // Headline: each line rises out of its own mask.
      const split = SplitText.create("[data-hero-line]", {
        type: "lines",
        mask: "lines",
        linesClass: "split-line",
      });
      gsap.set("[data-hero-line]", { visibility: "visible" });
      tl.from(split.lines, {
        yPercent: 115,
        duration: 1.4,
        stagger: 0.12,
        ease: "expo.out",
      })
        .from(
          "[data-hero-fade]",
          {
            y: 24,
            opacity: 0,
            filter: "blur(8px)",
            duration: 1.2,
            stagger: 0.08,
            clearProps: "filter",
          },
          "-=1.0",
        )
        .from(
          "[data-hero-stage]",
          { scale: 0.86, opacity: 0, duration: 1.8, ease: "expo.out" },
          0.1,
        )
        .from(
          "[data-chip]",
          {
            y: 20,
            opacity: 0,
            scale: 0.9,
            duration: 1,
            stagger: 0.12,
            ease: "back.out(1.6)",
          },
          "-=1.1",
        );

      // Rotate the dish in the first line: out on a blur, in from below.
      const el = word.current;
      let i = 0;
      const cycle = gsap.timeline({ repeat: -1, delay: 3 });
      if (el) {
        cycle
          .to(el, {
            yPercent: -60,
            opacity: 0,
            filter: "blur(6px)",
            duration: 0.5,
            ease: "power3.in",
            onComplete: () => {
              i = (i + 1) % DISHES.length;
              el.textContent = DISHES[i] ?? "";
            },
          })
          .fromTo(
            el,
            { yPercent: 60, opacity: 0, filter: "blur(6px)" },
            {
              yPercent: 0,
              opacity: 1,
              filter: "blur(0px)",
              duration: 0.8,
              ease: "expo.out",
            },
          )
          .to({}, { duration: 2.4 });
      }

      // As the hero scrolls away the plate sinks back and the copy drifts up.
      gsap.to("[data-hero-parallax]", {
        yPercent: 18,
        scale: 0.92,
        opacity: 0.35,
        ease: "none",
        scrollTrigger: {
          trigger: root.current,
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });
      gsap.to("[data-hero-copy]", {
        yPercent: -12,
        opacity: 0.2,
        ease: "none",
        scrollTrigger: {
          trigger: root.current,
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });

      return () => split.revert();
    },
    { scope: root },
  );

  return (
    <section
      ref={root}
      className="relative isolate overflow-hidden px-4 pt-10 pb-16 sm:px-6 sm:pt-14 lg:min-h-[calc(100svh-4.5rem)] lg:px-12 lg:pb-24"
    >
      {/* Stage lighting: a saffron bloom behind the plate and a faint grid. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
      >
        <div className="absolute top-[8%] right-[-10%] size-[60rem] max-w-none rounded-full bg-[radial-gradient(circle,var(--glow),transparent_62%)] blur-2xl" />
        <div className="absolute bottom-[-30%] left-[-20%] size-[40rem] rounded-full bg-[radial-gradient(circle,color-mix(in_oklch,var(--chili)_14%,transparent),transparent_65%)] blur-2xl" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,color-mix(in_oklch,var(--foreground)_5%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklch,var(--foreground)_5%,transparent)_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]" />
      </div>

      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-6 lg:grid-cols-[1.05fr_1fr] lg:gap-4">
        <div data-hero-copy className="relative z-10 flex flex-col gap-7">
          <p data-hero-fade className="eyebrow flex items-center gap-2.5">
            <span className="relative flex size-2">
              <span className="animate-pulse-ring absolute inset-0 rounded-full bg-orange-500" />
              <span className="relative size-2 rounded-full bg-orange-500" />
            </span>
            Made for South Asian home cooking
          </p>

          {/* "TrackDesiCalories" is a single long word, so the type ramp is
              sized so it never overflows a 320px viewport. */}
          <h1 className="text-[2.6rem] leading-[0.98] font-medium tracking-[-0.04em] sm:text-6xl lg:text-[4.6rem] xl:text-[5.2rem]">
            <span data-hero-line className="block">
              Know{" "}
              <span className="font-display inline-block text-[1.08em] text-orange-600 dark:text-orange-400">
                <span ref={word} className="inline-block">
                  {DISHES[0]}
                </span>
              </span>
            </span>
            <span data-hero-line className="block">
              counted the desi way.
            </span>
          </h1>

          <p
            data-hero-fade
            className="max-w-lg text-lg leading-relaxed text-muted-foreground"
          >
            Upload a meal photo, answer a few cooking questions, and get a
            calorie estimate for real desi food — from dal tadka to chicken
            curry to aloo paratha.
          </p>

          <div
            data-hero-fade
            className="flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <Magnet strength={0.25} className="w-full sm:w-auto">
              <PillLink
                href="/signup"
                size="lg"
                className="w-full justify-between sm:w-auto"
              >
                Get started free
              </PillLink>
            </Magnet>
            <PillLink
              href="#how-it-works"
              variant="ghost"
              size="lg"
              className="w-full justify-between sm:w-auto"
            >
              See how it works
            </PillLink>
          </div>

          <div
            data-hero-fade
            className="flex items-center gap-4 border-t border-border pt-6 text-sm text-muted-foreground"
          >
            <div className="flex -space-x-2">
              {["#e0a321", "#3f6a24", "#7b2f1d", "#c98f4e"].map((c) => (
                <span
                  key={c}
                  className="size-7 rounded-full border-2 border-background"
                  style={{
                    background: `radial-gradient(circle at 35% 30%, color-mix(in oklch, ${c} 60%, white), ${c})`,
                  }}
                />
              ))}
            </div>
            <p className="max-w-xs leading-snug">
              Built for South Asian fitness enthusiasts who need calorie counts
              they can actually trust.
            </p>
          </div>
        </div>

        {/* The 3D thali with its readouts. */}
        {/* Two wrappers on purpose: the outer one is scrubbed by scroll, the
            inner one plays the entrance. Tweening the same properties on one
            element let the scroll tween capture the hidden entrance state. */}
        <div data-hero-parallax className="mx-auto w-full max-w-[40rem]">
          <div data-hero-stage className="relative aspect-square w-full">
            <div
              aria-hidden="true"
              className="absolute inset-[12%] rounded-full border border-foreground/[0.07]"
            />
            <div
              aria-hidden="true"
              className="animate-spin-slow absolute inset-[4%] rounded-full border border-dashed border-foreground/[0.08]"
            />
            <ThaliScene className="absolute inset-0 cursor-grab active:cursor-grabbing" />

            <Chip
              className="animate-float top-[14%] left-[2%]"
              label="Rajma chawal"
              value="550"
              unit="kcal"
              dot="var(--brand)"
            />
            <Chip
              className="animate-float top-[30%] right-[0%] [animation-delay:-2s]"
              label="Protein"
              value="22"
              unit="g"
              dot="var(--chili)"
            />
            <Chip
              className="animate-float bottom-[16%] left-[6%] [animation-delay:-4s]"
              label="Cooking fat"
              value="None added"
              dot="var(--turmeric)"
            />
            <Chip
              className="animate-float right-[8%] bottom-[8%] [animation-delay:-1s]"
              label="Confidence"
              value="High"
              dot="var(--cardamom)"
            />
            <p className="eyebrow pointer-events-none absolute bottom-0 left-1/2 hidden -translate-x-1/2 !text-[0.6rem] opacity-70 lg:block">
              Drag to turn the thali
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
