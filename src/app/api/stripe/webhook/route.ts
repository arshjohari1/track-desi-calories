import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { env } from "~/env";
import { reconcileSubscription } from "~/lib/billing/reconcile";
import { getStripe, planFromSubscription } from "~/lib/stripe";

export const runtime = "nodejs";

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
      // Portal plan switches that wait for period end live in a schedule.
      case "subscription_schedule.created":
      case "subscription_schedule.updated":
      case "subscription_schedule.released":
      case "subscription_schedule.canceled":
      case "subscription_schedule.completed": {
        const schedule = event.data.object;
        const customerId =
          typeof schedule.customer === "string"
            ? schedule.customer
            : schedule.customer?.id;
        if (customerId) {
          // Found by customer: schedules don't carry our user id.
          await reconcileSubscription(stripe, customerId, undefined);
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
