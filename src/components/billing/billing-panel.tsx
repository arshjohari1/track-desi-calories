import Link from "next/link";
import type { BillingInfo } from "~/app/(dashboard)/settings/settings-client";
import {
  PLANS,
  PREMIUM_FAIR_USE_SCANS_PER_MONTH,
} from "~/lib/billing/constants";
import {
  HistoryAllowance,
  KitchenAllowance,
  ScanAllowance,
} from "./plan-usage";
import { ManageBillingButton } from "./upgrade-button";

export function BillingPanel({ billing }: { billing: BillingInfo }) {
  if (billing.isChallengeEdition)
    return (
      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="text-xl font-semibold tracking-tight">
          Challenge edition
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          All features are free during Congressional App Challenge judging. No
          subscription or payment details needed.
        </p>
        <p className="mt-4 text-sm leading-relaxed">
          Unlimited meal and label scans, saved Kitchen dishes, full meal
          history, trends, and CSV export are included.
        </p>
      </section>
    );
  const needsPayment =
    billing.status === "past_due" || billing.status === "unpaid";
  const periodEnd = billing.currentPeriodEnd
    ? new Intl.DateTimeFormat("en-US", {
        timeZone: billing.timeZone,
        year: "numeric",
        month: "long",
        day: "numeric",
      }).format(new Date(billing.currentPeriodEnd))
    : null;
  const title = needsPayment
    ? "Your payment needs attention"
    : billing.isPremium
      ? "More room for your routine"
      : "Everyday tracking, on your terms";
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Your membership
          </p>
          <span className="rounded-full border border-border bg-muted/50 px-3 py-1 text-xs font-semibold">
            {billing.isPremium ? "Premium" : "Free"}
          </span>
        </div>
        <h2 className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {needsPayment
            ? "Update your payment method in Stripe to restore Premium. Manual entry, your Free scans, and Kitchen re-logs remain available."
            : billing.isPremium
              ? "Your full meal history, Trends, CSV export, and unlimited saved dishes are included."
              : "Keep logging meals for free. Upgrade when you'd like more scans, more saved dishes, and your complete food history."}
        </p>
        {billing.isPremium && (
          <div className="mt-5 rounded-xl border border-border bg-muted/30 p-4">
            <p className="text-sm font-semibold">
              {billing.plan
                ? `${billing.plan === "annual" ? "Yearly" : "Monthly"} · ${PLANS[billing.plan].priceLabel}${PLANS[billing.plan].period}`
                : "Premium access"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {billing.cancelAtPeriodEnd
                ? `Renewal is canceled.${periodEnd ? ` Premium stays active until ${periodEnd}.` : " Premium stays active through the paid period."}`
                : periodEnd
                  ? `Next renewal: ${periodEnd}.`
                  : "Your Premium features are active."}
            </p>
            {billing.cancelAtPeriodEnd && (
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Your meals and saved dishes stay saved when you return to Free.
                Existing dishes can still be re-logged.
              </p>
            )}
          </div>
        )}
        {billing.status === "canceled" && !billing.isPremium && (
          <p className="mt-4 text-sm text-muted-foreground">
            Your subscription has ended. Your account and saved meals are still
            here.
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          {billing.hasBillingAccount && (
            <ManageBillingButton className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border px-5 py-3 text-sm font-semibold transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60">
              {needsPayment ? "Update payment method" : "Manage subscription"}
            </ManageBillingButton>
          )}
          {!billing.isPremium && !needsPayment && (
            <Link
              href="/pricing"
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Compare plans · from {PLANS.annual.priceLabel}/year
            </Link>
          )}
        </div>
        {billing.hasBillingAccount && (
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Stripe handles payment methods, invoices, and subscription changes
            securely.
          </p>
        )}
      </section>
      {!billing.isPremium && (
        <section aria-label="Your Free plan usage" className="space-y-3">
          <h3 className="px-1 text-sm font-semibold">Included with Free</h3>
          {billing.scanUsage && <ScanAllowance usage={billing.scanUsage} />}
          <KitchenAllowance count={billing.kitchenCount} />
          <HistoryAllowance />
        </section>
      )}
      {billing.isPremium && (
        <p className="px-1 text-xs leading-relaxed text-muted-foreground">
          No daily scan cap. After {PREMIUM_FAIR_USE_SCANS_PER_MONTH} scans in a
          rolling 30-day window, scans are spaced 15 minutes apart. Manual entry
          and Kitchen re-logs are always available.
        </p>
      )}
    </div>
  );
}
