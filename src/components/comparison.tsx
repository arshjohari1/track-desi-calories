/**
 * Competitor comparison section.
 *
 * Two deliberate choices about how the claims are written:
 *
 * 1. The paired rows compare *architectures* — a database lookup versus a
 *    photo plus questions — rather than asserting a grid of feature ticks for
 *    four companies whose feature sets change without telling us. Structural
 *    claims stay true; a checkmark table goes stale and turns into a false
 *    advertising problem.
 * 2. Every named app is credited with what it's actually better at. Conceding
 *    the real strengths is what makes the rest of the section believable, and it
 *    keeps us honest about the one case we're built for.
 *
 * If you edit this, keep both properties. Never add a claim about another
 * product that you haven't checked is currently true.
 */

import { CheckIcon } from "~/components/dashboard/icons";
import { Reveal } from "~/components/motion/reveal";
import { SplitText } from "~/components/motion/split-text";
import { SpotlightCard } from "~/components/motion/spotlight-card";

const CONTRASTS: Array<{ others: string; ours: string }> = [
  {
    others:
      "You search a dish by name and pick an entry — often several conflicting ones for the same food.",
    ours: "You photograph the plate. It identifies the dish, then asks about the meal in front of you.",
  },
  {
    others:
      "One number per entry, whether it was cooked in ghee, in oil, or in nothing at all.",
    ours: "Cooking fat, gravy richness and frying each move the estimate before it's final.",
  },
  {
    others:
      'Standardised servings — "1 cup", "100 g" — that rarely match a home-served plate.',
    ours: "Portion is always asked, in terms you can eyeball on your own thali.",
  },
  {
    others: "A number, with nothing showing where it came from.",
    ours: "Every estimate lists the assumptions behind it and carries a confidence rating.",
  },
];

const RIVALS: Array<{ name: string; good: string; gap: string }> = [
  {
    name: "MyFitnessPal",
    good: "The largest food database there is, and hard to beat for packaged and restaurant food.",
    gap: "Entries are crowd-sourced, so one dish can have a dozen conflicting versions — and none of them know whether your rajma had cream in it.",
  },
  {
    name: "HealthifyMe",
    good: "Genuinely good Indian food coverage, which most Western trackers simply don't have.",
    gap: "Logging is still a lookup: you pick a dish and take the number attached to it, rather than describing how yours was cooked.",
  },
  {
    name: "Cronometer",
    good: "The best of these for data quality — lab-verified entries and serious micronutrient depth.",
    gap: 'Verified data for a generic "chicken curry" still can\'t account for the two tablespoons of ghee that went into yours.',
  },
  {
    name: "Lose It!",
    good: "Photo logging isn't unique to us — Snap It, like MyFitnessPal's Meal Scan, will read a plate.",
    gap: "The difference is what happens next. They map the photo to a database entry; we ask how it was cooked before committing to a number.",
  },
];

export function Comparison() {
  return (
    <section
      id="comparison"
      className="relative px-4 py-24 sm:px-6 sm:py-32 lg:px-12"
    >
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto mb-14 flex max-w-4xl flex-col items-center gap-5 text-center sm:mb-20">
          <p className="eyebrow">The honest comparison</p>
          <SplitText
            as="h2"
            className="text-4xl leading-[1.02] font-medium tracking-[-0.035em] sm:text-6xl"
          >
            Why TrackDesiCalories works{" "}
            <span className="font-display text-orange-600 dark:text-orange-400">
              better than the others
            </span>
          </SplitText>
          <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">
            An alternative to MyFitnessPal, HealthifyMe, Cronometer and Lose It!
            for anyone eating South Asian home cooking — where a database entry
            was never going to be enough.
          </p>
        </div>

        {/* The structural argument, side by side. One grid *per row* keeps each
            pair's cells equal height. Below sm the pairs stack and each side
            carries its own label, so the shared header only shows from sm up. */}
        <Reveal className="surface overflow-hidden rounded-[1.75rem]">
          <div className="hidden border-b border-border sm:grid sm:grid-cols-2">
            <h3 className="eyebrow border-r border-border px-6 py-4 sm:px-8">
              Most calorie trackers
            </h3>
            <h3 className="eyebrow flex items-center gap-2 bg-orange-600/[0.06] px-6 py-4 !text-orange-700 sm:px-8 dark:!text-orange-400">
              <span className="size-1.5 rounded-full bg-orange-500" />
              TrackDesiCalories
            </h3>
          </div>

          {CONTRASTS.map((row, i) => (
            <div
              key={row.ours}
              data-reveal
              className={
                i < CONTRASTS.length - 1
                  ? "group grid grid-cols-1 border-b border-border sm:grid-cols-2"
                  : "group grid grid-cols-1 sm:grid-cols-2"
              }
            >
              <div className="flex gap-4 border-b border-border px-6 py-6 sm:border-r sm:border-b-0 sm:px-8">
                <span className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[0.65rem] text-muted-foreground">
                  ✕
                </span>
                <div>
                  <span className="eyebrow mb-1 block sm:hidden">
                    Most calorie trackers
                  </span>
                  <p className="text-[0.95rem] leading-relaxed text-muted-foreground">
                    {row.others}
                  </p>
                </div>
              </div>
              <div className="flex gap-4 bg-orange-600/[0.04] px-6 py-6 transition-colors duration-500 group-hover:bg-orange-600/[0.08] sm:px-8">
                <span className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-orange-600 text-white">
                  <CheckIcon className="size-3" />
                </span>
                <div>
                  <span className="eyebrow mb-1 block !text-orange-700 sm:hidden dark:!text-orange-400">
                    TrackDesiCalories
                  </span>
                  <p className="text-[0.95rem] leading-relaxed text-foreground">
                    {row.ours}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </Reveal>

        {/* Named, with credit where it's due */}
        <Reveal className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {RIVALS.map((r) => (
            <div key={r.name} data-reveal>
              <SpotlightCard className="flex h-full flex-col gap-4 p-6">
                <h3 className="flex items-baseline gap-2 text-xl font-medium tracking-tight">
                  <span className="font-display text-muted-foreground">vs</span>
                  {r.name}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {r.good}
                </p>
                <p className="mt-auto border-t border-border pt-4 text-sm leading-relaxed text-foreground">
                  {r.gap}
                </p>
              </SpotlightCard>
            </div>
          ))}
        </Reveal>

        <p className="mx-auto mt-12 max-w-2xl text-center text-sm leading-relaxed text-muted-foreground">
          If you mostly eat packaged or restaurant food, a big database may
          serve you better. This is built for the meals those apps handle worst
          — the ones cooked in a South Asian kitchen, where the ghee is
          invisible and the portion is whatever fit on the plate.
        </p>
      </div>
    </section>
  );
}
