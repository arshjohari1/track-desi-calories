import "server-only";

import Stripe from "stripe";
import { env } from "~/env";
import type { PlanId } from "~/lib/billing/constants";

/**
 * Lazily-built Stripe client. Returns null when STRIPE_SECRET_KEY isn't set, so
 * the app runs (and the rest of billing is testable) before Stripe is wired up.
 * The API version is the one pinned by the installed SDK — don't override it.
 */
let cached: Stripe | null = null;

export function getStripe(): Stripe | null {
  if (!env.STRIPE_SECRET_KEY) return null;
  if (!cached) {
    cached = new Stripe(env.STRIPE_SECRET_KEY, {
      appInfo: { name: "track-desi-calories" },
    });
  }
  return cached;
}

/** The configured Stripe Price id for a plan, or null if not set. */
export function priceIdForPlan(plan: PlanId): string | null {
  return plan === "monthly"
    ? (env.STRIPE_PRICE_MONTHLY ?? null)
    : (env.STRIPE_PRICE_ANNUAL ?? null);
}

/**
 * The subscription's period end, resilient to Stripe API versions: the Basil
 * API (SDK v18+) moved current_period_end onto subscription items, but older
 * versions keep it on the subscription. Try the item first, then the top level.
 */
export function subscriptionPeriodEnd(sub: Stripe.Subscription): string | null {
  const item = sub.items?.data?.[0] as
    | { current_period_end?: number }
    | undefined;
  const ts =
    item?.current_period_end ??
    (sub as unknown as { current_period_end?: number }).current_period_end;
  return typeof ts === "number" ? new Date(ts * 1000).toISOString() : null;
}

/**
 * The Premium plan a subscription is on, or null if it isn't Premium.
 *
 * Premium is identified by its product (STRIPE_PREMIUM_PRODUCT), and the plan
 * by the billing interval, so a replaced or grandfathered price still maps to
 * the right plan — and its cancellation is never ignored. The configured price
 * ids are accepted as a fallback for environments without the product id.
 */
export function planFromSubscription(sub: Stripe.Subscription): PlanId | null {
  return planFromPrice(sub.items?.data?.[0]?.price);
}

/** The Premium plan a price belongs to, or null. See planFromSubscription. */
export function planFromPrice(
  price: Stripe.Price | string | null | undefined,
): PlanId | null {
  if (!price || typeof price === "string") return null;
  const product =
    typeof price.product === "string" ? price.product : price.product?.id;
  const premium =
    (Boolean(env.STRIPE_PREMIUM_PRODUCT) &&
      product === env.STRIPE_PREMIUM_PRODUCT) ||
    price.id === priceIdForPlan("monthly") ||
    price.id === priceIdForPlan("annual");
  if (!premium) return null;
  if (price.recurring?.interval === "year") return "annual";
  if (price.recurring?.interval === "month") return "monthly";
  return null;
}

export async function stripeCustomerExists(
  stripe: Stripe,
  customerId: string,
): Promise<boolean> {
  try {
    return !(await stripe.customers.retrieve(customerId)).deleted;
  } catch (error) {
    if (
      error instanceof Stripe.errors.StripeInvalidRequestError &&
      error.code === "resource_missing"
    ) {
      return false;
    }
    throw error;
  }
}
