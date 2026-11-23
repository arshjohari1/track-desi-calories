import "server-only";

import type Stripe from "stripe";
import {
  planFromPrice,
  planFromSubscription,
  subscriptionPeriodEnd,
} from "~/lib/stripe";
import { createAdminClient } from "~/lib/supabase/admin";
import { PAYMENT_GRACE_DAYS, type PlanId } from "./constants";

/**
 * Write a customer's current Stripe subscription state onto their profile.
 * Shared by the webhook and the checkout return page, and always driven by
 * Stripe's current state — never by an event's snapshot or a URL.
 */

type Access = { premium: boolean; graceUntil: string | null };

/**
 * What a subscription entitles its owner to right now.
 *
 * A failed renewal (`past_due`, while Stripe retries the card) keeps Premium
 * features for PAYMENT_GRACE_DAYS after the renewal invoice; AI scans drop to
 * the free allowance meanwhile (see reserve_scan). A failed first payment never
 * grants anything.
 */
export function subscriptionAccess(
  subscription: Stripe.Subscription,
  now = Date.now(),
): Access {
  const invoice =
    subscription.latest_invoice &&
    typeof subscription.latest_invoice !== "string"
      ? subscription.latest_invoice
      : null;
  if (invoice?.billing_reason === "subscription_create") {
    return {
      premium: subscription.status === "active" && invoice.status === "paid",
      graceUntil: null,
    };
  }
  if (subscription.status === "active") {
    return { premium: true, graceUntil: null };
  }
  if (subscription.status === "past_due" && invoice) {
    const until = (invoice.created + PAYMENT_GRACE_DAYS * 86_400) * 1000;
    return {
      premium: until > now,
      graceUntil: new Date(until).toISOString(),
    };
  }
  return { premium: false, graceUntil: null };
}

const BILLABLE = new Set<Stripe.Subscription.Status>([
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "incomplete",
  "paused",
]);

async function currentSubscription(stripe: Stripe, customerId: string) {
  let granting: Stripe.Subscription | undefined;
  let latest: Stripe.Subscription | undefined;
  const billable: string[] = [];
  for await (const subscription of stripe.subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 100,
    expand: ["data.latest_invoice"],
  })) {
    if (BILLABLE.has(subscription.status)) billable.push(subscription.id);
    if (!planFromSubscription(subscription)) continue;
    if (!granting && subscriptionAccess(subscription).premium)
      granting = subscription;
    latest ??= subscription;
  }
  if (billable.length > 1) {
    // Checkout makes this impossible; only a manual Dashboard/API action can
    // cause it. Alert loudly so it is resolved by hand, never silently billed.
    console.error(
      `[stripe/billing] DUPLICATE_SUBSCRIPTIONS customer=${customerId} subscriptions=${billable.join(",")}`,
    );
  }
  return granting ?? latest;
}

/**
 * A plan switch the Billing Portal has scheduled for later (yearly -> monthly
 * waits for the end of the paid year), or null. Read from the subscription's
 * schedule: the first future phase whose Premium plan differs from today's.
 */
export async function scheduledPlanChange(
  stripe: Stripe,
  subscription: Stripe.Subscription,
  now = Date.now(),
): Promise<{ plan: PlanId; at: string } | null> {
  const ref = subscription.schedule;
  if (!ref || subscription.status === "canceled") return null;
  const schedule = await stripe.subscriptionSchedules.retrieve(
    typeof ref === "string" ? ref : ref.id,
    { expand: ["phases.items.price"] },
  );
  if (schedule.status !== "active" && schedule.status !== "not_started")
    return null;
  const current = planFromSubscription(subscription);
  for (const phase of schedule.phases) {
    if (phase.start_date * 1000 <= now) continue;
    const plan = planFromPrice(phase.items[0]?.price as Stripe.Price);
    if (plan && plan !== current) {
      return { plan, at: new Date(phase.start_date * 1000).toISOString() };
    }
  }
  return null;
}

export async function reconcileSubscription(
  stripe: Stripe,
  customerId: string,
  userId: string | undefined,
) {
  const admin = createAdminClient();
  for (let attempt = 0; attempt < 3; attempt++) {
    const query = admin
      .from("profiles")
      .select("id, stripe_customer_id, billing_revision, is_premium");
    const { data: profile, error: readError } = await (userId
      ? query.eq("id", userId)
      : query.eq("stripe_customer_id", customerId)
    ).maybeSingle();
    if (readError) throw readError;
    if (!profile) {
      // The account was deleted (deletion cancels billing first), so there is
      // nothing to update. Answer 200 so Stripe doesn't retry for days.
      console.warn(
        `[stripe/billing] no profile for customer=${customerId}; skipping`,
      );
      return;
    }

    // Read current Stripe state after the profile revision. A concurrent
    // delivery forces a reread, and an old event can't restore its old snapshot.
    const subscription = await currentSubscription(stripe, customerId);
    if (!subscription) return;
    const access = subscriptionAccess(subscription);
    const scheduled = await scheduledPlanChange(stripe, subscription);
    if (
      profile.stripe_customer_id &&
      profile.stripe_customer_id !== customerId
    ) {
      // A late cancellation from a different customer must never revoke access.
      if (!access.premium || profile.is_premium) return;
    }

    const { data: updated, error: writeError } = await admin
      .from("profiles")
      .update({
        is_premium: access.premium,
        grace_until: access.graceUntil,
        stripe_customer_id: customerId,
        stripe_subscription_id: subscription.id,
        subscription_status: subscription.status,
        current_period_end: subscriptionPeriodEnd(subscription),
        cancel_at_period_end:
          subscription.cancel_at_period_end || Boolean(subscription.cancel_at),
        plan: planFromSubscription(subscription),
        scheduled_plan: scheduled?.plan ?? null,
        scheduled_change_at: scheduled?.at ?? null,
        billing_revision: profile.billing_revision + 1,
      })
      .eq("id", profile.id)
      .eq("billing_revision", profile.billing_revision)
      .select("id")
      .maybeSingle();
    if (writeError) throw writeError;
    if (updated) return;
  }
  throw new Error("Concurrent subscription updates prevented reconciliation");
}
