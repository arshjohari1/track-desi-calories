import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import { sourceLoader } from "./lib/load-source.mjs";

const env = { ...process.env };
assert.equal(
  new URL(env.NEXT_PUBLIC_SUPABASE_URL).origin,
  "http://127.0.0.1:55321",
);
assert.match(env.STRIPE_SECRET_KEY ?? "", /^(sk|rk)_test_/);
assert.equal(env.CHALLENGE_EDITION, "false");
const stripe = new Stripe(env.STRIPE_SECRET_KEY);
// Never change endpoint configuration or broadcast test events to a hosted app.
for await (const endpoint of stripe.webhookEndpoints.list({ limit: 100 })) {
  assert.equal(
    endpoint.status,
    "disabled",
    "Disable or isolate hosted test webhook endpoints before this rehearsal.",
  );
}
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  options,
);
let activeClient;
const users = [];
const clocks = [];
const sessions = [];
const load = sourceLoader({
  "~/env": { env },
  "~/lib/supabase/server": { createClient: async () => activeClient },
  "~/lib/supabase/admin": { createAdminClient: () => admin },
});
const checkout = load("src/app/api/stripe/checkout/route.ts");
const portal = load("src/app/api/stripe/portal/route.ts");
const { fetchSubscription } = load("src/lib/billing/subscription.ts");

function check(result) {
  assert.equal(result.error, null, result.error?.message);
  return result.data;
}
async function deliver(type, object) {
  // Replay a real sandbox resource through the running localhost webhook.
  // The synthetic envelope is signed with this local listener's own secret.
  const payload = JSON.stringify({
    id: `evt_local_${randomUUID()}`,
    object: "event",
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    type,
    data: { object },
  });
  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: env.STRIPE_WEBHOOK_SECRET,
  });
  const response = await fetch("http://127.0.0.1:3100/api/stripe/webhook", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Stripe-Signature": signature,
    },
    body: payload,
    signal: AbortSignal.timeout(30000),
  });
  assert.equal(response.status, 200, await response.text());
}
async function advance(clock, timestamp) {
  await stripe.testHelpers.testClocks.advance(clock, {
    frozen_time: timestamp,
  });
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    const current = await stripe.testHelpers.testClocks.retrieve(clock);
    if (current.status === "ready") return;
    assert.notEqual(current.status, "internal_failure");
    await setTimeout(2000);
  }
  throw new Error("Stripe test clock did not finish advancing.");
}
async function renew(clock, subscription) {
  const end = subscription.items.data[0].current_period_end;
  await advance(clock, end + 1);
  await advance(clock, end + 7201);
  return stripe.subscriptions.retrieve(subscription.id, {
    expand: ["latest_invoice"],
  });
}

try {
  for (const plan of ["monthly", "annual"]) {
    const priceId =
      plan === "monthly" ? env.STRIPE_PRICE_MONTHLY : env.STRIPE_PRICE_ANNUAL;
    const price = await stripe.prices.retrieve(priceId);
    assert.equal(price.livemode, false);
    assert.equal(price.active, true);
    assert.equal(price.currency, "usd");
    assert.equal(price.unit_amount, plan === "monthly" ? 1000 : 7000);
    assert.equal(
      price.recurring.interval,
      plan === "monthly" ? "month" : "year",
    );
    const email = `stripe-local-${randomUUID()}@example.com`;
    const password = randomUUID();
    const { user } = check(
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      }),
    );
    users.push(user.id);
    activeClient = createClient(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      options,
    );
    check(await activeClient.auth.signInWithPassword({ email, password }));
    check(
      await activeClient.from("profiles").insert({
        id: user.id,
        goal: "maintain",
        sex: "female",
        age: 25,
        height_cm: 165,
        weight_kg: 60,
        activity_level: "moderate",
        onboarding_completed: true,
      }),
    );
    const request = () =>
      new Request("http://127.0.0.1:3100/api/stripe/checkout", {
        method: "POST",
        body: JSON.stringify({ plan }),
        headers: { "Content-Type": "application/json" },
      });
    const response = await checkout.POST(request());
    const body = await response.json();
    assert.equal(response.status, 200, body.error);
    const sessionId = new URL(body.url).pathname.split("/").at(-1);
    sessions.push(sessionId);
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    assert.equal(session.livemode, false);
    assert.equal(session.client_reference_id, user.id);
    assert.equal(session.managed_payments.enabled, true);
    assert.equal(
      session.success_url,
      "http://127.0.0.1:3100/dashboard?checkout=success&session_id={CHECKOUT_SESSION_ID}",
    );
    assert.equal(
      session.cancel_url,
      "http://127.0.0.1:3100/pricing?checkout=canceled",
    );
    const lines = await stripe.checkout.sessions.listLineItems(sessionId);
    assert.equal(lines.data[0].price.id, priceId);
    await stripe.checkout.sessions.expire(sessionId);
    console.log(
      `PASS ${plan}: real Managed Payments Checkout session uses the correct test price and local return URL`,
    );

    const clock = await stripe.testHelpers.testClocks.create({
      frozen_time: Math.floor(Date.now() / 1000),
      name: `TDC localhost ${plan}`,
    });
    clocks.push(clock.id);
    const customer = await stripe.customers.create({
      email,
      test_clock: clock.id,
      metadata: { userId: user.id, tdc_local_rehearsal: "true" },
    });
    const card = await stripe.paymentMethods.attach("pm_card_visa", {
      customer: customer.id,
    });
    let sub = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ price: priceId }],
      default_payment_method: card.id,
      metadata: { userId: user.id },
      payment_behavior: "error_if_incomplete",
      expand: ["latest_invoice"],
    });
    assert.equal(sub.status, "active");
    assert.equal(sub.trial_end, null);
    assert.equal(sub.latest_invoice.status, "paid");
    await deliver("customer.subscription.created", sub);
    let access = await fetchSubscription(activeClient, user.id);
    assert.equal(access.isPremium, true);
    assert.equal(access.plan, plan);
    const billing = await portal.POST(
      new Request("http://127.0.0.1:3100/api/stripe/portal", {
        method: "POST",
      }),
    );
    assert.equal(billing.status, 200, await billing.text());
    assert.equal((await checkout.POST(request())).status, 400);
    console.log(
      `PASS ${plan}: paid test subscription unlocks Premium, opens Billing Portal, and blocks another checkout`,
    );

    sub = await renew(clock.id, sub);
    assert.equal(sub.latest_invoice.billing_reason, "subscription_cycle");
    assert.equal(sub.latest_invoice.status, "paid");
    await deliver("invoice.paid", sub.latest_invoice);
    assert.equal(
      (await fetchSubscription(activeClient, user.id)).isPremium,
      true,
    );
    console.log(
      `PASS ${plan}: test-clock renewal is paid and Premium stays active`,
    );

    if (plan === "monthly") {
      const declined = await stripe.paymentMethods.attach(
        "pm_card_chargeCustomerFail",
        { customer: customer.id },
      );
      sub = await stripe.subscriptions.update(sub.id, {
        default_payment_method: declined.id,
      });
      sub = await renew(clock.id, sub);
      assert.equal(sub.status, "past_due");
      await deliver("invoice.payment_failed", sub.latest_invoice);
      assert.equal(
        (await fetchSubscription(activeClient, user.id)).isPremium,
        false,
      );
      await stripe.subscriptions.update(sub.id, {
        default_payment_method: card.id,
      });
      const paid = await stripe.invoices.pay(sub.latest_invoice.id, {
        payment_method: card.id,
      });
      assert.equal(paid.status, "paid");
      await deliver("invoice.paid", paid);
      assert.equal(
        (await fetchSubscription(activeClient, user.id)).isPremium,
        true,
      );
      console.log(
        "PASS failed renewal and recovery: Free access on failure, Premium restored after successful payment",
      );
    }

    sub = await stripe.subscriptions.update(sub.id, {
      cancel_at_period_end: true,
    });
    await deliver("customer.subscription.updated", sub);
    access = await fetchSubscription(activeClient, user.id);
    assert.equal(access.isPremium, true);
    assert.equal(access.cancelAtPeriodEnd, true);
    await advance(clock.id, sub.items.data[0].current_period_end + 1);
    const canceled = await stripe.subscriptions.retrieve(sub.id);
    assert.equal(canceled.status, "canceled");
    await deliver("customer.subscription.deleted", canceled);
    // A stale active snapshot and duplicate events must reconcile to current state.
    await deliver("customer.subscription.updated", sub);
    await deliver("customer.subscription.deleted", canceled);
    access = await fetchSubscription(activeClient, user.id);
    assert.equal(access.isPremium, false);
    console.log(
      `PASS ${plan}: cancellation keeps paid access until period end; late/duplicate events cannot restore it`,
    );
  }
  console.log(
    "Stripe test-mode API and localhost webhook rehearsal passed. Hosted Checkout form completion is still a separate browser check.",
  );
} finally {
  for (const id of sessions) {
    const session = await stripe.checkout.sessions.retrieve(id);
    if (session.status === "open") await stripe.checkout.sessions.expire(id);
  }
  for (const id of clocks) await stripe.testHelpers.testClocks.del(id);
  for (const id of users) check(await admin.auth.admin.deleteUser(id));
  console.log(
    "Removed this rehearsal's disposable local users and Stripe test-clock customers/subscriptions.",
  );
}
