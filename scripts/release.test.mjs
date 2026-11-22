import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");

// Exercise the actual server modules with isolated configuration and clients.
// No live database records, payments, or AI requests are created by these tests.
function loadSource(relativePath, overrides = {}, globals = {}) {
  const filename = path.resolve(root, relativePath);
  const source = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(
    source,
    {
      module,
      exports: module.exports,
      console,
      URL,
      Request,
      Response,
      ...globals,
      require(id) {
        if (Object.hasOwn(overrides, id)) return overrides[id];
        if (id === "server-only") return {};
        if (id.startsWith("~/") || id.startsWith(".")) {
          const location = id.startsWith("~/")
            ? path.join(root, "src", id.slice(2))
            : path.resolve(path.dirname(filename), id);
          return loadSource(`${location}.ts`, overrides, globals);
        }
        return require(id);
      },
    },
    { filename },
  );
  return module.exports;
}

function subscription(challenge) {
  return loadSource("src/lib/billing/subscription.ts", {
    "~/env": { env: { CHALLENGE_EDITION: challenge ? "true" : "false" } },
  });
}

test("Challenge edition unlocks access without reading or changing billing records", async () => {
  const state = await subscription(true).fetchSubscription(
    {
      from() {
        throw new Error("Challenge access must not depend on billing tables");
      },
    },
    "judge-user",
  );
  assert.equal(state.isPremium, true);
  assert.equal(state.isChallengeEdition, true);
  assert.equal(state.stripeCustomerId, null);
});

test("missing user identity never receives Challenge entitlement", async () => {
  const state = await subscription(true).fetchSubscription({}, "");
  assert.equal(state.isPremium, false);
});

test("normal edition retains free access when billing lookup fails", async () => {
  const client = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: null,
            error: { message: "unavailable" },
          }),
        }),
      }),
    }),
  };
  const state = await subscription(false).fetchSubscription(client, "user");
  assert.equal(state.isPremium, false);
  assert.equal(state.isChallengeEdition, false);
});

test("normal edition preserves paid subscriptions", async () => {
  const client = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { is_premium: true, plan: "annual" },
            error: null,
          }),
        }),
      }),
    }),
  };
  const state = await subscription(false).fetchSubscription(client, "user");
  assert.equal(state.isPremium, true);
  assert.equal(state.isChallengeEdition, false);
  assert.equal(state.plan, "annual");
});

function reserveScan(challenge, response) {
  const module = loadSource("src/lib/billing/scan-metering.ts", {
    "~/env": { env: { CHALLENGE_EDITION: challenge ? "true" : "false" } },
    "~/lib/supabase/admin": {
      createAdminClient: () => ({
        rpc(name, params) {
          assert.equal(name, "reserve_scan");
          assert.equal(params.p_challenge, challenge);
          assert.equal(params.p_free_limit, 2);
          assert.equal(params.p_fair_use_limit, 300);
          return { single: async () => ({ data: response, error: null }) };
        },
      }),
    },
  });
  return module.reserveScan("user", "meal", "America/Los_Angeles", "photo");
}

test("Challenge scan reservations pass the full-access flag to the database", async () => {
  const result = await reserveScan(true, {
    event_id: "scan",
    retry_after_seconds: 0,
  });
  assert.equal(result.eventId, "scan");
});

test("scan reservations distinguish the free limit from a premium cooldown", async () => {
  const free = await reserveScan(false, {
    event_id: null,
    retry_after_seconds: 0,
  });
  assert.equal(free.response.status, 402);
  assert.equal((await free.response.json()).code, "scan_limit");
  const premium = await reserveScan(false, {
    event_id: null,
    retry_after_seconds: 45,
  });
  assert.equal(premium.response.status, 429);
  assert.equal(premium.response.headers.get("retry-after"), "45");
});

test("Challenge checkout refuses payments before reaching Stripe", async () => {
  const route = loadSource("src/app/api/stripe/checkout/route.ts", {
    "~/env": { env: { CHALLENGE_EDITION: "true" } },
    "~/lib/billing/subscription": {},
    "~/lib/stripe": {
      getStripe() {
        throw new Error("Stripe must not be called");
      },
    },
    "~/lib/supabase/server": {},
  });
  const response = await route.POST(
    new Request("https://example.com/api/stripe/checkout", { method: "POST" }),
  );
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, "challenge_edition");
});

test("Stripe webhook retries failed writes and reconciles late events to current Stripe state", async () => {
  const customer = "cus_test";
  let profile = {
    id: "user",
    stripe_customer_id: customer,
    billing_revision: 0,
  };
  let status = "active";
  let invoiceStatus = "open";
  let failWrite = true;
  const subscription = {
    id: "sub_test",
    customer,
    metadata: { userId: "user" },
  };
  const route = loadSource(
    "src/app/api/stripe/webhook/route.ts",
    {
      "~/env": { env: { STRIPE_WEBHOOK_SECRET: "test" } },
      "~/lib/stripe": {
        getStripe: () => ({
          webhooks: { constructEvent: (body) => JSON.parse(body) },
          subscriptions: {
            async *list() {
              yield {
                ...subscription,
                status,
                latest_invoice: {
                  billing_reason: "subscription_create",
                  status: invoiceStatus,
                },
                cancel_at_period_end: status === "active",
              };
            },
          },
        }),
        planFromSubscription: () => "annual",
        subscriptionPeriodEnd: () => "2027-01-01T00:00:00.000Z",
      },
      "~/lib/supabase/admin": {
        createAdminClient: () => ({
          from: () => ({
            select: () => ({
              eq: () => ({ maybeSingle: async () => ({ data: profile }) }),
            }),
            update(values) {
              return {
                eq: () => ({
                  eq: (_column, revision) => ({
                    select: () => ({
                      async maybeSingle() {
                        if (failWrite)
                          return { error: new Error("database unavailable") };
                        assert.equal(revision, profile.billing_revision);
                        profile = { ...profile, ...values };
                        return { data: { id: "user" } };
                      },
                    }),
                  }),
                }),
              };
            },
          }),
        }),
      },
    },
    { console: { error() {} } },
  );
  function deliver(type, oldStatus) {
    return route.POST(
      new Request("https://example.com/api/stripe/webhook", {
        method: "POST",
        body: JSON.stringify({
          type,
          data: { object: { ...subscription, status: oldStatus } },
        }),
      }),
    );
  }
  assert.equal(
    (await deliver("customer.subscription.updated", "active")).status,
    500,
  );
  assert.equal(profile.billing_revision, 0);
  failWrite = false;
  assert.equal(
    (await deliver("customer.subscription.updated", "active")).status,
    200,
  );
  assert.equal(profile.is_premium, false);
  invoiceStatus = "paid";
  assert.equal(
    (await deliver("customer.subscription.updated", "active")).status,
    200,
  );
  assert.equal(profile.is_premium, true);
  assert.equal(profile.cancel_at_period_end, true);

  status = "past_due";
  assert.equal(
    (await deliver("customer.subscription.updated", "active")).status,
    200,
  );
  assert.equal(profile.is_premium, false);
  status = "active";
  assert.equal(
    (await deliver("customer.subscription.updated", "past_due")).status,
    200,
  );
  assert.equal(profile.is_premium, true);
  status = "canceled";
  assert.equal(
    (await deliver("customer.subscription.deleted", "canceled")).status,
    200,
  );
  assert.equal(
    (await deliver("customer.subscription.updated", "active")).status,
    200,
  );
  assert.equal(profile.is_premium, false);
});

test("scan requests reject payloads exceeding the production upload budget", () => {
  const { analyzeRequestSchema, estimateRequestSchema } = loadSource(
    "src/lib/ai/scan-request.ts",
  );
  assert.equal(
    analyzeRequestSchema.safeParse({ image: "data:image/jpeg;base64,YQ==" })
      .success,
    true,
  );
  assert.equal(
    analyzeRequestSchema.safeParse({
      image: `data:image/jpeg;base64,${"a".repeat(3_500_000)}`,
    }).success,
    false,
  );
  assert.equal(
    estimateRequestSchema.safeParse({
      image: "data:image/jpeg;base64,YQ==",
      analysis: { dishName: "Dal", cuisine: "Indian", isSouthAsian: true },
      answers: [{ question: "Portion?", answer: "x".repeat(2001) }],
    }).success,
    false,
  );
});

test("unreadable HEIC photos are rejected before upload", async () => {
  class FileReader {
    readAsDataURL() {
      this.result = "data:image/heic;base64,YQ==";
      this.onload();
    }
  }
  class Image {
    set src(_value) {
      this.onerror();
    }
  }
  const { fileToCompressedDataUrl } = loadSource(
    "src/lib/scan-client.ts",
    {},
    { FileReader, Image },
  );
  await assert.rejects(
    fileToCompressedDataUrl({ size: 10 }),
    /JPEG, PNG, or WebP/,
  );
  await assert.rejects(
    fileToCompressedDataUrl({ size: 26_000_000 }),
    /under 25 MB/,
  );
});

test("successful sign-in only redirects to paths on this app", async () => {
  const route = loadSource("src/app/auth/callback/route.ts", {
    "~/lib/supabase/server": {
      createClient: async () => ({
        auth: { exchangeCodeForSession: async () => ({ error: null }) },
      }),
    },
  });
  for (const next of [
    "https://other.example",
    "//other.example",
    "/\\other.example",
    "//[",
  ]) {
    const response = await route.GET(
      new Request(
        `https://example.com/auth/callback?code=valid&next=${encodeURIComponent(next)}`,
      ),
    );
    assert.equal(
      response.headers.get("location"),
      "https://example.com/dashboard",
    );
  }
  const response = await route.GET(
    new Request(
      "https://example.com/auth/callback?code=valid&next=%2Fscan%3Fmode%3Dlabel",
    ),
  );
  assert.equal(
    response.headers.get("location"),
    "https://example.com/scan?mode=label",
  );
});

test("signup handles both immediate sessions and email confirmation", async () => {
  for (const session of [null, { access_token: "test-only" }]) {
    const actions = loadSource("src/app/auth/actions.ts", {
      "next/navigation": {
        redirect(location) {
          throw new Error(location);
        },
      },
      "~/lib/supabase/server": {
        createClient: async () => ({
          auth: { signUp: async () => ({ data: { session }, error: null }) },
        }),
      },
    });
    const data = new FormData();
    data.set("email", "test@example.com");
    data.set("password", "test-only");
    await assert.rejects(actions.signup(data), (error) =>
      session
        ? error.message === "/dashboard"
        : error.message.startsWith("/login?message="),
    );
  }
});

test("Trends dates stay consecutive through California daylight-saving changes", () => {
  const { recentDateParams, parseDateParam, endOfDay, startOfDay } =
    loadSource("src/lib/date.ts");
  const zone = "America/Los_Angeles";
  const fall = recentDateParams(zone, 30, new Date("2026-11-02T07:30:00Z"));
  assert.equal(fall.length, 30);
  assert.equal(new Set(fall).size, 30);
  assert.equal(fall[0], "2026-10-03");
  assert.equal(fall.at(-1), "2026-11-01");
  const spring = recentDateParams(zone, 3, new Date("2027-03-15T07:30:00Z"));
  assert.equal(spring.join(","), "2027-03-13,2027-03-14,2027-03-15");
  const transition = parseDateParam("2026-11-01", zone);
  assert.equal(
    (endOfDay(zone, transition) - startOfDay(zone, transition)) / 3_600_000,
    25,
  );
  assert.equal(parseDateParam("2026-02-30", zone), null);
});

test("label scaling handles grams, fractional portions, and unknown pack sizes", () => {
  const { computeFactor, scaleMacros, deriveWholePack } =
    loadSource("src/lib/label.ts");
  const factor = computeFactor({
    mode: "grams",
    grams: 75,
    servings: 1,
    servingSizeGrams: 50,
  });
  assert.equal(factor, 1.5);
  const result = scaleMacros(
    { calories: 200, protein: 8, carbs: 30, fat: 6, fiber: 4, sugar: 5 },
    factor,
  );
  assert.equal(result.calories, 300);
  assert.equal(result.protein, 12);
  assert.equal(scaleMacros({ calories: 200 }, Number.NaN).calories, 0);
  assert.equal(
    deriveWholePack({
      servingsPerContainer: null,
      netWeightGrams: null,
      servingSizeGrams: 50,
    }),
    null,
  );
});

test("CSV export escapes commas, quotes, newlines, and formula-like meal names", async () => {
  const names = [
    "Dal, rice",
    'Paneer "special"',
    "Two\nlines",
    '=HYPERLINK("https://example.com")',
    "  +1+1",
    "@SUM(1)",
    "-1+1",
  ];
  const route = loadSource("src/app/api/export/meals/route.ts", {
    "~/lib/supabase/server": {
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: "test" } } }) },
      }),
    },
    "~/lib/billing/subscription": {
      fetchSubscription: async () => ({ isPremium: true }),
    },
    "~/lib/timezone": { getUserTimeZone: async () => "America/Los_Angeles" },
    "~/lib/meals": {
      async *fetchMealBatches() {
        const meals = names.map((name) => ({
          eatenAt: "2026-10-26T12:00:00Z",
          dishName: name,
          calories: 200,
          protein: 8,
          carbs: 30,
          fat: 6,
          fiber: 4,
          sugar: 5,
        }));
        yield meals.slice(0, 3);
        yield meals.slice(3);
      },
    },
  });
  const response = await route.GET();
  assert.equal(response.status, 200);
  const csv = await response.text();
  assert.ok(csv.includes('"Dal, rice"'));
  assert.ok(csv.includes('"Paneer ""special"""'));
  assert.ok(csv.includes('"Two\nlines"'));
  assert.ok(csv.includes(`"'=HYPERLINK(""https://example.com"")"`));
  for (const value of ["'  +1+1", "'@SUM(1)", "'-1+1"])
    assert.ok(csv.includes(value));
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("meal history advances past the API's row cap without losing meals on a shared timestamp", async () => {
  const eatenAt = "2026-10-26T12:00:00.123456+00:00";
  const rows = Array.from({ length: 1021 }, (_, index) => ({
    id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(1020 - index).padStart(12, "0")}`,
    eaten_at: eatenAt,
    dish_name: "Dal",
  }));
  const client = {
    from() {
      let limit;
      let before;
      const query = {
        select(fields) {
          assert.ok(!fields.includes("image_url"));
          return query;
        },
        eq: () => query,
        order: () => query,
        limit(value) {
          limit = value;
          return query;
        },
        or(filter) {
          assert.ok(filter.includes(`eaten_at.eq.${eatenAt}`));
          before = /id\.lt\.([^)]*)/.exec(filter)[1];
          return query;
        },
        // biome-ignore lint/suspicious/noThenProperty: Supabase queries are thenable.
        then(resolve) {
          const page = rows.filter((row) => !before || row.id < before);
          resolve({ data: page.slice(0, Math.min(100, limit)) });
        },
      };
      return query;
    },
  };
  const meals = loadSource("src/lib/meals.ts");
  const ids = [];
  for await (const page of meals.fetchMealBatches(client, "user")) {
    ids.push(...page.map((meal) => meal.id));
  }
  assert.deepEqual(
    ids,
    rows.map((row) => row.id),
  );
  assert.ok(meals.parseMealCursor(`${eatenAt},${rows[0].id}`));
  assert.equal(
    meals.parseMealCursor(`${eatenAt},${rows[0].id},extra`),
    undefined,
  );
});

test("private pages redirect an expired session before rendering data or a paywall", async () => {
  const overrides = {
    "~/env": { env: { CHALLENGE_EDITION: "true" } },
    "next/navigation": {
      redirect(location) {
        throw new Error(location);
      },
    },
    "~/lib/supabase/server": {
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: null } }) },
        from() {
          throw new Error("Must not query user data after session expiry");
        },
      }),
    },
    "~/lib/timezone": { getUserTimeZone: async () => "America/Los_Angeles" },
  };
  for (const component of [
    "~/components/billing/checkout-return",
    "~/components/billing/plan-usage",
    "~/app/(dashboard)/kitchen/log-dish-button",
    "~/components/dashboard/icons",
    "~/components/dashboard/meal-row",
    "~/components/dashboard/save-to-kitchen-button",
    "./delete-meal-button",
    "./kitchen-dish-card",
    "./label-flow",
    "./manual-flow",
    "./scan-flow",
  ])
    overrides[component] = {};
  for (const page of ["dashboard", "trends", "logs", "kitchen", "scan"]) {
    const { default: render } = loadSource(
      `src/app/(dashboard)/${page}/page.tsx`,
      overrides,
    );
    await assert.rejects(
      render({ searchParams: Promise.resolve({}) }),
      (error) => error.message === "/login",
    );
  }
});

test("checkout confirmation requires the signed-in owner's paid session and a real Premium entitlement", async () => {
  let user = { id: "owner" };
  let premium = false;
  let session = {
    client_reference_id: "owner",
    mode: "subscription",
    status: "complete",
    payment_status: "paid",
  };
  const route = loadSource("src/app/api/stripe/status/route.ts", {
    "~/lib/supabase/server": {
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user } }) },
      }),
    },
    "~/lib/billing/subscription": {
      fetchSubscription: async () => ({
        isPremium: premium,
        isChallengeEdition: false,
      }),
    },
    "~/lib/stripe": {
      getStripe: () => ({
        checkout: { sessions: { retrieve: async () => session } },
      }),
    },
  });
  const check = () =>
    route.GET(
      new Request("http://localhost/api/stripe/status?session_id=cs_test_123"),
    );
  assert.equal((await (await check()).json()).state, "syncing");
  premium = true;
  const active = await check();
  assert.equal((await active.json()).state, "active");
  assert.equal(active.headers.get("cache-control"), "private, no-store");
  session = { ...session, status: "open", payment_status: "unpaid" };
  assert.equal((await (await check()).json()).state, "pending");
  session = { ...session, client_reference_id: "someone-else" };
  assert.equal((await check()).status, 404);
  user = null;
  assert.equal((await check()).status, 401);
});

test("checkout validates the plan and reuses the request key on repeated submissions", async () => {
  const requests = [];
  const route = loadSource(
    "src/app/api/stripe/checkout/route.ts",
    {
      "~/env": {
        env: {
          CHALLENGE_EDITION: "false",
          STRIPE_WEBHOOK_SECRET: "local",
          SUPABASE_SERVICE_ROLE_KEY: "local",
        },
      },
      "~/lib/supabase/server": {
        createClient: async () => ({
          auth: {
            getUser: async () => ({
              data: { user: { id: "owner", email: "test@example.com" } },
            }),
          },
        }),
      },
      "~/lib/billing/subscription": {
        fetchSubscription: async () => ({ isPremium: false, status: null }),
      },
      "~/lib/stripe": {
        getStripe: () => ({
          checkout: {
            sessions: {
              create: async (params, options) => {
                requests.push({ params, options });
                return { url: "https://checkout.stripe.com/test" };
              },
            },
          },
        }),
        priceIdForPlan: (plan) => `price_${plan}`,
      },
    },
    { Date: { now: () => 1_000_000 } },
  );
  const post = (plan) =>
    route.POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        body: JSON.stringify({ plan }),
      }),
    );
  assert.equal((await post("invalid")).status, 400);
  assert.equal(requests.length, 0);
  assert.equal((await post("annual")).status, 200);
  assert.equal((await post("annual")).status, 200);
  assert.equal(
    requests[0].options.idempotencyKey,
    requests[1].options.idempotencyKey,
  );
  assert.ok(!requests[0].options.idempotencyKey.includes("owner"));
  assert.ok(
    requests[0].params.success_url.includes("session_id={CHECKOUT_SESSION_ID}"),
  );
  assert.ok(requests[0].params.cancel_url.endsWith("checkout=canceled"));
});

test("billing return origins preserve the browser host behind a proxy and reject cross-origin requests", () => {
  const { billingOrigin } = loadSource("src/lib/billing/origin.ts");
  assert.equal(
    billingOrigin(
      new Request("http://localhost:3100/api/stripe/checkout", {
        headers: { origin: "http://127.0.0.1:3100", host: "127.0.0.1:3100" },
      }),
    ),
    "http://127.0.0.1:3100",
  );
  assert.equal(
    billingOrigin(
      new Request("https://example.com/api/stripe/checkout", {
        headers: { origin: "https://other.example", host: "example.com" },
      }),
    ),
    null,
  );
  assert.equal(
    billingOrigin(
      new Request("https://example.com/api/stripe/checkout", {
        headers: { origin: "null" },
      }),
    ),
    null,
  );
});
