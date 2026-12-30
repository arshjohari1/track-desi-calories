import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "~/env";
import type { PlanId } from "./constants";

/**
 * A user's subscription state, read from the profiles billing columns. Those
 * columns are written only by the Stripe webhook (service_role) and pinned
 * against user writes by a trigger — see the billing-columns migration — so this
 * is a trustworthy source for gating.
 */
export type Subscription = {
  /** Billing is off: all features are open, but AI scans keep the daily cap. */
  isFreeLaunch: boolean;
  /** Premium features: full history, Trends, CSV export, unlimited Kitchen. */
  isPremium: boolean;
  /** Unlimited AI scans. False during a payment grace period. */
  unlimitedScans: boolean;
  /** A renewal failed and Stripe is retrying; Premium features end at graceUntil. */
  inGracePeriod: boolean;
  graceUntil: string | null;
  status: string | null;
  plan: PlanId | null;
  currentPeriodEnd: string | null;
  stripeCustomerId: string | null;
  cancelAtPeriodEnd: boolean;
  /** A plan switch scheduled for later, e.g. yearly -> monthly at year end. */
  scheduledPlan: PlanId | null;
  scheduledChangeAt: string | null;
};

const FREE: Subscription = {
  isFreeLaunch: false,
  isPremium: false,
  unlimitedScans: false,
  inGracePeriod: false,
  graceUntil: null,
  status: null,
  plan: null,
  currentPeriodEnd: null,
  stripeCustomerId: null,
  cancelAtPeriodEnd: false,
  scheduledPlan: null,
  scheduledChangeAt: null,
};

/**
 * Fetch a user's subscription. Fails safe to the free tier on any error or
 * missing row so a billing-read hiccup never accidentally unlocks premium.
 */
export async function fetchSubscription(
  supabase: SupabaseClient,
  userId: string,
): Promise<Subscription> {
  if (!userId) return FREE;
  // Access entitlement only: no Stripe subscription is created or modified.
  // Scans stay capped because every one costs money, whoever makes it.
  if (env.CHALLENGE_EDITION === "true") {
    return {
      ...FREE,
      isPremium: true,
      isFreeLaunch: true,
    };
  }

  const { data, error } = await supabase
    .from("profiles")
    .select(
      "is_premium, subscription_status, plan, current_period_end, stripe_customer_id, cancel_at_period_end, grace_until, scheduled_plan, scheduled_change_at",
    )
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) return FREE;

  const pastDue = data.subscription_status === "past_due";
  const graceUntil: string | null = data.grace_until ?? null;
  // Checked at read time, so grace ends on schedule even if no webhook arrives.
  const inGracePeriod =
    Boolean(data.is_premium) &&
    pastDue &&
    graceUntil !== null &&
    new Date(graceUntil).getTime() > Date.now();
  const isPremium = Boolean(data.is_premium) && (!pastDue || inGracePeriod);

  return {
    isFreeLaunch: false,
    isPremium,
    unlimitedScans: isPremium && !pastDue,
    inGracePeriod,
    graceUntil: inGracePeriod ? graceUntil : null,
    status: data.subscription_status ?? null,
    plan: (data.plan as PlanId | null) ?? null,
    currentPeriodEnd: data.current_period_end ?? null,
    stripeCustomerId: data.stripe_customer_id ?? null,
    cancelAtPeriodEnd: Boolean(data.cancel_at_period_end),
    scheduledPlan: (data.scheduled_plan as PlanId | null) ?? null,
    scheduledChangeAt: data.scheduled_change_at ?? null,
  };
}
