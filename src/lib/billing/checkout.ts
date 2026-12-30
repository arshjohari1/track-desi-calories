import "server-only";

import { createHash, randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { stripeCustomerExists } from "~/lib/stripe";
import { createAdminClient } from "~/lib/supabase/admin";
import type { PlanId } from "./constants";

/**
 * Opening Premium checkout, built so one user can never complete two
 * subscriptions:
 *
 * 1. A per-user database lease admits one checkout request at a time.
 * 2. Every user has exactly one Stripe customer, created before their first
 *    session, so all of their sessions and subscriptions are visible together.
 * 3. Under the lease, every other open session for that customer is expired
 *    before anything new is offered, so at most one payable session exists.
 * 4. Stripe itself (not the webhook-fed profile) is asked whether a live
 *    subscription already exists, so a delayed webhook can't reopen checkout.
 * 5. A request that loses its lease can't record its session; that session is
 *    expired before its URL ever reaches a browser.
 */

const LEASE_SECONDS = 90;
// Stripe's minimum session lifetime is 30 minutes; a stale tab can't be paid later.
const SESSION_SECONDS = 31 * 60;
// Reuse a recorded session only while it has enough time left to finish paying.
const REUSE_MIN_REMAINING_MS = 10 * 60_000;
// Any of these means the customer already has a subscription in Stripe.
const LIVE_SUBSCRIPTION_STATUSES = new Set<Stripe.Subscription.Status>([
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "incomplete",
  "paused",
]);

export type CheckoutOutcome =
  | { kind: "url"; url: string }
  | { kind: "busy" }
  | { kind: "subscribed" }
  | { kind: "no_profile" };

type Admin = ReturnType<typeof createAdminClient>;

const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");

/** Expire an open session. Returns its final status, whoever finished it. */
async function closeSession(stripe: Stripe, id: string) {
  try {
    return (await stripe.checkout.sessions.expire(id)).status;
  } catch (error) {
    // Already expired, or completed in the same instant: Stripe settles which.
    const status = (await stripe.checkout.sessions.retrieve(id)).status;
    if (status === "open") throw error;
    return status;
  }
}

async function hasLiveSubscription(stripe: Stripe, customer: string) {
  for await (const subscription of stripe.subscriptions.list({
    customer,
    status: "all",
    limit: 100,
  })) {
    if (LIVE_SUBSCRIPTION_STATUSES.has(subscription.status)) return true;
  }
  return false;
}

/** The user's one Stripe customer, created and linked on first checkout. */
async function ensureCustomer(
  stripe: Stripe,
  admin: Admin,
  userId: string,
  email: string | undefined,
): Promise<string | null> {
  const { data: profile, error } = await admin
    .from("profiles")
    .select("stripe_customer_id")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!profile) return null;
  const current: string | null = profile.stripe_customer_id ?? null;
  if (current && (await stripeCustomerExists(stripe, current))) return current;

  const customer = await stripe.customers.create(
    { email, metadata: { userId } },
    { idempotencyKey: `tdc-customer-${digest(`${userId}:${current ?? ""}`)}` },
  );
  const link = admin
    .from("profiles")
    .update({ stripe_customer_id: customer.id })
    .eq("id", userId);
  const { data: linked, error: linkError } = await (current
    ? link.eq("stripe_customer_id", current)
    : link.is("stripe_customer_id", null)
  )
    .select("stripe_customer_id")
    .maybeSingle();
  if (linkError) throw linkError;
  if (linked) return customer.id;
  throw new Error("Stripe customer changed while opening checkout");
}

export async function openCheckout({
  stripe,
  userId,
  email,
  plan,
  priceId,
  origin,
}: {
  stripe: Stripe;
  userId: string;
  email: string | undefined;
  plan: PlanId;
  priceId: string;
  origin: string;
}): Promise<CheckoutOutcome> {
  const admin = createAdminClient();
  const token = randomUUID();
  const { data: claim, error: claimError } = await admin.rpc(
    "claim_checkout_lease",
    { p_user_id: userId, p_token: token, p_seconds: LEASE_SECONDS },
  );
  if (claimError) throw claimError;
  const previous = (
    claim as { session_id: string | null; plan: PlanId | null }[] | null
  )?.[0];
  if (!previous) return { kind: "busy" };

  const finish = async (sessionId: string | null) => {
    const { data, error } = await admin.rpc("finish_checkout_lease", {
      p_user_id: userId,
      p_token: token,
      p_session_id: sessionId,
      p_plan: sessionId ? plan : null,
    });
    if (error) throw error;
    return data === true;
  };

  let released = false;
  try {
    const customer = await ensureCustomer(stripe, admin, userId, email);
    if (!customer) return { kind: "no_profile" };

    // Close every payable session except one this request may hand back.
    let reusable: Stripe.Checkout.Session | undefined;
    for await (const session of stripe.checkout.sessions.list({
      customer,
      status: "open",
      limit: 100,
    })) {
      if (
        !reusable &&
        session.id === previous.session_id &&
        previous.plan === plan &&
        session.url &&
        session.expires_at * 1000 > Date.now() + REUSE_MIN_REMAINING_MS
      ) {
        reusable = session;
      } else {
        await closeSession(stripe, session.id);
      }
    }
    // A recorded session from before this customer was linked isn't listed above.
    if (previous.session_id && previous.session_id !== reusable?.id) {
      await closeSession(stripe, previous.session_id);
    }

    // Checked after closing sessions, so one that was just paid is seen here.
    if (await hasLiveSubscription(stripe, customer)) {
      if (reusable) await closeSession(stripe, reusable.id);
      return { kind: "subscribed" };
    }
    if (reusable?.url) return { kind: "url", url: reusable.url };

    const session = await stripe.checkout.sessions.create(
      {
        mode: "subscription",
        managed_payments: { enabled: true },
        customer,
        line_items: [{ price: priceId, quantity: 1 }],
        success_url: `${origin}/dashboard?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/pricing?checkout=canceled`,
        client_reference_id: userId,
        metadata: { userId, plan },
        subscription_data: { metadata: { userId, plan } },
        allow_promotion_codes: true,
        expires_at: Math.floor(Date.now() / 1000) + SESSION_SECONDS,
      },
      // Hash the lease so network retries reuse this one request's session.
      { idempotencyKey: `tdc-checkout-${digest(token)}` },
    );
    released = true;
    let recorded = false;
    try {
      recorded = Boolean(session.url) && (await finish(session.id));
    } finally {
      // Lost the lease (or couldn't record): never offer this session.
      if (!recorded) await closeSession(stripe, session.id);
    }
    return recorded && session.url
      ? { kind: "url", url: session.url }
      : { kind: "busy" };
  } finally {
    if (!released) {
      try {
        await finish(null);
      } catch (error) {
        console.error("[stripe/checkout] lease release", error);
      }
    }
  }
}
