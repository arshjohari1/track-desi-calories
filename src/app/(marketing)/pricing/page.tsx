import type { Metadata } from "next";
import Link from "next/link";
import { PlanPicker } from "~/components/billing/plan-picker";
import { ChallengeAccess } from "~/components/challenge-access";
import { CheckIcon } from "~/components/dashboard/icons";
import { env } from "~/env";
import {
  FREE_DAILY_SCANS,
  FREE_HISTORY_DAYS,
  FREE_KITCHEN_DISHES,
  PLANS,
  PREMIUM_FAIR_USE_SCANS_PER_MONTH,
} from "~/lib/billing/constants";
import { fetchSubscription } from "~/lib/billing/subscription";
import { createClient } from "~/lib/supabase/server";
import { cn } from "~/lib/utils";

export const metadata: Metadata = {
  title:
    env.CHALLENGE_EDITION === "true"
      ? "Challenge edition · TrackDesiCalories"
      : "Pricing · TrackDesiCalories",
  description:
    env.CHALLENGE_EDITION === "true"
      ? "Explore every feature free during Congressional App Challenge judging. No payment required."
      : "Start free with 2 AI scans a day. Go Premium for unlimited scans, full history, trends and export — $10/mo or $70/yr.",
};

type Row = { label: string; free: string; premium: string };

const FEATURES: Row[] = [
  {
    label: "AI meal & label scans",
    free: `${FREE_DAILY_SCANS} per day`,
    premium: "Unlimited*",
  },
  {
    label: "Kitchen — saved dishes",
    free: `Up to ${FREE_KITCHEN_DISHES}`,
    premium: "Unlimited",
  },
  { label: "Manual entry", free: "Unlimited", premium: "Unlimited" },
  {
    label: "Daily dashboard & recent history",
    free: `${FREE_HISTORY_DAYS} days, including today`,
    premium: "Full history",
  },
  { label: "Trends & data export", free: "—", premium: "Included" },
];

/** A single plan's bullet list on its card. */
function Bullet({ children, on }: { children: React.ReactNode; on: boolean }) {
  return (
    <li className="flex items-start gap-2.5 text-sm">
      {on ? (
        <CheckIcon className="mt-0.5 size-4 shrink-0 text-orange-600" />
      ) : (
        <span className="mt-0.5 size-4 shrink-0 text-center text-muted-foreground">
          —
        </span>
      )}
      <span className={on ? "text-foreground" : "text-muted-foreground"}>
        {children}
      </span>
    </li>
  );
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  if (env.CHALLENGE_EDITION === "true") {
    return (
      <main>
        <h1 className="sr-only">Challenge edition access</h1>
        <ChallengeAccess />
      </main>
    );
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const subscription = user ? await fetchSubscription(supabase, user.id) : null;
  const isPremium = subscription?.isPremium ?? false;
  const needsPayment =
    subscription?.status === "past_due" || subscription?.status === "unpaid";
  const canceled = (await searchParams).checkout === "canceled";

  return (
    <div className="bg-background">
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-20">
        {canceled && (
          <div
            role="status"
            className="mx-auto mb-8 max-w-4xl rounded-xl border border-border bg-muted/40 px-5 py-4 text-sm"
          >
            Checkout closed. You can choose a plan whenever you&apos;re ready.{" "}
            <Link
              href="/dashboard"
              className="font-semibold underline underline-offset-4"
            >
              Back to tracking
            </Link>
          </div>
        )}
        {/* Header */}
        <div className="mx-auto max-w-2xl text-center">
          <span className="eyebrow">Plans for your everyday meals</span>
          <h1 className="mt-5 text-5xl leading-[1] font-medium tracking-[-0.045em] text-balance sm:text-7xl">
            Start with your plate.
            <br />
            <span className="font-display text-orange-600 dark:text-orange-400">
              Grow at your pace.
            </span>
          </h1>
          <p className="mt-5 text-base leading-relaxed text-pretty text-muted-foreground sm:text-lg">
            Everyday tracking is free. Premium gives you more room to scan, save
            your regular dishes, and see the bigger picture.
          </p>
        </div>

        {/* Plan cards */}
        <div className="mx-auto mt-12 grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
          {/* Free */}
          <div className="flex flex-col rounded-3xl border border-border bg-card p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-tight">Free</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Everything you need to log your day.
            </p>
            <p className="mt-5 flex items-baseline gap-1">
              <span className="text-5xl font-semibold tracking-tighter">
                $0
              </span>
              <span className="text-sm text-muted-foreground">forever</span>
            </p>
            {user ? (
              <Link
                href="/dashboard"
                className="mt-6 flex min-h-12 items-center justify-center rounded-xl border border-border px-4 py-3 text-sm font-semibold transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Go to dashboard
              </Link>
            ) : (
              <Link
                href="/signup"
                className="mt-6 flex min-h-12 items-center justify-center rounded-xl border border-border px-4 py-3 text-sm font-semibold transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Get started free
              </Link>
            )}
            <ul className="mt-6 flex flex-col gap-3">
              <Bullet on>{FREE_DAILY_SCANS} AI scans per day</Bullet>
              <Bullet on>Unlimited manual entry</Bullet>
              <Bullet on>
                Up to {FREE_KITCHEN_DISHES} saved Kitchen dishes
              </Bullet>
              <Bullet on>
                {FREE_HISTORY_DAYS} days of history, including today
              </Bullet>
              <Bullet on={false}>Trends & data export</Bullet>
            </ul>
          </div>

          {/* Premium */}
          <div className="relative flex flex-col rounded-3xl border-2 border-primary bg-card p-6 sm:p-8">
            <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
              More room for your routine
            </span>
            <h2 className="text-xl font-semibold tracking-tight">Premium</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              More scans. Your whole food story.
            </p>
            {/* CTA depends on auth + current plan */}
            <div className="mt-6">
              {isPremium ? (
                <div className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-muted px-4 py-3 text-sm font-semibold">
                  <CheckIcon className="size-4" />
                  You&apos;re on Premium
                </div>
              ) : needsPayment ? (
                <Link
                  href="/settings?tab=billing"
                  className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground"
                >
                  Update payment method
                </Link>
              ) : user ? (
                <PlanPicker />
              ) : (
                <>
                  <p className="mb-2 text-5xl font-semibold tracking-tighter">
                    {PLANS.annual.priceLabel}
                    <span className="text-base font-normal tracking-normal text-muted-foreground">
                      /year
                    </span>
                  </p>
                  <p className="mb-5 text-sm text-muted-foreground">
                    or {PLANS.monthly.priceLabel}/month. No free trial. Cancel
                    future renewals anytime.
                  </p>
                  <Link
                    href="/signup"
                    className="flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                  >
                    Get started
                  </Link>
                </>
              )}
            </div>

            <ul className="mt-6 flex flex-col gap-3">
              <Bullet on>No daily AI scan cap*</Bullet>
              <Bullet on>Unlimited manual entry</Bullet>
              <Bullet on>Unlimited saved Kitchen dishes</Bullet>
              <Bullet on>Full history — every day you&apos;ve logged</Bullet>
              <Bullet on>Trends & CSV export</Bullet>
            </ul>
          </div>
        </div>

        {/* Detailed comparison */}
        <div className="mx-auto mt-16 max-w-4xl">
          <h2 className="text-center text-2xl font-bold tracking-tight">
            Compare plans
          </h2>
          <div className="mt-6 overflow-hidden rounded-2xl border border-border">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="bg-muted/40 px-4 py-3 text-left font-semibold text-muted-foreground sm:px-6">
                    Feature
                  </th>
                  <th className="bg-muted/40 px-4 py-3 text-center font-semibold text-muted-foreground sm:px-6">
                    Free
                  </th>
                  <th className="bg-orange-50 px-4 py-3 text-center font-semibold text-orange-700 sm:px-6 dark:bg-orange-950/20 dark:text-orange-400">
                    Premium
                  </th>
                </tr>
              </thead>
              <tbody>
                {FEATURES.map((row, i) => (
                  <tr
                    key={row.label}
                    className={cn(
                      i < FEATURES.length - 1 && "border-b border-border",
                    )}
                  >
                    <td className="px-4 py-3.5 font-medium sm:px-6">
                      {row.label}
                    </td>
                    <td className="px-4 py-3.5 text-center text-muted-foreground sm:px-6">
                      {row.free}
                    </td>
                    <td className="bg-orange-50/40 px-4 py-3.5 text-center font-medium sm:px-6 dark:bg-orange-950/10">
                      {row.premium}
                    </td>
                  </tr>
                ))}
                <tr className="border-t border-border">
                  <td className="px-4 py-3.5 font-medium sm:px-6">Price</td>
                  <td className="px-4 py-3.5 text-center text-muted-foreground sm:px-6">
                    Free
                  </td>
                  <td className="bg-orange-50/40 px-4 py-3.5 text-center font-semibold sm:px-6 dark:bg-orange-950/10">
                    {PLANS.monthly.priceLabel}/mo · {PLANS.annual.priceLabel}/yr
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mx-auto mt-4 max-w-2xl text-center text-xs text-muted-foreground">
            *After {PREMIUM_FAIR_USE_SCANS_PER_MONTH} scans in a rolling 30-day
            window, Premium scans are spaced 15 minutes apart. Manual entry and
            Kitchen re-logs are always available.
          </p>
        </div>
      </section>
    </div>
  );
}
