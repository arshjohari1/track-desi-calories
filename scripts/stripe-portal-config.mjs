import assert from "node:assert/strict";
import Stripe from "stripe";

// Configure the default Stripe Billing Portal for TrackDesiCalories' plan rules.
// Test mode only (run through `pnpm commercial:portal`); live mode is set by
// hand in the Dashboard — see docs/commercial-launch-review.md.
//
// - Monthly -> annual: switches now and invoices the difference immediately
//   (the unused part of the month is credited against the year).
// - Annual -> monthly: no refund; the change is scheduled for the end of the
//   paid year, so the subscriber keeps what they paid for.
// - Cancel: at the end of the paid period. Payment method and invoices: on.
// - Quantity is fixed at one.
const env = process.env;
assert.match(env.STRIPE_SECRET_KEY ?? "", /^(sk|rk)_test_/, "test mode only");
const stripe = new Stripe(env.STRIPE_SECRET_KEY);

const prices = await Promise.all(
  [env.STRIPE_PRICE_MONTHLY, env.STRIPE_PRICE_ANNUAL].map((id) =>
    stripe.prices.retrieve(id),
  ),
);
const product = env.STRIPE_PREMIUM_PRODUCT;
assert.ok(product, "Set STRIPE_PREMIUM_PRODUCT");
for (const price of prices) {
  assert.equal(price.livemode, false);
  assert.equal(price.product, product, `${price.id} isn't the Premium product`);
}

const configs = await stripe.billingPortal.configurations.list({
  is_default: true,
  limit: 1,
});
const current = configs.data[0];
assert.ok(current, "No default Billing Portal configuration in test mode");
console.log(
  "Previous settings:",
  JSON.stringify({
    id: current.id,
    subscription_update: current.features.subscription_update,
    subscription_cancel: current.features.subscription_cancel,
  }),
);

await stripe.billingPortal.configurations.update(current.id, {
  features: {
    subscription_update: {
      enabled: true,
      default_allowed_updates: ["price"],
      products: [
        {
          product,
          prices: prices.map((price) => price.id),
          // One Premium seat per account: never let quantity be changed.
          adjustable_quantity: { enabled: false },
        },
      ],
      proration_behavior: "always_invoice",
      schedule_at_period_end: {
        conditions: [
          { type: "decreasing_item_amount" },
          { type: "shortening_interval" },
        ],
      },
    },
    subscription_cancel: { enabled: true, mode: "at_period_end" },
    payment_method_update: { enabled: true },
    invoice_history: { enabled: true },
  },
});
const updated = await stripe.billingPortal.configurations.retrieve(current.id, {
  expand: ["features.subscription_update.products"],
});
const update = updated.features.subscription_update;
assert.equal(update.products[0].adjustable_quantity.enabled, false);
console.log(
  "Applied:",
  JSON.stringify({
    id: updated.id,
    enabled: update.enabled,
    proration_behavior: update.proration_behavior,
    schedule_at_period_end: update.schedule_at_period_end,
    products: update.products,
    cancel: updated.features.subscription_cancel.mode,
  }),
);
