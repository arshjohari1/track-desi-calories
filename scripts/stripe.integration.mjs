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
const checkoutCustomers = [];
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
    const request = (requested = plan) =>
      new Request("http://127.0.0.1:3100/api/stripe/checkout", {
        method: "POST",
        body: JSON.stringify({ plan: requested }),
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
    console.log(
      `PASS ${plan}: real Managed Payments Checkout session uses the correct test price and local return URL`,
    );

    // One customer per user, and never two payable sessions across tabs.
    assert.match(session.customer ?? "", /^cus_/);
    checkoutCustomers.push(session.customer);
    const linked = check(
      await admin
        .from("profiles")
        .select("stripe_customer_id")
        .eq("id", user.id)
        .single(),
    );
    assert.equal(linked.stripe_customer_id, session.customer);
    assert.ok(session.expires_at - session.created <= 31 * 60);
    const openSessions = async () => {
      const ids = [];
      for await (const open of stripe.checkout.sessions.list({
        customer: session.customer,
        status: "open",
      }))
        ids.push(open.id);
      return ids;
    };
    const otherPlan = plan === "monthly" ? "annual" : "monthly";
    const tabs = await Promise.all(
      [plan, otherPlan, plan, otherPlan].map(async (requested) => {
        const tab = await checkout.POST(request(requested));
        const result = await tab.json();
        if (result.url)
          sessions.push(new URL(result.url).pathname.split("/").at(-1));
        return tab.status;
      }),
    );
    assert.ok(
      tabs.every((status) => status === 200 || status === 409),
      String(tabs),
    );
    assert.equal((await openSessions()).length, 1, "concurrent tabs");
    const switched = await (await checkout.POST(request(otherPlan))).json();
    const switchedId = new URL(switched.url).pathname.split("/").at(-1);
    sessions.push(switchedId);
    assert.deepEqual(await openSessions(), [switchedId]);
    assert.equal(
      (await stripe.checkout.sessions.retrieve(sessionId)).status,
      "expired",
    );
    const again = await (await checkout.POST(request(otherPlan))).json();
    assert.equal(again.url, switched.url);
    await stripe.checkout.sessions.expire(switchedId);
    console.log(
      `PASS ${plan}: one Stripe customer; concurrent tabs and plan switches leave exactly one payable session (${tabs.join("/")})`,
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
      // Grace period: Premium features stay for 7 days after the renewal
      // invoice, AI scans drop to the free allowance, and checkout stays shut.
      const grace = await fetchSubscription(activeClient, user.id);
      assert.equal(grace.isPremium, true);
      assert.equal(grace.inGracePeriod, true);
      assert.equal(grace.unlimitedScans, false);
      assert.equal(
        Date.parse(grace.graceUntil),
        (sub.latest_invoice.created + 7 * 86_400) * 1000,
      );
      const scan = () =>
        admin
          .rpc("reserve_scan", {
            p_user_id: user.id,
            p_type: "label",
            p_time_zone: "UTC",
            p_image_digest: null,
            p_challenge: false,
            p_free_limit: 2,
            p_fair_use_limit: 300,
          })
          .single();
      const scans = [];
      for (let i = 0; i < 3; i++) scans.push(check(await scan()).event_id);
      assert.equal(scans.filter(Boolean).length, 2, "free allowance in grace");
      assert.equal((await checkout.POST(request())).status, 400);
      // Grace ends on schedule at read time, even if no webhook arrives.
      check(
        await admin
          .from("profiles")
          .update({ grace_until: new Date(Date.now() - 1000).toISOString() })
          .eq("id", user.id),
      );
      const ended = await fetchSubscription(activeClient, user.id);
      assert.equal(ended.isPremium, false);
      assert.equal(ended.inGracePeriod, false);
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
        "PASS failed renewal: 7-day grace keeps Premium features with free scan allowance, grace expires on time, payment restores Premium",
      );
    }

    if (plan === "annual") {
      // The portal schedules yearly -> monthly for the end of the paid year.
      let schedule = await stripe.subscriptionSchedules.create({
        from_subscription: sub.id,
      });
      const year = schedule.phases[0];
      schedule = await stripe.subscriptionSchedules.update(schedule.id, {
        end_behavior: "release",
        phases: [
          {
            items: [{ price: env.STRIPE_PRICE_ANNUAL, quantity: 1 }],
            start_date: year.start_date,
            end_date: year.end_date,
          },
          {
            items: [{ price: env.STRIPE_PRICE_MONTHLY, quantity: 1 }],
            duration: { interval: "month", interval_count: 1 },
          },
        ],
      });
      await deliver(
        "customer.subscription.updated",
        await stripe.subscriptions.retrieve(sub.id),
      );
      let pending = await fetchSubscription(activeClient, user.id);
      assert.equal(pending.plan, "annual");
      assert.equal(pending.isPremium, true);
      assert.equal(pending.scheduledPlan, "monthly");
      assert.equal(Date.parse(pending.scheduledChangeAt), year.end_date * 1000);
      // Undoing the switch in the portal releases the schedule.
      await stripe.subscriptionSchedules.release(schedule.id);
      await deliver("subscription_schedule.released", {
        ...schedule,
        status: "released",
      });
      pending = await fetchSubscription(activeClient, user.id);
      assert.equal(pending.scheduledPlan, null);
      assert.equal(pending.scheduledChangeAt, null);
      sub = await stripe.subscriptions.retrieve(sub.id);
      console.log(
        "PASS annual: a scheduled switch to monthly shows in the app until it's undone",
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

  {
    // Deleting an account stops billing first, then removes the user.
    const deletion = load("src/lib/account-deletion.ts");
    const email = `stripe-delete-${randomUUID()}@example.com`;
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
    const customer = await stripe.customers.create({
      email,
      metadata: { userId: user.id, tdc_local_rehearsal: "true" },
    });
    const card = await stripe.paymentMethods.attach("pm_card_visa", {
      customer: customer.id,
    });
    const sub = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ price: env.STRIPE_PRICE_MONTHLY }],
      default_payment_method: card.id,
      metadata: { userId: user.id },
      payment_behavior: "error_if_incomplete",
      expand: ["latest_invoice"],
    });
    await deliver("customer.subscription.created", sub);
    assert.equal(
      (await fetchSubscription(activeClient, user.id)).isPremium,
      true,
    );

    assert.equal((await deletion.deleteUserAccount(user.id)).ok, true);
    users.splice(users.indexOf(user.id), 1);
    assert.equal((await stripe.customers.retrieve(customer.id)).deleted, true);
    const ended = await stripe.subscriptions.retrieve(sub.id);
    assert.equal(ended.status, "canceled");
    assert.equal(
      (await admin.auth.admin.getUserById(user.id)).data.user ?? null,
      null,
    );
    // Stripe's cancellation event for the deleted user is accepted (200),
    // so Stripe doesn't retry it for days.
    await deliver("customer.subscription.deleted", ended);
    console.log(
      "PASS account deletion: subscription cancelled immediately, customer deleted, user removed, late webhook accepted",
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
  for (const id of checkoutCustomers) await stripe.customers.del(id);
  for (const id of users) check(await admin.auth.admin.deleteUser(id));
  console.log(
    "Removed this rehearsal's disposable local users, checkout customers, and Stripe test-clock customers/subscriptions.",
  );
}
