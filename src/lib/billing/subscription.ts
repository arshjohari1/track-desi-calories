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
  isChallengeEdition: boolean;
  isPremium: boolean;
  status: string | null;
  plan: PlanId | null;
  currentPeriodEnd: string | null;
  stripeCustomerId: string | null;
  cancelAtPeriodEnd: boolean;
};

const FREE: Subscription = {
  isChallengeEdition: false,
  isPremium: false,
  status: null,
  plan: null,
  currentPeriodEnd: null,
  stripeCustomerId: null,
  cancelAtPeriodEnd: false,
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
  if (env.CHALLENGE_EDITION === "true") {
    return { ...FREE, isPremium: true, isChallengeEdition: true };
  }

  const { data, error } = await supabase
    .from("profiles")
    .select(
      "is_premium, subscription_status, plan, current_period_end, stripe_customer_id, cancel_at_period_end",
    )
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) return FREE;

  return {
    isChallengeEdition: false,
    isPremium: Boolean(data.is_premium),
    status: data.subscription_status ?? null,
    plan: (data.plan as PlanId | null) ?? null,
    currentPeriodEnd: data.current_period_end ?? null,
    stripeCustomerId: data.stripe_customer_id ?? null,
    cancelAtPeriodEnd: Boolean(data.cancel_at_period_end),
  };
}
