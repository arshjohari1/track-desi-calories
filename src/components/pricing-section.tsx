import { ChallengeAccess } from "~/components/challenge-access";
import { CheckIcon } from "~/components/dashboard/icons";
import { Reveal } from "~/components/motion/reveal";
import { SplitText } from "~/components/motion/split-text";
import { SpotlightCard } from "~/components/motion/spotlight-card";
import { PillLink } from "~/components/ui/pill-link";
import { env } from "~/env";
import {
  FREE_DAILY_SCANS,
  FREE_HISTORY_DAYS,
  FREE_KITCHEN_DISHES,
  PLANS,
} from "~/lib/billing/constants";

/**
 * Pricing section for the marketing landing page: the Free-vs-Premium columns,
 * with the same numbers the full /pricing page and the app enforce (via the
 * shared billing constants, so they can't drift). Links out to /pricing for the
 * complete comparison table.
 */
function Feature({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-[0.95rem]">
      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-orange-600/12 text-orange-600 dark:text-orange-400">
        <CheckIcon className="size-3" />
      </span>
      <span className="text-foreground">{children}</span>
    </li>
  );
}

export function PricingSection() {
  if (env.CHALLENGE_EDITION === "true") return <ChallengeAccess />;
  return (
    <section
      id="pricing"
      className="relative px-4 py-24 sm:px-6 sm:py-32 lg:px-12"
    >
      <div className="mx-auto max-w-5xl">
        <div className="mx-auto mb-14 flex max-w-2xl flex-col items-center gap-5 text-center sm:mb-20">
          <p className="eyebrow">Pricing</p>
          <SplitText
            as="h2"
            className="text-4xl leading-[1.02] font-medium tracking-[-0.035em] sm:text-6xl"
          >
            Simple,{" "}
            <span className="font-display text-orange-600 dark:text-orange-400">
              honest
            </span>{" "}
            pricing
          </SplitText>
          <p className="text-base text-muted-foreground sm:text-lg">
            Start free with {FREE_DAILY_SCANS} AI scans a day. Go Premium when
            you want unlimited scans, your full history, trends and export.
          </p>
        </div>

        <Reveal className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Free */}
          <div data-reveal>
            <SpotlightCard className="flex h-full flex-col p-7 sm:p-9">
              <h3 className="eyebrow">Free</h3>
              <p className="mt-3 text-sm text-muted-foreground">
                Everything you need to log your day.
              </p>
              <p className="mt-6 flex items-baseline gap-2">
                <span className="text-6xl font-medium tracking-[-0.05em]">
                  $0
                </span>
                <span className="text-sm text-muted-foreground">forever</span>
              </p>
              <ul className="mt-8 flex flex-1 flex-col gap-3.5">
                <Feature>{FREE_DAILY_SCANS} AI scans per day</Feature>
                <Feature>Unlimited manual entry</Feature>
                <Feature>
                  Up to {FREE_KITCHEN_DISHES} saved Kitchen dishes
                </Feature>
                <Feature>
                  Today + last {FREE_HISTORY_DAYS} days of history
                </Feature>
              </ul>
              <PillLink
                href="/signup"
                variant="ghost"
                className="mt-10 w-full justify-between"
              >
                Get started free
              </PillLink>
            </SpotlightCard>
          </div>

          {/* Premium */}
          <div data-reveal className="relative">
            <div
              aria-hidden="true"
              className="absolute -inset-px rounded-[1.8rem] bg-gradient-to-br from-[var(--turmeric)] via-orange-500 to-[var(--chili)] opacity-80"
            />
            <SpotlightCard className="relative flex h-full flex-col p-7 sm:p-9">
              <div className="flex items-center justify-between">
                <h3 className="eyebrow !text-orange-700 dark:!text-orange-400">
                  Premium
                </h3>
                <span className="rounded-full bg-orange-600 px-3 py-1 text-xs font-semibold text-white">
                  Most popular
                </span>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                Unlimited tracking, with the full picture.
              </p>
              <p className="mt-6 flex items-baseline gap-2">
                <span className="text-6xl font-medium tracking-[-0.05em]">
                  {PLANS.annual.priceLabel}
                </span>
                <span className="text-sm text-muted-foreground">
                  {PLANS.annual.period}
                </span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                or {PLANS.monthly.priceLabel}
                {PLANS.monthly.period} · cancel anytime
              </p>
              <ul className="mt-8 flex flex-1 flex-col gap-3.5">
                <Feature>Unlimited AI scans</Feature>
                <Feature>Unlimited saved Kitchen dishes</Feature>
                <Feature>Full history — every day you&apos;ve logged</Feature>
                <Feature>Trends &amp; CSV export</Feature>
              </ul>
              <PillLink href="/signup" className="mt-10 w-full justify-between">
                Get started
              </PillLink>
            </SpotlightCard>
          </div>
        </Reveal>

        <p className="mt-10 text-center text-sm text-muted-foreground">
          <a
            href="/pricing"
            className="font-medium text-foreground underline decoration-orange-500 decoration-2 underline-offset-4 transition-colors hover:text-orange-600"
          >
            See the full plan comparison →
          </a>
        </p>
      </div>
    </section>
  );
}
