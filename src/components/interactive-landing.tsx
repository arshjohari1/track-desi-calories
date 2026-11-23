"use client";

import Image from "next/image";
import { type ComponentType, useEffect, useRef, useState } from "react";
import {
  KitchenIcon,
  SpiceIcon,
  TrendsIcon,
} from "~/components/dashboard/icons";
import {
  gsap,
  prefersReducedMotion,
  ScrollTrigger,
  useGSAP,
} from "~/components/motion/gsap";
import { Reveal } from "~/components/motion/reveal";
import { getLenis } from "~/components/motion/smooth-scroll";
import { SplitText } from "~/components/motion/split-text";
import { SpotlightCard } from "~/components/motion/spotlight-card";
import { cn } from "~/lib/utils";

type ContentSection = {
  heading?: string;
  body?: string;
  items?: string[];
};

/** A real app screenshot shown at the top of a panel. */
type SidebarImage = {
  src: string;
  alt: string;
  /** Intrinsic pixel size of the file, so Next can reserve the space. */
  width: number;
  height: number;
  /** Shown above the image. Used to label the halves of a before/after pair. */
  caption?: string;
};

type SidebarData = {
  label: string;
  title: string;
  subtitle: string;
  /**
   * Stacked, not side by side. The panel is 500px wide, so two screenshots in a
   * row would leave each about 215px — the kcal figure would survive but the
   * macro tiles and assumptions would not.
   */
  images?: SidebarImage[];
  sections: ContentSection[];
};

type StepItem = {
  n: string;
  title: string;
  desc: string;
  sidebar: SidebarData;
};

type FeatureItem = {
  icon: ComponentType<{ className?: string }>;
  title: string;
  desc: string;
  sidebar: SidebarData;
};

/**
 * Panel copy is deliberately written against what the app actually does.
 *
 * The previous version claimed things that were never built (editing a saved
 * Kitchen dish, logging streaks) and presented the follow-up questions as a fixed
 * four-row table when they're generated per dish — so a visitor who read it and
 * then used the app saw something different. It also only ever mentioned
 * calories, while the app returns a full macro breakdown, and never mentioned
 * nutrition-label scanning at all.
 *
 * Rule of thumb when editing: describe the *kind* of thing the model asks and
 * why it varies. Naming exact questions goes stale the moment the prompt changes.
 */
const steps: StepItem[] = [
  {
    n: "1",
    title: "Upload a food photo",
    desc: "Take a photo of your meal — dal, roti, sabzi, whatever's on the plate. Packaged food? Scan the label instead.",
    sidebar: {
      label: "STEP 1",
      title: "Upload a food photo",
      subtitle: "Or scan a nutrition label for anything packaged",
      images: [
        {
          src: "/screens/v2/identify.png",
          alt: "The scan screen reading a photo of rajma chawal, with the status 'Identifying your dish'",
          width: 1888,
          height: 1056,
        },
      ],
      sections: [
        {
          body: "Take a photo of your plate and the app identifies the dish, works out whether it's South Asian, and tells you how confident it is in that match. For packaged food, switch to the Nutrition label tab — it reads the macros straight off the panel instead of estimating them.",
        },
        {
          heading: "What comes back straight away",
          items: [
            "The dish name and cuisine, plus a line describing what it sees on the plate",
            "A dish-match confidence rating, so you know whether to trust the identification",
            "Follow-up questions picked for that specific dish",
            "JPG, PNG or WebP — drag and drop, or choose a file",
          ],
        },
      ],
    },
  },
  {
    n: "2",
    title: "Answer cooking questions",
    desc: "A few taps about oil, ghee and portion — the things generic apps ignore that actually change the count.",
    sidebar: {
      label: "STEP 2",
      title: "Answer cooking questions",
      subtitle: "Multiple choice, three to six of them, different every dish",
      images: [
        {
          src: "/screens/v2/questions.png",
          alt: "Four multiple-choice questions about the rajma chawal: serving size, cooking fat, gravy richness, and how the rice was prepared",
          width: 1888,
          height: 1648,
        },
      ],
      sections: [
        {
          body: "A calorie database assumes a restaurant recipe. These questions are generated for the dish in your photo, so it only asks about things that genuinely move this meal's numbers — never more than six. Every question is multiple choice, so it's a few taps rather than a form to fill in.",
        },
        {
          heading: "The kind of thing it asks about",
          items: [
            "Portion — always asked, in terms you can eyeball on your own plate",
            "Which cooking fat and how much: ghee, oil, butter, or none at all",
            "How rich the gravy is — cream, malai, cashew or almond paste, yogurt, or just tomato",
            "Whether it was deep-fried, shallow-fried, or not fried",
            "Added sugar, for sweets and chai",
            'Typing only if you pick "Other (please specify)"',
          ],
        },
        {
          heading: "It changes with the dish",
          body: "Rajma chawal gets asked about the rice and how rich the gravy was. Instant noodles gets asked how many blocks, what went in with them, and how much liquid was left. Nothing irrelevant to what's actually on your plate.",
        },
      ],
    },
  },
  {
    n: "3",
    title: "Get macros and save",
    desc: "Calories plus protein, carbs, fat, fiber and sugar — with the assumptions behind them shown.",
    sidebar: {
      label: "STEP 3",
      title: "Get macros and save",
      subtitle: "Calories and the full breakdown, with its reasoning shown",
      images: [
        {
          src: "/screens/v2/compare-lean.png",
          alt: "Result for rajma chawal: 380 kcal with protein, carbs, fat, fiber and sugar, a confidence badge, and the list of assumptions behind the estimate",
          width: 1888,
          height: 1372,
        },
      ],
      sections: [
        {
          body: "You get calories plus protein, carbs, fat, fiber and sugar for the portion you described — not per 100 g. Each estimate carries a confidence rating and the list of assumptions behind it, so you can see why the number is what it is instead of taking it on trust.",
        },
        {
          heading: "What you get",
          items: [
            "Calories and five macros: protein, carbs, fat, fiber and sugar",
            'The portion it actually priced, written out — "1.5 cups rice with 1 cup rajma"',
            "A confidence rating for the numbers themselves",
            '"What we assumed" — the specific calls it made about fat, portion and prep',
          ],
        },
        {
          heading: "If something looks off",
          body: "Adjust answers re-runs the estimate with different answers and no new photo. Log this meal writes it to your day, and Add to Kitchen keeps the dish for one-tap logging later.",
        },
      ],
    },
  },
];

const features: FeatureItem[] = [
  {
    icon: SpiceIcon,
    title: "Built for how your kitchen cooks",
    desc: "The same dish swings hundreds of calories on fat, richness and portion. Those are exactly what it asks you about.",
    sidebar: {
      label: "FEATURE",
      title: "Built for how your kitchen cooks",
      subtitle:
        "Your ghee, your portions, your gravy — not a restaurant average",
      // Two real results for the same dish at the same portion, differing only
      // in the cooking-fat answers. This is the one panel where the screenshots
      // prove the claim rather than illustrating it, so both halves are shown
      // and each caption names the fat it was given.
      images: [
        {
          src: "/screens/v2/compare-lean.png",
          alt: "Rajma chawal at 380 kcal — one cup of rice with half a cup of curry, cooked with very little fat and no cream",
          width: 1888,
          height: 1372,
          caption: "Barely any cooking fat, no cream — about 3 g of fat",
        },
        {
          src: "/screens/v2/compare-rich.png",
          alt: "The same dish and portion at 490 kcal — a moderate oil sheen with cream added, about 20 g of fat",
          width: 1888,
          height: 1380,
          caption: "Moderate oil and a little cream — about 20 g of fat",
        },
      ],
      sections: [
        {
          body: "A calorie database gives you one number for 'rajma chawal'. But whether the rajma was cooked in ghee or no fat at all, whether the gravy had cream in it, and how much rice is on the plate all move that number a long way. Those are the things you get asked before it commits to an estimate.",
        },
        {
          heading: "Same plate, different ghee",
          // This pair is genuinely controlled — identical portion answers, only
          // the fat questions changed — so the copy can attribute the gap to the
          // fat. Don't reuse this wording if the screenshots are ever swapped for
          // a pair whose portions differ.
          body: "Both screenshots above are the same dish at the same portion: one cup of rice with half a cup of rajma. The only thing that changed is the answers about cooking fat — barely any in the first, a moderate oil sheen with a little cream in the second. 380 kcal against 490. A single database entry for 'rajma chawal' would have handed you one number for both.",
        },
        {
          heading: "What moves the number most",
          items: [
            "Cooking fat — ghee and oil are the biggest hidden calorie source in home cooking",
            "Gravy richness — cream, malai and nut pastes shift fat and calories sharply",
            "Frying — deep-fried, shallow-fried, or not fried at all",
            "Portion — home servings rarely match a database's idea of one serving",
          ],
        },
        {
          heading: "And it shows its work",
          body: "Every result lists the assumptions it made. If one of them is wrong for your kitchen, Adjust answers re-runs the estimate — you're never stuck with a number you can't interrogate.",
        },
      ],
    },
  },
  {
    icon: KitchenIcon,
    title: "Save your Kitchen",
    desc: "Keep the dishes you eat again and again, then log them next time in a single tap — no photo, no questions.",
    sidebar: {
      label: "FEATURE",
      title: "Save your Kitchen",
      subtitle: "One tap to log the meals you eat all the time",
      images: [
        {
          src: "/screens/v2/kitchen.png",
          alt: "The Kitchen page with three saved dishes — rajma chawal, paneer bhurji and Maggi noodles — each showing its macros and a one-tap log button",
          width: 1888,
          height: 928,
        },
      ],
      sections: [
        {
          body: "Save a dish after a scan — or from any row in your logs — and it lands in your Kitchen with its macros, its portion and the answers you gave. Next time you eat it, logging takes one tap: no photo, no questions.",
        },
        {
          heading: "How it works",
          items: [
            "Scan a meal, tap Add to Kitchen, and give it a name",
            "The dish keeps its macros, portion, prep answers and assumptions",
            "Tap Log on the dish to add it to today — from the Kitchen page or straight off your dashboard",
            "It tracks how many times you've logged it",
          ],
        },
        {
          heading: "One thing to know",
          body: "A saved dish is a snapshot of one scan, for the portion shown, and there's no editing it afterwards. If today's serving is much bigger or smaller, scan it fresh instead — and delete the saved one if it's no longer how you cook it.",
        },
      ],
    },
  },
  {
    icon: TrendsIcon,
    title: "Track full days",
    desc: "Day totals, macro breakdowns and every day you've logged, kept straight in your own time zone.",
    sidebar: {
      label: "FEATURE",
      title: "Track full days",
      subtitle: "Day totals, macro breakdowns, and your whole history",
      images: [
        {
          src: "/screens/v2/logs.png",
          alt: "The Logs page grouped by day — Today, Yesterday and Saturday — each with its meal count and calorie total",
          width: 1632,
          height: 1362,
        },
      ],
      sections: [
        {
          body: "Your dashboard shows today's calories against your target, the macros you've eaten so far, and the meals behind them. Logs keeps the full history grouped by day, each with its own total.",
        },
        {
          heading: "What you can see",
          items: [
            "Today's calories against the daily target from your setup",
            "The day's macros — protein, carbs, fat, fiber and sugar",
            "Every meal in the day with its time, portion and macros",
            "Past days, grouped with per-day totals, from the date picker or Logs",
          ],
        },
        {
          heading: "Kept straight across time zones",
          body: "Days start and end in your time zone, so a late dinner counts toward the right day even when the server sits somewhere else.",
        },
      ],
    },
  },
];

function SidebarPanel({
  data,
  onClose,
}: {
  data: SidebarData;
  onClose: () => void;
}) {
  const [entered, setEntered] = useState(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setEntered(false);
      setTimeout(() => onCloseRef.current(), 450);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  // Freeze the page behind the panel — both native scroll and Lenis's.
  useEffect(() => {
    document.body.style.overflow = "hidden";
    getLenis()?.stop();
    return () => {
      document.body.style.overflow = "";
      getLenis()?.start();
    };
  }, []);

  const handleClose = () => {
    if (!entered) return;
    setEntered(false);
    setTimeout(onClose, 450);
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm dark:bg-black/60"
        aria-hidden="true"
        style={{
          opacity: entered ? 1 : 0,
          transition: "opacity 0.45s ease",
        }}
        onClick={handleClose}
      />

      {/* Panel — floats off the edge as a rounded sheet on larger screens. */}
      <div
        data-lenis-prevent
        className="fixed top-0 right-0 z-50 h-full w-full max-w-[540px] overflow-y-auto overscroll-contain border-l border-border bg-background shadow-2xl sm:top-3 sm:right-3 sm:h-[calc(100%-1.5rem)] sm:rounded-[1.75rem] sm:border dark:bg-card"
        style={{
          transform: entered
            ? "translateX(0)"
            : "translateX(calc(100% + 2rem))",
          transition: "transform 0.6s cubic-bezier(0.16, 1, 0.3, 1)",
        }}
        role="dialog"
        aria-modal="true"
        aria-label={data.title}
      >
        {/* Header */}
        <div className="glass sticky top-0 z-10 flex items-start justify-between border-x-0 border-t-0 p-5 sm:p-7">
          <div>
            <p className="eyebrow mb-2 text-orange-700 dark:text-orange-400">
              {data.label}
            </p>
            <h2 className="text-3xl leading-tight font-medium tracking-tight text-foreground">
              {data.title}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {data.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="group ml-4 flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground transition-all duration-500 hover:rotate-90 hover:border-transparent hover:bg-foreground hover:text-background"
          >
            <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6 6 18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        {/* Content — each block rises in after the sheet arrives. */}
        <div className="space-y-7 p-5 sm:p-7">
          {data.images?.map((img, i) => (
            // Framed rather than bare: the dark-theme captures need a hairline
            // edge to separate them from the panel behind them.
            <figure
              key={img.src}
              className="flex flex-col gap-2"
              style={{
                opacity: entered ? 1 : 0,
                transform: entered ? "none" : "translateY(16px)",
                transition: `opacity 0.6s ease ${0.15 + i * 0.08}s, transform 0.8s cubic-bezier(0.16,1,0.3,1) ${0.15 + i * 0.08}s`,
              }}
            >
              {img.caption && (
                <figcaption className="text-xs font-medium text-muted-foreground">
                  {img.caption}
                </figcaption>
              )}
              <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-md">
                <Image
                  src={img.src}
                  alt={img.alt}
                  width={img.width}
                  height={img.height}
                  // Eager, not lazy. The panel only mounts when it's opened, so
                  // the image is always about to be needed — but it slides in,
                  // and lazy loading waits for it to intersect the viewport
                  // before even starting the request, which shows a blank frame.
                  loading="eager"
                  className="h-auto w-full"
                />
              </div>
            </figure>
          ))}

          {data.sections.map((section) => (
            <div key={section.heading ?? section.body}>
              {section.heading && (
                <h3 className="eyebrow mb-3 !text-foreground">
                  {section.heading}
                </h3>
              )}
              {section.body && (
                <p className="text-[0.95rem] leading-relaxed text-muted-foreground">
                  {section.body}
                </p>
              )}
              {section.items && (
                <ul className="mt-3 space-y-2.5">
                  {section.items.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-3 text-[0.95rem] text-muted-foreground"
                    >
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-orange-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function ReadMore() {
  return (
    <span className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
      <span className="relative">
        Read the details
        <span className="absolute -bottom-0.5 left-0 h-px w-full origin-right scale-x-0 bg-current transition-transform duration-500 group-hover:origin-left group-hover:scale-x-100" />
      </span>
      <span className="flex size-7 items-center justify-center rounded-full border border-border transition-all duration-500 group-hover:translate-x-1 group-hover:border-transparent group-hover:bg-orange-600 group-hover:text-white">
        <svg viewBox="0 0 24 24" className="size-3.5" aria-hidden="true">
          <path
            d="M5 12h14m-6-6 6 6-6 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </span>
  );
}

/**
 * How it works, as a scroll story: on large screens the steps scroll past on
 * the left while a sticky frame on the right swaps to that step's real screen.
 * Each step is still a button that opens its detail panel. Below `lg` the
 * frame is dropped and every step carries its own screenshot inline.
 */
function HowItWorks({ onOpen }: { onOpen: (d: SidebarData) => void }) {
  const [active, setActive] = useState(0);
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const items = gsap.utils.toArray<HTMLElement>("[data-step]");
      const triggers = items.map((el, i) =>
        ScrollTrigger.create({
          trigger: el,
          start: "top 55%",
          end: "bottom 55%",
          onToggle: (self) => {
            if (self.isActive) setActive(i);
          },
        }),
      );
      if (!prefersReducedMotion()) {
        gsap.fromTo(
          "[data-progress]",
          { scaleY: 0 },
          {
            scaleY: 1,
            ease: "none",
            scrollTrigger: {
              trigger: "[data-steps]",
              start: "top 55%",
              end: "bottom 55%",
              scrub: true,
            },
          },
        );
      }
      return () => {
        for (const t of triggers) t.kill();
      };
    },
    { scope: root },
  );

  return (
    <section
      ref={root}
      id="how-it-works"
      className="relative px-4 py-24 sm:px-6 sm:py-32 lg:px-12"
    >
      <div className="mx-auto max-w-7xl">
        <div className="mb-14 flex flex-col gap-5 sm:mb-20 lg:max-w-3xl">
          <p className="eyebrow">How it works</p>
          <SplitText
            as="h2"
            className="text-4xl leading-[1.02] font-medium tracking-[-0.035em] sm:text-6xl"
          >
            Photo in.{" "}
            <span className="font-display text-orange-600 dark:text-orange-400">
              Three questions later,
            </span>{" "}
            real macros out.
          </SplitText>
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          {/* Steps */}
          <div data-steps className="relative flex flex-col lg:pl-10">
            <div
              aria-hidden="true"
              className="absolute top-2 bottom-2 left-0 hidden w-px bg-border lg:block"
            >
              <div
                data-progress
                className="h-full w-full origin-top bg-gradient-to-b from-orange-400 to-orange-600"
              />
            </div>
            {steps.map((s, i) => (
              <div
                key={s.n}
                data-step
                className="flex min-h-0 flex-col justify-center py-4 lg:min-h-[62vh]"
              >
                <button
                  type="button"
                  onClick={() => onOpen(s.sidebar)}
                  className={cn(
                    "group surface flex w-full cursor-pointer flex-col gap-5 rounded-3xl p-6 text-left transition-all duration-700 sm:p-8 lg:border-transparent lg:bg-transparent lg:shadow-none",
                    active === i
                      ? "lg:opacity-100"
                      : "lg:opacity-35 lg:hover:opacity-70",
                  )}
                >
                  <div className="flex items-center gap-4">
                    <span
                      className={cn(
                        "font-mono text-sm transition-colors duration-500",
                        active === i
                          ? "text-orange-600 dark:text-orange-400"
                          : "text-muted-foreground",
                      )}
                    >
                      0{s.n}
                    </span>
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <h3 className="text-3xl font-medium tracking-tight sm:text-4xl">
                    {s.title}
                  </h3>
                  <p className="max-w-md text-lg leading-relaxed text-muted-foreground">
                    {s.desc}
                  </p>
                  {s.sidebar.images?.[0] && (
                    <div className="overflow-hidden rounded-2xl border border-border bg-background lg:hidden">
                      <Image
                        src={s.sidebar.images[0].src}
                        alt={s.sidebar.images[0].alt}
                        width={s.sidebar.images[0].width}
                        height={s.sidebar.images[0].height}
                        className="h-auto w-full"
                      />
                    </div>
                  )}
                  <ReadMore />
                </button>
              </div>
            ))}
          </div>

          {/* Sticky frame (lg+) */}
          <div className="hidden lg:block">
            <div className="sticky top-[18vh]">
              <div className="relative">
                <div
                  aria-hidden="true"
                  className="absolute -inset-10 -z-10 rounded-[3rem] bg-[radial-gradient(ellipse_at_center,var(--glow),transparent_70%)] blur-3xl"
                />
                <div className="surface relative aspect-[4/3] overflow-hidden rounded-[1.75rem] p-2">
                  {steps.map((s, i) => {
                    const img = s.sidebar.images?.[0];
                    if (!img) return null;
                    return (
                      <div
                        key={s.n}
                        aria-hidden={active !== i}
                        className={cn(
                          "absolute inset-2 flex items-center justify-center overflow-hidden rounded-[1.25rem] border border-border bg-background transition-all duration-700 ease-[var(--ease-out-expo)]",
                          active === i
                            ? "scale-100 opacity-100 blur-0"
                            : "scale-[1.04] opacity-0 blur-sm",
                        )}
                      >
                        <Image
                          src={img.src}
                          alt={img.alt}
                          width={img.width}
                          height={img.height}
                          className="h-full w-full object-contain object-top"
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="mt-5 flex items-center justify-between">
                  <p className="eyebrow">
                    Step 0{active + 1} / 0{steps.length}
                  </p>
                  <div className="flex gap-1.5">
                    {steps.map((s, i) => (
                      <span
                        key={s.n}
                        className={cn(
                          "h-1 rounded-full transition-all duration-700",
                          active === i ? "w-8 bg-orange-500" : "w-3 bg-border",
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** "Why it works for desi food" — a bento of spotlight cards. */
function Features({ onOpen }: { onOpen: (d: SidebarData) => void }) {
  return (
    <section
      id="features"
      className="relative overflow-hidden px-4 py-24 sm:px-6 sm:py-32 lg:px-12"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-full bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,var(--glow),transparent)] opacity-60"
      />
      <div className="mx-auto max-w-7xl">
        <div className="mb-14 flex flex-col items-start justify-between gap-6 sm:mb-20 lg:flex-row lg:items-end">
          <div className="flex max-w-3xl flex-col gap-5">
            <p className="eyebrow">Why it works for desi food</p>
            <SplitText
              as="h2"
              className="text-4xl leading-[1.02] font-medium tracking-[-0.035em] sm:text-6xl"
            >
              Built around{" "}
              <span className="font-display text-orange-600 dark:text-orange-400">
                how your kitchen
              </span>{" "}
              actually cooks.
            </SplitText>
          </div>
          <p className="max-w-sm text-muted-foreground">
            Generic trackers assume a restaurant recipe. Here, the ghee, the
            gravy and the portion are part of the estimate.
          </p>
        </div>

        <Reveal className="grid grid-cols-1 gap-5 md:grid-cols-6">
          {features.map((f, i) => {
            const Icon = f.icon;
            const wide = i === 0;
            const img = f.sidebar.images?.[wide ? 1 : 0];
            return (
              <div
                key={f.title}
                data-reveal
                className={cn(
                  wide
                    ? "md:col-span-6 lg:col-span-4 lg:row-span-2"
                    : "md:col-span-3 lg:col-span-2",
                )}
              >
                <SpotlightCard tilt className="h-full">
                  <button
                    type="button"
                    onClick={() => onOpen(f.sidebar)}
                    className="group flex h-full w-full cursor-pointer flex-col gap-5 p-6 text-left sm:p-8"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-lg shadow-orange-600/25">
                        <Icon className="size-6" />
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        0{i + 1}
                      </span>
                    </div>
                    <h3
                      className={cn(
                        "font-medium tracking-tight",
                        wide ? "text-3xl sm:text-4xl" : "text-2xl",
                      )}
                    >
                      {f.title}
                    </h3>
                    <p className="text-muted-foreground">{f.desc}</p>
                    {wide && img && (
                      <div className="mt-auto overflow-hidden rounded-2xl border border-border bg-background shadow-md transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:-translate-y-1 group-hover:scale-[1.01]">
                        <Image
                          src={img.src}
                          alt={img.alt}
                          width={img.width}
                          height={img.height}
                          className="h-auto w-full"
                        />
                      </div>
                    )}
                    <div className={cn(!wide && "mt-auto", "pt-2")}>
                      <ReadMore />
                    </div>
                  </button>
                </SpotlightCard>
              </div>
            );
          })}
        </Reveal>
      </div>
    </section>
  );
}

export function InteractiveLanding() {
  const [activeSidebar, setActiveSidebar] = useState<SidebarData | null>(null);

  return (
    <>
      <HowItWorks onOpen={setActiveSidebar} />
      <Features onOpen={setActiveSidebar} />

      {activeSidebar && (
        <SidebarPanel
          data={activeSidebar}
          onClose={() => setActiveSidebar(null)}
        />
      )}
    </>
  );
}
