import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { env } from "~/env";
import {
  getStripe,
  planFromSubscription,
  subscriptionPeriodEnd,
} from "~/lib/stripe";
import { createAdminClient } from "~/lib/supabase/admin";

export const runtime = "nodejs";

function grantsPremium(subscription: Stripe.Subscription): boolean {
  const invoice = subscription.latest_invoice;
  if (
    invoice &&
    typeof invoice !== "string" &&
    invoice.billing_reason === "subscription_create"
  ) {
    return subscription.status === "active" && invoice.status === "paid";
  }
  return subscription.status === "active";
}

async function currentSubscription(stripe: Stripe, customerId: string) {
  let latest: Stripe.Subscription | undefined;
  for await (const subscription of stripe.subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 100,
    expand: ["data.latest_invoice"],
  })) {
    if (!planFromSubscription(subscription)) continue;
    if (grantsPremium(subscription)) return subscription;
    latest ??= subscription;
  }
  return latest;
}

async function reconcileSubscription(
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
      if (userId) throw new Error("Stripe customer profile is missing");
      return;
    }

    // Read current Stripe state after the profile revision. A concurrent
    // delivery forces a reread, and an old event can't restore its old snapshot.
    const subscription = await currentSubscription(stripe, customerId);
    if (!subscription) return;
    const active = grantsPremium(subscription);
    if (
      profile.stripe_customer_id &&
      profile.stripe_customer_id !== customerId
    ) {
      // A late cancellation from a different customer must never revoke access.
      if (!active || profile.is_premium) return;
    }

    const { data: updated, error: writeError } = await admin
      .from("profiles")
      .update({
        is_premium: active,
        stripe_customer_id: customerId,
        stripe_subscription_id: subscription.id,
        subscription_status: subscription.status,
        current_period_end: subscriptionPeriodEnd(subscription),
        cancel_at_period_end:
          subscription.cancel_at_period_end || Boolean(subscription.cancel_at),
        plan: planFromSubscription(subscription),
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

export async function POST(req: Request) {
  const stripe = getStripe();
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    return NextResponse.json(
      { error: "Stripe webhook not configured." },
      { status: 503 },
    );
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      await req.text(),
      req.headers.get("stripe-signature") ?? "",
      secret,
    );
  } catch (error) {
    console.error("[stripe/webhook] signature verification failed", error);
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object;
        const customerId =
          typeof session.customer === "string"
            ? session.customer
            : session.customer?.id;
        const userId = session.client_reference_id ?? session.metadata?.userId;
        if (
          session.mode === "subscription" &&
          customerId &&
          userId &&
          session.subscription
        ) {
          await reconcileSubscription(stripe, customerId, userId);
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const subscription = event.data.object;
        if (!planFromSubscription(subscription)) break;
        const customerId =
          typeof subscription.customer === "string"
            ? subscription.customer
            : subscription.customer.id;
        await reconcileSubscription(
          stripe,
          customerId,
          subscription.metadata.userId,
        );
        break;
      }
      case "invoice.paid":
      case "invoice.payment_failed": {
        const invoice = event.data.object;
        const details = invoice.parent?.subscription_details;
        const customerId =
          typeof invoice.customer === "string"
            ? invoice.customer
            : invoice.customer?.id;
        if (details?.subscription && customerId) {
          await reconcileSubscription(
            stripe,
            customerId,
            details.metadata?.userId,
          );
        }
        break;
      }
    }
  } catch (error) {
    console.error("[stripe/webhook] reconciliation failed", error);
    return NextResponse.json(
      { error: "Webhook handler failed." },
      { status: 500 },
    );
  }

  return NextResponse.json({ received: true });
}
