"use client";

import Link from "next/link";
import { useState } from "react";
import { PLANS, type PlanId } from "~/lib/billing/constants";
import { cn } from "~/lib/utils";
import { UpgradeButton } from "./upgrade-button";

export function PlanPicker() {
  const [plan, setPlan] = useState<PlanId>("annual");
  const [busy, setBusy] = useState(false);
  const selected = PLANS[plan];
  return (
    <div>
      <fieldset disabled={busy} className="grid grid-cols-2 gap-2">
        <legend className="mb-2 text-sm font-medium">Billing period</legend>
        {(["annual", "monthly"] as const).map((value) => (
          <label
            key={value}
            className={cn(
              "relative cursor-pointer rounded-xl border p-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
              plan === value ? "border-primary bg-muted/50" : "border-border",
              busy && "cursor-wait opacity-60",
            )}
          >
            <input
              type="radio"
              name="billing-period"
              value={value}
              checked={plan === value}
              onChange={() => setPlan(value)}
              className="sr-only"
            />
            <span className="block text-sm font-semibold">
              {value === "annual" ? "Yearly" : "Monthly"}
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">
              {PLANS[value].priceLabel}
              {PLANS[value].period}
            </span>
          </label>
        ))}
      </fieldset>
      <div aria-live="polite" className="mt-5">
        <p className="flex items-baseline gap-1">
          <span className="text-5xl font-semibold tracking-tighter tabular-nums">
            {selected.priceLabel}
          </span>
          <span className="text-muted-foreground">{selected.period}</span>
        </p>
        <p className="mt-2 min-h-10 text-sm leading-relaxed text-muted-foreground">
          {plan === "annual"
            ? `Save $${PLANS.monthly.price * 12 - PLANS.annual.price} each year compared with monthly billing.`
            : "Billed monthly. Choose yearly to save $50 per year."}{" "}
          Cancel future renewals anytime.
        </p>
      </div>
      <div className="mt-5">
        <UpgradeButton
          plan={plan}
          onBusyChange={setBusy}
          className="flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-wait disabled:opacity-60"
          loadingLabel="Opening secure checkout…"
        >
          Get Premium — {selected.priceLabel}
          {plan === "annual" ? "/year" : "/month"}
        </UpgradeButton>
      </div>
      <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">
        Secure checkout with Stripe. Any applicable tax is shown before payment.
        By subscribing, you agree to our{" "}
        <Link href="/terms" className="underline underline-offset-4">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/refunds" className="underline underline-offset-4">
          Refund &amp; Cancellation Policy
        </Link>
        .
      </p>
    </div>
  );
}
