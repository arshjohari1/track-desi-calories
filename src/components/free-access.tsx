import { CheckIcon } from "~/components/dashboard/icons";
import { Reveal } from "~/components/motion/reveal";
import { SplitText } from "~/components/motion/split-text";
import { PillLink } from "~/components/ui/pill-link";
import { FREE_DAILY_SCANS } from "~/lib/billing/constants";

const features = [
  `${FREE_DAILY_SCANS} AI scans a day, for meal photos or nutrition labels`,
  "Cooking and portion questions tailored to your meal",
  "Unlimited manual entry, saved Kitchen dishes, and re-logging",
  "Full meal history, 30-day trends, and CSV export",
];

/** Shown instead of plans and prices while billing is off. */
export function FreeAccess() {
  return (
    <section id="pricing" className="relative px-4 py-24 sm:px-6 sm:py-32">
      <div className="relative mx-auto max-w-5xl">
        <div
          aria-hidden="true"
          className="absolute -inset-px rounded-[2rem] bg-gradient-to-br from-[var(--turmeric)] via-orange-500 to-[var(--chili)] opacity-70"
        />
        <div className="surface relative overflow-hidden rounded-[2rem] p-7 sm:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-40 -right-40 size-[28rem] rounded-full bg-[radial-gradient(circle,var(--glow),transparent_65%)]"
          />
          <p className="eyebrow flex items-center gap-2 !text-orange-700 dark:!text-orange-400">
            <span className="size-1.5 rounded-full bg-orange-500" />
            Free access
          </p>
          <SplitText
            as="h2"
            className="mt-5 text-4xl leading-[1.02] font-medium tracking-[-0.035em] sm:text-6xl"
          >
            Every feature.{" "}
            <span className="font-display text-orange-600 dark:text-orange-400">
              Free to use.
            </span>
          </SplitText>
          <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
            Get {FREE_DAILY_SCANS} AI scans every day, plus everything else in
            the app. No payment details needed. Create your own account to keep
            your meals private.
          </p>
          <Reveal as="ul" className="mt-9 grid gap-4 sm:grid-cols-2">
            {features.map((feature) => (
              <li
                key={feature}
                data-reveal
                className="flex items-start gap-3 rounded-2xl border border-border bg-background/50 p-4 text-[0.95rem]"
              >
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-orange-600 text-white">
                  <CheckIcon className="size-3" />
                </span>
                {feature}
              </li>
            ))}
          </Reveal>
          <div className="mt-10 flex flex-wrap items-center gap-5">
            <PillLink href="/dashboard" size="lg">
              Start tracking
            </PillLink>
            <p className="text-xs text-muted-foreground">
              For adults 18 and older. Photo-based nutrition values are
              estimates.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
