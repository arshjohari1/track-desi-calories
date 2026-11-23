import { NextResponse } from "next/server";
import { env } from "~/env";
import { openCheckout } from "~/lib/billing/checkout";
import type { PlanId } from "~/lib/billing/constants";
import { billingOrigin } from "~/lib/billing/origin";
import { fetchSubscription } from "~/lib/billing/subscription";
import { getStripe, priceIdForPlan } from "~/lib/stripe";
import { createClient } from "~/lib/supabase/server";

export const runtime = "nodejs";

/**
 * Start a Stripe Checkout session for a Premium subscription and return its URL
 * for the client to redirect to. Annual is the default (the steered plan).
 * `openCheckout` guarantees one payable session and at most one subscription
 * per user (see src/lib/billing/checkout.ts).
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

  try {
    const outcome = await openCheckout({
      stripe,
      userId: user.id,
      email: user.email,
      plan,
      priceId,
      origin,
    });
    if (outcome.kind === "url") return NextResponse.json({ url: outcome.url });
    if (outcome.kind === "busy") {
      return NextResponse.json(
        {
          error:
            "Checkout is already opening in another tab. Wait a moment, then try again.",
          code: "checkout_in_progress",
        },
        { status: 409 },
      );
    }
    if (outcome.kind === "subscribed") {
      return NextResponse.json(
        {
          error: "Manage your existing subscription in Settings → Billing.",
          code: "already_premium",
        },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: "Finish setting up your profile before upgrading." },
      { status: 400 },
    );
  } catch (err) {
    console.error("[stripe/checkout]", err);
    return NextResponse.json(
      { error: "Couldn't start checkout. Please try again." },
      { status: 500 },
    );
  }
}
