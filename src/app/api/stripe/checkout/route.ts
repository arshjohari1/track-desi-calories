import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { env } from "~/env";
import type { PlanId } from "~/lib/billing/constants";
import { billingOrigin } from "~/lib/billing/origin";
import { fetchSubscription } from "~/lib/billing/subscription";
import { getStripe, priceIdForPlan, stripeCustomerExists } from "~/lib/stripe";
import { createClient } from "~/lib/supabase/server";

export const runtime = "nodejs";

/**
 * Start a Stripe Checkout session for a Premium subscription and return its URL
 * for the client to redirect to. Annual is the default (the steered plan).
 *
 * Until Stripe is configured (secret key + price ids), this returns 503 with a
 * "not_configured" code so the UI can show "launching soon" instead of failing.
 */
export async function POST(req: Request) {
  if (env.CHALLENGE_EDITION === "true") {
    return NextResponse.json(
      {
        error:
          "All features are free in the Challenge edition. No payment is needed.",
        code: "challenge_edition",
      },
      { status: 403 },
    );
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let plan: PlanId = "annual";
  try {
    const body = (await req.json()) as { plan?: string };
    if (
      body?.plan !== undefined &&
      body.plan !== "monthly" &&
      body.plan !== "annual"
    ) {
      return NextResponse.json(
        { error: "Choose the monthly or annual plan." },
        { status: 400 },
      );
    }
    plan = body?.plan === "monthly" ? "monthly" : "annual";
  } catch {
    return NextResponse.json(
      { error: "Invalid checkout request." },
      { status: 400 },
    );
  }

  const stripe = getStripe();
  const priceId = priceIdForPlan(plan);
  if (
    !stripe ||
    !priceId ||
    !env.STRIPE_WEBHOOK_SECRET ||
    !env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return NextResponse.json(
      {
        error: "Premium isn't available just yet — check back soon.",
        code: "not_configured",
      },
      { status: 503 },
    );
  }

  const subscription = await fetchSubscription(supabase, user.id);
  if (
    subscription.isPremium ||
    subscription.status === "past_due" ||
    subscription.status === "unpaid"
  ) {
    return NextResponse.json(
      {
        error: "Manage your existing subscription in Settings → Billing.",
        code: "already_premium",
      },
      { status: 400 },
    );
  }

  const origin = billingOrigin(req);
  if (!origin)
    return NextResponse.json(
      { error: "Please open checkout from this app." },
      { status: 403 },
    );

  const params: Stripe.Checkout.SessionCreateParams = {
    mode: "subscription",
    managed_payments: { enabled: true },
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${origin}/dashboard?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/pricing?checkout=canceled`,
    client_reference_id: user.id,
    metadata: { userId: user.id, plan },
    subscription_data: { metadata: { userId: user.id, plan } },
    allow_promotion_codes: true,
  };

  // Reuse the existing Stripe customer if we have one; otherwise seed the email.
  try {
    if (
      subscription.stripeCustomerId &&
      (await stripeCustomerExists(stripe, subscription.stripeCustomerId))
    ) {
      params.customer = subscription.stripeCustomerId;
    } else if (user.email) {
      params.customer_email = user.email;
    }
    // Network retries and repeated clicks for this plan reuse one session.
    // Hash internal identity instead of putting it in the Stripe request key.
    const key = createHash("sha256")
      .update(
        `${user.id}:${Math.floor(Date.now() / 300_000)}:${JSON.stringify(params)}`,
      )
      .digest("hex");
    const session = await stripe.checkout.sessions.create(params, {
      idempotencyKey: `tdc-checkout-${key}`,
    });
    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("[stripe/checkout]", err);
    return NextResponse.json(
      { error: "Couldn't start checkout. Please try again." },
      { status: 500 },
    );
  }
}
