"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { CountUp } from "~/components/motion/count-up";
import { gsap, prefersReducedMotion, useGSAP } from "~/components/motion/gsap";
import { SplitText } from "~/components/motion/split-text";
import { cn } from "~/lib/utils";

/**
 * "Same plate, different ghee" as something you can play with.
 *
 * Both states are real results for the same dish at the same portion — one cup
 * of rice with half a cup of rajma — differing only in the cooking-fat answers.
 * That pair is genuinely controlled, which is why the copy can attribute the
 * 110 kcal gap to the fat. Don't reuse this wording if the screenshots are ever
 * swapped for a pair whose portions differ.
 */
const STATES = {
  lean: {
    label: "Barely any fat",
    detail: "No cream · about 3 g of fat",
    kcal: 380,
    fat: 3,
    src: "/screens/v2/compare-lean.png",
    w: 1888,
    h: 1372,
    alt: "Rajma chawal at 380 kcal — one cup of rice with half a cup of curry, cooked with very little fat and no cream",
  },
  rich: {
    label: "Oil sheen + cream",
    detail: "A little cream · about 20 g of fat",
    kcal: 490,
    fat: 20,
    src: "/screens/v2/compare-rich.png",
    w: 1888,
    h: 1380,
    alt: "The same dish and portion at 490 kcal — a moderate oil sheen with cream added, about 20 g of fat",
  },
} as const;

type Key = keyof typeof STATES;

export function GheeCompare() {
  const [key, setKey] = useState<Key>("lean");
  const [prev, setPrev] = useState<Key>("lean");
  const root = useRef<HTMLElement>(null);
  const s = STATES[key];

  const choose = (k: Key) => {
    if (k === key) return;
    setPrev(key);
    setKey(k);
  };

  // Fat "level" in the pan illustration follows the selection.
  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.to("[data-fat-level]", {
        scaleY: key === "rich" ? 1 : 0.18,
        duration: 1.2,
        ease: "elastic.out(1, 0.6)",
      });
      gsap.fromTo(
        "[data-shot]",
        { opacity: 0.2, y: 16, scale: 0.98 },
        { opacity: 1, y: 0, scale: 1, duration: 0.9, ease: "expo.out" },
      );
    },
    { scope: root, dependencies: [key] },
  );

  return (
    <section
      ref={root}
      id="ghee"
      className="relative overflow-hidden px-4 py-24 sm:px-6 sm:py-32 lg:px-12"
    >
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div className="flex flex-col gap-6">
          <p className="eyebrow">Same plate, different ghee</p>
          <SplitText
            as="h2"
            className="text-4xl leading-[1.02] font-medium tracking-[-0.035em] sm:text-6xl"
          >
            One dish. One portion.{" "}
            <span className="font-display text-orange-600 dark:text-orange-400">
              Two honest numbers.
            </span>
          </SplitText>
          <p className="max-w-md text-lg leading-relaxed text-muted-foreground">
            A calorie database gives you one number for &lsquo;rajma
            chawal&rsquo;. Flip the cooking fat below — these are two real
            results for the same plate.
          </p>

          {/* Segmented control */}
          {/* Real radio inputs (visually hidden) so the pair gets native
              arrow-key navigation; the labels carry the styling. */}
          <fieldset className="glass relative grid w-full max-w-md grid-cols-2 rounded-full p-1.5">
            <legend className="sr-only">Cooking fat</legend>
            <span
              aria-hidden="true"
              className={cn(
                "btn-brand absolute top-1.5 bottom-1.5 left-1.5 w-[calc(50%-0.375rem)] rounded-full transition-transform duration-700 ease-[var(--ease-out-expo)]",
                key === "rich" && "translate-x-full",
              )}
            />
            {(Object.keys(STATES) as Key[]).map((k) => (
              <label
                key={k}
                className={cn(
                  "relative z-10 cursor-pointer rounded-full px-4 py-3 text-center text-sm font-semibold transition-colors duration-500 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--ring)]",
                  key === k
                    ? "text-white"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <input
                  type="radio"
                  name="cooking-fat"
                  value={k}
                  checked={key === k}
                  onChange={() => choose(k)}
                  className="sr-only"
                />
                {STATES[k].label}
              </label>
            ))}
          </fieldset>

          <div className="flex items-end gap-8 pt-2">
            <div>
              <p className="eyebrow">Estimate</p>
              <p className="mt-1 text-7xl font-medium tracking-[-0.05em] sm:text-8xl">
                <CountUp
                  key={key}
                  from={STATES[prev].kcal}
                  to={s.kcal}
                  duration={1.1}
                  className="text-gradient-brand"
                />
                <span className="ml-2 text-xl tracking-normal text-muted-foreground">
                  kcal
                </span>
              </p>
              <p className="mt-2 text-sm text-muted-foreground">{s.detail}</p>
            </div>

            {/* A little pan whose fat level rises with the answer. */}
            <div
              aria-hidden="true"
              className="relative mb-3 hidden h-24 w-16 overflow-hidden rounded-b-3xl rounded-t-md border-2 border-foreground/20 sm:block"
            >
              <div
                data-fat-level
                className="absolute inset-x-0 bottom-0 h-full origin-bottom bg-gradient-to-t from-orange-600 to-[var(--turmeric)]"
                style={{ transform: "scaleY(0.18)" }}
              />
              <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-foreground/20" />
            </div>
          </div>
        </div>

        <div className="relative">
          <div
            aria-hidden="true"
            className="absolute -inset-8 -z-10 rounded-[3rem] bg-[radial-gradient(ellipse_at_center,var(--glow),transparent_70%)] blur-2xl"
          />
          <figure
            data-shot
            className="surface overflow-hidden rounded-[1.6rem] p-2"
          >
            {/* Both shots stay mounted and cross-fade, so switching never waits
                on a network request. */}
            <div className="relative overflow-hidden rounded-[1.1rem] border border-border bg-background">
              {(Object.keys(STATES) as Key[]).map((k, i) => (
                <Image
                  key={k}
                  src={STATES[k].src}
                  alt={STATES[k].alt}
                  width={STATES[k].w}
                  height={STATES[k].h}
                  aria-hidden={k !== key}
                  className={cn(
                    "h-auto w-full transition-opacity duration-700",
                    i > 0 && "absolute inset-0 h-full object-cover object-top",
                    k === key ? "opacity-100" : "opacity-0",
                  )}
                />
              ))}
            </div>
            <figcaption className="flex items-center justify-between px-3 pt-3 pb-1 text-xs text-muted-foreground">
              <span>{s.detail}</span>
              <span className="font-mono">
                {STATES.rich.kcal - STATES.lean.kcal} kcal apart
              </span>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
