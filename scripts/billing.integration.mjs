import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { sourceLoader } from "./lib/load-source.mjs";

const env = { ...process.env, CHALLENGE_EDITION: "false" };
assert.equal(
  new URL(env.NEXT_PUBLIC_SUPABASE_URL).origin,
  "http://127.0.0.1:55321",
  "Billing integration checks only run against the isolated local backend",
);
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const client = (key) =>
  createClient(env.NEXT_PUBLIC_SUPABASE_URL, key, options);
const admin = client(env.SUPABASE_SERVICE_ROLE_KEY);
const primary = client(env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const secondary = client(env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
let activeClient = primary;
const users = [];
const timeZone = "America/Los_Angeles";
const noop = () => null;
const overrides = {
  "~/components/billing/checkout-return": { CheckoutReturn: noop },
  "~/env": { env },
  "~/lib/supabase/server": { createClient: async () => activeClient },
  "~/lib/supabase/admin": { createAdminClient: () => admin },
  "~/lib/timezone": { getUserTimeZone: async () => timeZone },
  "next/cache": { revalidatePath() {} },
  "next/navigation": {
    redirect(location) {
      throw new Error(`redirect:${location}`);
    },
  },
  "next/link": { default: noop, __esModule: true },
};
for (const component of [
  "~/app/(dashboard)/kitchen/log-dish-button",
  "~/components/dashboard/icons",
  "~/components/dashboard/meal-row",
  "~/components/dashboard/save-to-kitchen-button",
  "./delete-meal-button",
  "./kitchen-dish-card",
  "~/components/dashboard/sidebar",
  "~/components/dashboard/topbar",
  "~/components/dashboard/timezone-sync",
])
  overrides[component] = new Proxy({}, { get: () => noop });
const load = sourceLoader(overrides);
const scans = load("src/lib/billing/scan-metering.ts");
const kitchen = load("src/app/(dashboard)/kitchen/actions.ts");
const mealActions = load("src/app/(dashboard)/scan/actions.ts");
const subscription = load("src/lib/billing/subscription.ts");
const logs = load("src/app/(dashboard)/logs/page.tsx").default;
const trends = load("src/app/(dashboard)/trends/page.tsx").default;
const dashboard = load("src/app/(dashboard)/dashboard/page.tsx").default;
const layout = load("src/app/(dashboard)/layout.tsx").default;
const csv = load("src/app/api/export/meals/route.ts");
const dates = load("src/lib/date.ts");
const dish = {
  name: "Dal",
  source: "photo",
  thumbUrl: null,
  servingSummary: "1 bowl",
  cuisine: "Indian",
  isSouthAsian: true,
  calories: 250,
  protein: 12,
  carbs: 35,
  fat: 7,
  fiber: 8,
  sugar: 2,
  confidence: "medium",
  prepAnswers: [],
  assumptions: [],
  tip: null,
};

function check(result) {
  assert.equal(result.error, null, result.error?.message);
  return result.data;
}
async function createUser(target) {
  const email = `billing-${randomUUID()}@example.com`;
  const password = randomUUID();
  const { user } = check(
    await admin.auth.admin.createUser({ email, password, email_confirm: true }),
  );
  users.push(user.id);
  check(await target.auth.signInWithPassword({ email, password }));
  check(
    await target.from("profiles").insert({
      id: user.id,
      goal: "maintain",
      sex: "female",
      age: 25,
      height_cm: 165,
      weight_kg: 60,
      activity_level: "moderate",
      daily_calorie_target: 2000,
      onboarding_completed: true,
    }),
  );
  return user.id;
}
async function premium(id, enabled) {
  check(
    await admin.from("profiles").update({ is_premium: enabled }).eq("id", id),
  );
}
async function count(table, id) {
  const result = await admin
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("user_id", id);
  check(result);
  return result.count;
}
function tree(value) {
  return JSON.stringify(value, (key, item) =>
    key === "_owner" ? undefined : item,
  );
}

try {
  const id = await createUser(primary);
  const other = await createUser(secondary);
  const reservations = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      scans.reserveScan(id, i % 2 ? "label" : "meal", timeZone, "photo"),
    ),
  );
  assert.equal(reservations.filter((x) => x.eventId).length, 2);
  assert.equal(
    reservations.filter((x) => x.response?.status === 402).length,
    6,
  );
  assert.equal(await count("scan_events", id), 2);
  assert.equal(
    (await scans.reserveScan(id, "meal", "Pacific/Auckland", "photo")).response
      .status,
    402,
  );
  console.log(
    "PASS Free quota: concurrent photo/label requests share two scans; timezone changes cannot reset it",
  );

  // Ensure the estimate test runs even if both winning concurrent calls were labels.
  await scans.refundScan(reservations.find((entry) => entry.eventId).eventId);
  const photoReservation = await scans.reserveScan(
    id,
    "meal",
    timeZone,
    "photo",
  );
  assert.ok(photoReservation.eventId);
  const event = { id: photoReservation.eventId };
  await scans.markAnalysisReady(event.id);
  assert.equal(await scans.beginEstimate(other, event.id, "photo"), null);
  assert.equal(
    await scans.beginEstimate(id, event.id, "different photo"),
    null,
  );
  const attempts = await Promise.all([
    scans.beginEstimate(id, event.id, "photo"),
    scans.beginEstimate(id, event.id, "photo"),
  ]);
  assert.equal(attempts.filter((x) => x !== null).length, 1);
  await scans.finishEstimate(
    event.id,
    attempts.find((x) => x !== null),
  );
  for (let i = 2; i <= 4; i++) {
    assert.equal(await scans.beginEstimate(id, event.id, "photo"), i);
    await scans.finishEstimate(event.id, i);
  }
  assert.equal(await scans.beginEstimate(id, event.id, "photo"), null);
  await scans.refundScan(event.id);
  assert.ok((await scans.reserveScan(id, "meal", timeZone, "photo")).eventId);
  console.log(
    "PASS Photo estimates: ownership, image binding, concurrent leases, attempt cap, and scan refund",
  );

  await premium(id, true);
  check(await admin.from("scan_events").delete().eq("user_id", id));
  check(
    await admin.from("scan_events").insert(
      Array.from({ length: 299 }, () => ({
        user_id: id,
        type: "label",
        created_at: new Date(Date.now() - 3600000).toISOString(),
      })),
    ),
  );
  assert.ok((await scans.reserveScan(id, "meal", timeZone, "photo")).eventId);
  assert.equal(
    (await scans.reserveScan(id, "label", timeZone, "photo")).response.status,
    429,
  );
  check(
    await admin
      .from("scan_events")
      .update({ created_at: new Date(Date.now() - 16 * 60000).toISOString() })
      .eq("user_id", id),
  );
  assert.ok((await scans.reserveScan(id, "meal", timeZone, "photo")).eventId);
  check(
    await admin
      .from("scan_events")
      .update({
        created_at: new Date(Date.now() - 31 * 86400000).toISOString(),
      })
      .eq("user_id", id),
  );
  assert.ok((await scans.reserveScan(id, "label", timeZone, "photo")).eventId);
  console.log(
    "PASS Premium fair use: scan 300 succeeds, next request cools down, 15-minute and rolling-window resets work",
  );

  await premium(id, false);
  const saves = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      kitchen.saveDishToKitchen({ ...dish, name: `Dal ${i}` }),
    ),
  );
  assert.equal(saves.filter((x) => x.ok).length, 3);
  assert.equal(saves.filter((x) => x.code === "limit").length, 5);
  assert.equal(await count("kitchen_dishes", id), 3);
  assert.ok(
    (
      await primary.rpc("save_kitchen_dish", {
        p_user_id: id,
        p_dish: {},
        p_challenge: true,
        p_free_limit: 100,
      })
    ).error,
  );
  assert.ok(
    (
      await primary
        .from("kitchen_dishes")
        .insert({ user_id: id, name: "Bypass", source: "photo", calories: 1 })
    ).error,
  );
  assert.ok(
    (
      await primary.rpc("reserve_scan", {
        p_user_id: id,
        p_type: "meal",
        p_time_zone: timeZone,
        p_image_digest: null,
        p_challenge: true,
        p_free_limit: 999,
        p_fair_use_limit: 999,
      })
    ).error,
  );
  assert.ok(
    (await primary.from("scan_events").insert({ user_id: id, type: "label" }))
      .error,
  );
  check(
    await primary
      .from("profiles")
      .update({
        is_premium: true,
        billing_revision: 999,
        cancel_at_period_end: true,
      })
      .eq("id", id),
  );
  const guarded = check(
    await admin
      .from("profiles")
      .select("is_premium, billing_revision, cancel_at_period_end")
      .eq("id", id)
      .single(),
  );
  assert.deepEqual(guarded, {
    is_premium: false,
    billing_revision: 0,
    cancel_at_period_end: false,
  });
  console.log(
    "PASS Kitchen limit: concurrent saves stop at three; direct quota and billing bypasses are denied",
  );

  // Direct Data API writes can't store oversized photos; normal thumbnails can.
  const photo = (length) => `data:image/jpeg;base64,${"A".repeat(length - 23)}`;
  const oversized = await primary.from("meals").insert({
    user_id: id,
    dish_name: "oversized",
    calories: 1,
    image_url: photo(100_001),
  });
  assert.equal(oversized.error?.code, "23514");
  const thumbnail = check(
    await primary
      .from("meals")
      .insert({
        user_id: id,
        dish_name: "thumbnail",
        calories: 1,
        image_url: photo(30_000),
      })
      .select("id")
      .single(),
  );
  assert.equal(
    (
      await primary
        .from("meals")
        .update({ image_url: photo(5_000_000) })
        .eq("id", thumbnail.id)
    ).error?.code,
    "23514",
  );
  const [savedDish] = check(
    await primary.from("kitchen_dishes").select("id").eq("user_id", id),
  );
  assert.equal(
    (
      await primary
        .from("kitchen_dishes")
        .update({ thumb_url: photo(1_000_000) })
        .eq("id", savedDish.id)
    ).error?.code,
    "23514",
  );
  check(await primary.from("meals").delete().eq("id", thumbnail.id));
  console.log(
    "PASS Stored photos: direct inserts and updates over 100 KB are rejected; thumbnails are kept",
  );

  await premium(id, true);
  for (let i = 8; i < 11; i++)
    assert.equal(
      (await kitchen.saveDishToKitchen({ ...dish, name: `Dal ${i}` })).ok,
      true,
    );
  await premium(id, false);
  const saved = check(await primary.from("kitchen_dishes").select("id"));
  assert.equal(saved.length, 6);
  const quotaBefore = await count("scan_events", id);
  for (const savedDish of saved)
    assert.equal((await kitchen.logKitchenDish(savedDish.id)).ok, true);
  for (let i = 0; i < 5; i++)
    assert.equal(
      (
        await mealActions.logMeal({
          ...dish,
          image: null,
          dishName: "Manual dal",
        })
      ).ok,
      true,
    );
  assert.equal(await count("scan_events", id), quotaBefore);
  activeClient = secondary;
  assert.equal((await kitchen.logKitchenDish(saved[0].id)).ok, false);
  assert.equal(
    check(await secondary.from("scan_events").select("id").eq("user_id", id))
      .length,
    0,
  );
  activeClient = primary;
  console.log(
    "PASS Downgrade: saved dishes remain usable; re-logs and manual meals stay free; accounts stay isolated",
  );

  check(await primary.from("meals").delete().eq("user_id", id));
  const oldDate = new Date(Date.now() - 30 * 86400000);
  check(
    await primary.from("meals").insert([
      {
        user_id: id,
        dish_name: "RECENT_DAL",
        calories: 250,
        eaten_at: new Date().toISOString(),
      },
      {
        user_id: id,
        dish_name: "OLD_BIRYANI",
        calories: 500,
        eaten_at: oldDate.toISOString(),
      },
    ]),
  );
  const freeLogs = tree(await logs({ searchParams: Promise.resolve({}) }));
  assert.ok(freeLogs.includes("RECENT_DAL"));
  assert.ok(!freeLogs.includes("OLD_BIRYANI"));
  await assert.rejects(
    dashboard({
      searchParams: Promise.resolve({
        date: dates.toDateParam(oldDate, timeZone),
      }),
    }),
    /redirect:\/logs/,
  );
  assert.ok(tree(await trends()).includes("Trends are a Premium feature"));
  assert.equal((await csv.GET()).status, 403);
  const freeLayout = tree(await layout({ children: null }));
  assert.ok(!freeLayout.includes(dates.toDateParam(oldDate, timeZone)));
  console.log(
    "PASS Free history: logs, tampered dashboard dates, date picker, Trends, and export respect access limits",
  );

  for (const edition of ["premium", "free launch"]) {
    await premium(id, edition === "premium");
    env.CHALLENGE_EDITION = edition === "free launch" ? "true" : "false";
    assert.equal(
      (await subscription.fetchSubscription(primary, id)).isPremium,
      true,
    );
    assert.ok(
      tree(await logs({ searchParams: Promise.resolve({}) })).includes(
        "OLD_BIRYANI",
      ),
    );
    assert.ok(!tree(await trends()).includes("Trends are a Premium feature"));
    const response = await csv.GET();
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes("OLD_BIRYANI"));
    assert.ok(
      !tree(
        await dashboard({
          searchParams: Promise.resolve({
            date: dates.toDateParam(oldDate, timeZone),
          }),
        }),
      ).includes("redirect:/logs"),
    );
    if (edition === "free launch") {
      check(await admin.from("scan_events").delete().eq("user_id", id));
      const attempts = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          scans.reserveScan(id, i % 2 ? "label" : "meal", timeZone, "photo"),
        ),
      );
      assert.equal(attempts.filter((x) => x.eventId).length, 2);
      assert.equal(
        attempts.filter((x) => x.response?.status === 402).length,
        4,
      );
      assert.equal(
        (
          await kitchen.saveDishToKitchen({
            ...dish,
            name: "Free launch extra dish",
          })
        ).ok,
        true,
      );
    }
    console.log(
      `PASS ${edition}: full history, Trends and CSV; ${edition === "free launch" ? "unlimited Kitchen, two scans a day" : "paid access unlocked"}`,
    );
  }

  // Site-wide cap: many accounts together can't exceed it, and neither deleting
  // an account nor a repeated refund lowers the count.
  const today = new Date().toISOString().slice(0, 10);
  const siteCount = async () =>
    check(
      await admin
        .from("free_scan_days")
        .select("scans")
        .eq("day", today)
        .single(),
    ).scans;
  const setSiteCount = async (scans) =>
    check(await admin.from("free_scan_days").upsert({ day: today, scans }));
  const countBefore = await siteCount();
  try {
    await setSiteCount(97);
    const crowd = [];
    for (let i = 0; i < 5; i++) crowd.push(await createUser(secondary));
    const rush = await Promise.all(
      crowd.flatMap((user) => [
        scans.reserveScan(user, "meal", timeZone, "photo"),
        scans.reserveScan(user, "label", timeZone, "photo"),
      ]),
    );
    const wins = rush.filter((x) => x.eventId);
    assert.equal(wins.length, 3);
    for (const { response } of rush.filter((x) => x.response)) {
      assert.equal(response.status, 503);
      assert.equal((await response.json()).code, "site_limit");
    }
    assert.equal(await siteCount(), 100);
    // A blocked scan doesn't use up the account's own allowance.
    const recorded = await Promise.all(
      crowd.map((user) => count("scan_events", user)),
    );
    assert.equal(
      recorded.reduce((a, b) => a + b, 0),
      3,
    );
    await Promise.all([
      scans.refundScan(wins[0].eventId),
      scans.refundScan(wins[0].eventId),
    ]);
    assert.equal(await siteCount(), 99);
    for (const user of crowd) {
      check(await admin.auth.admin.deleteUser(user));
      users.splice(users.indexOf(user), 1);
    }
    assert.equal(await siteCount(), 99);
    await setSiteCount(100);
    await premium(id, true);
    check(await admin.from("scan_events").delete().eq("user_id", id));
    assert.ok((await scans.reserveScan(id, "meal", timeZone, "photo")).eventId);
    assert.equal(await siteCount(), 100);
    assert.ok(
      (await primary.from("free_scan_days").select("scans")).error,
      "users can't read the site counter",
    );
    assert.ok(
      (await primary.rpc("refund_scan", { p_event_id: randomUUID() })).error,
    );
  } finally {
    await setSiteCount(countBefore);
    await premium(id, false);
  }
  console.log(
    "PASS Site cap: concurrent accounts share the last scans; deletions keep the count, refunds return one, Premium is exempt",
  );

  // Account deletion removes the user and every row that belongs to them.
  env.CHALLENGE_EDITION = "false";
  const deletion = load("src/lib/account-deletion.ts");
  const leaving = await createUser(secondary);
  check(
    await secondary
      .from("meals")
      .insert({ user_id: leaving, dish_name: "Dal", calories: 300 }),
  );
  assert.ok(
    (await scans.reserveScan(leaving, "label", timeZone, "label")).eventId,
  );
  const rows = async () => {
    const counts = {};
    for (const [table, column] of [
      ["profiles", "id"],
      ["meals", "user_id"],
      ["scan_events", "user_id"],
      ["scan_quota_timezones", "user_id"],
    ]) {
      const { count: n, error } = await admin
        .from(table)
        .select("*", { count: "exact", head: true })
        .eq(column, leaving);
      assert.equal(error, null, error?.message);
      counts[table] = n;
    }
    return counts;
  };
  assert.ok(Object.values(await rows()).every((n) => n > 0));
  assert.equal((await deletion.deleteUserAccount(leaving)).ok, true);
  users.splice(users.indexOf(leaving), 1);
  assert.ok(Object.values(await rows()).every((n) => n === 0));
  assert.equal(
    (await admin.auth.admin.getUserById(leaving)).data.user ?? null,
    null,
  );
  console.log(
    "PASS Account deletion: user, profile, meals, scan records and quota zone are removed",
  );

  console.log(
    "All billing tier integration checks passed against isolated local Supabase. No AI calls or Stripe payments made.",
  );
} finally {
  await Promise.all(
    users.map(async (id) => {
      const result = await admin.auth.admin.deleteUser(id);
      assert.equal(result.error, null, result.error?.message);
    }),
  );
}
