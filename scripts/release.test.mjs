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

function subscription(freeLaunch) {
  return loadSource("src/lib/billing/subscription.ts", {
    "~/env": { env: { CHALLENGE_EDITION: freeLaunch ? "true" : "false" } },
  });
}

test("free launch opens every feature but keeps the scan cap, without reading billing records", async () => {
  const state = await subscription(true).fetchSubscription(
    {
      from() {
        throw new Error("Free launch access must not depend on billing tables");
      },
    },
    "free-launch-user",
  );
  assert.equal(state.isPremium, true);
  assert.equal(state.isFreeLaunch, true);
  assert.equal(state.unlimitedScans, false);
  assert.equal(state.stripeCustomerId, null);
});

test("missing user identity never receives free launch access", async () => {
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
  assert.equal(state.isFreeLaunch, false);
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
  assert.equal(state.isFreeLaunch, false);
  assert.equal(state.plan, "annual");
});

function reserveScan(freeLaunch, response) {
  const module = loadSource("src/lib/billing/scan-metering.ts", {
    "~/env": { env: { CHALLENGE_EDITION: freeLaunch ? "true" : "false" } },
    "~/lib/supabase/admin": {
      createAdminClient: () => ({
        rpc(name, params) {
          assert.equal(name, "reserve_scan_with_site_cap");
          assert.equal(params.p_site_limit, 100);
          assert.equal(params.p_free_limit, 2);
          assert.equal(params.p_fair_use_limit, 300);
          return { single: async () => ({ data: response, error: null }) };
        },
      }),
    },
  });
  return module.reserveScan("user", "meal", "America/Los_Angeles", "photo");
}

test("free launch scan reservations enforce the daily limit", async () => {
  const allowed = await reserveScan(true, {
    event_id: "scan",
    retry_after_seconds: 0,
  });
  assert.equal(allowed.eventId, "scan");
  const blocked = await reserveScan(true, {
    event_id: null,
    retry_after_seconds: 0,
  });
  assert.equal(blocked.response.status, 402);
  assert.equal((await blocked.response.json()).code, "scan_limit");
  const full = await reserveScan(true, {
    event_id: null,
    retry_after_seconds: 0,
    site_full: true,
  });
  assert.equal(full.response.status, 503);
  assert.equal((await full.response.json()).code, "site_limit");
});

test("a failed scan is refunded only when the AI call was not charged", async () => {
  const { NoObjectGeneratedError } = require("ai");
  const unusableReply = new NoObjectGeneratedError({
    message: "No object generated: could not parse the response.",
    text: "{",
    response: { id: "r", timestamp: new Date(), modelId: "m" },
    usage: {},
    finishReason: "length",
  });
  const rateLimited = Object.assign(new Error("busy"), { statusCode: 429 });
  for (const [name, call] of [
    ["analyze", "analyzeFoodImage"],
    ["label", "readNutritionLabel"],
  ]) {
    for (const [error, refunds] of [
      [unusableReply, 0],
      [rateLimited, 1],
    ]) {
      const refunded = [];
      const route = loadSource(`src/app/api/scan/${name}/route.ts`, {
        "~/lib/ai/availability": { aiUnavailableResponse: () => null },
        "~/lib/ai/food": {
          [call]: async () => {
            throw error;
          },
        },
        "~/lib/billing/scan-metering": {
          reserveScan: async () => ({ eventId: "scan" }),
          refundScan: async (id) => refunded.push(id),
          markAnalysisReady: async () => {},
        },
        "~/lib/supabase/server": {
          createClient: async () => ({
            auth: { getUser: async () => ({ data: { user: { id: "u" } } }) },
          }),
        },
        "~/lib/timezone": { getUserTimeZone: async () => "UTC" },
      });
      const response = await route.POST(
        new Request("https://example.com/api/scan", {
          method: "POST",
          body: JSON.stringify({ image: "data:image/jpeg;base64,AAAA" }),
        }),
      );
      assert.ok(response.status >= 400);
      assert.equal(refunded.length, refunds, `${name}: ${error.message}`);
    }
  }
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
  const cooldown = await premium.response.json();
  assert.equal(cooldown.code, "fair_use_cooldown");
  assert.equal(cooldown.retryAfterSeconds, 45);
  assert.doesNotMatch(cooldown.error, /threshold/);
});

test("free launch checkout refuses payments before reaching Stripe", async () => {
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
  assert.equal((await response.json()).code, "billing_off");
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
    let signUpOptions;
    const actions = loadSource("src/app/auth/actions.ts", {
      "next/navigation": {
        redirect(location) {
          throw new Error(location);
        },
      },
      "next/headers": {
        headers: async () => new Headers({ origin: "https://example.com" }),
      },
      "~/lib/supabase/server": {
        createClient: async () => ({
          auth: {
            signUp: async ({ options }) => {
              signUpOptions = options;
              return { data: { session }, error: null };
            },
          },
        }),
      },
    });
    const data = new FormData();
    data.set("email", "test@example.com");
    data.set("password", "test-only");
    await assert.rejects(actions.signup({}, data), (error) =>
      session
        ? error.message === "/dashboard"
        : error.message === "/login?message=check_email",
    );
    // The confirmation email must link back through the code exchange.
    assert.equal(
      signUpOptions.emailRedirectTo,
      "https://example.com/auth/callback?next=%2Fdashboard",
    );
  }
});

test("auth pages only show fixed messages, never text from the URL", async () => {
  const { authErrorMessage, authNoticeMessage, authErrorCode, AUTH_ERRORS } =
    loadSource("src/lib/auth-messages.ts");
  const crafted = "Your account is locked. Call support at 555-0100";
  assert.equal(authErrorMessage(crafted), AUTH_ERRORS.unknown);
  assert.equal(authNoticeMessage(crafted), null);
  assert.equal(authErrorMessage("constructor"), AUTH_ERRORS.unknown);
  assert.equal(authNoticeMessage("toString"), null);
  assert.equal(authErrorMessage(undefined), null);
  assert.equal(
    authErrorMessage("invalid_credentials"),
    AUTH_ERRORS.invalid_credentials,
  );
  assert.equal(authErrorCode({ code: "email_exists" }), "user_exists");
  assert.equal(authErrorCode({ status: 429 }), "rate_limited");
  assert.equal(
    authErrorCode({ name: "AuthRetryableFetchError", status: 0 }),
    "unavailable",
  );
  assert.equal(authErrorCode({ code: "something_new" }), "unknown");

  const actions = loadSource("src/app/auth/actions.ts", {
    "next/navigation": {
      redirect(location) {
        throw new Error(location);
      },
    },
    "next/headers": { headers: async () => new Headers() },
    "~/lib/supabase/server": {
      createClient: async () => ({
        auth: {
          signInWithPassword: async () => ({
            error: { code: "invalid_credentials", message: crafted },
          }),
        },
      }),
    },
  });
  const data = new FormData();
  data.set("email", "test@example.com");
  data.set("password", "wrong");
  // A failed sign-in stays on the form with a code and the typed email, never
  // the provider's own message text.
  const result = await actions.login({}, data);
  assert.equal(result.error, "invalid_credentials");
  assert.equal(result.email, "test@example.com");
  assert.ok(!JSON.stringify(result).includes(crafted));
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
  const bytes = new Uint8Array(await response.arrayBuffer());
  // UTF-8 byte-order mark, so Excel reads non-English dish names correctly.
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
  const csv = new TextDecoder().decode(bytes);
  assert.ok(csv.startsWith("date,time,dish_name,"));
  // 12:00 UTC is 05:00 the same day in Los Angeles.
  assert.ok(csv.includes('2026-10-26,05:00,"Dal, rice"'));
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
    "~/components/dashboard/calorie-ring",
    "~/components/dashboard/icons",
    "~/components/dashboard/meal-row",
    "~/components/motion/count-up",
    "~/components/dashboard/save-to-kitchen-button",
    "~/components/motion/spotlight-card",
    "~/components/trends/trends-chart",
    "~/app/(dashboard)/logs/delete-meal-button",
    "~/app/(dashboard)/logs/edit-meal-button",
    "./delete-meal-button",
    "./edit-meal-button",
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
    customer: "cus_owner",
  };
  const reconciled = [];
  let stripeShowsPaid = false;
  const route = loadSource("src/app/api/stripe/status/route.ts", {
    "~/lib/billing/reconcile": {
      reconcileSubscription: async (_stripe, customerId, userId) => {
        reconciled.push([customerId, userId]);
        if (stripeShowsPaid) premium = true;
      },
    },
    "~/lib/supabase/server": {
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user } }) },
      }),
    },
    "~/lib/billing/subscription": {
      fetchSubscription: async () => ({
        isPremium: premium,
        isFreeLaunch: false,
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
  // Paid session, webhook not here yet, Stripe not settled: keep syncing.
  assert.equal((await (await check()).json()).state, "syncing");
  assert.deepEqual(reconciled.at(-1), ["cus_owner", "owner"]);
  // Stripe shows the paid subscription: Premium applies without the webhook.
  stripeShowsPaid = true;
  const active = await check();
  assert.equal((await active.json()).state, "active");
  assert.equal(active.headers.get("cache-control"), "private, no-store");
  const calls = reconciled.length;
  assert.equal((await (await check()).json()).state, "active");
  assert.equal(reconciled.length, calls, "no reread once Premium is active");
  premium = false;
  stripeShowsPaid = false;
  session = { ...session, status: "open", payment_status: "unpaid" };
  assert.equal((await (await check()).json()).state, "pending");
  assert.equal(
    reconciled.length,
    calls,
    "unpaid sessions never trigger a reread",
  );
  session = { ...session, client_reference_id: "someone-else" };
  assert.equal((await check()).status, 404);
  user = null;
  assert.equal((await check()).status, 401);
});

test("checkout validates the plan and maps every checkout outcome", async () => {
  const calls = [];
  let outcome = {
    kind: "url",
    url: "https://checkout.stripe.com/c/pay/cs_test_1",
  };
  const route = loadSource("src/app/api/stripe/checkout/route.ts", {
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
    "~/lib/billing/checkout": {
      openCheckout: async (args) => {
        calls.push(args);
        return outcome;
      },
    },
    "~/lib/stripe": {
      getStripe: () => ({}),
      priceIdForPlan: (plan) => `price_${plan}`,
    },
  });
  const post = (plan) =>
    route.POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        body: JSON.stringify({ plan }),
      }),
    );
  assert.equal((await post("invalid")).status, 400);
  assert.equal(calls.length, 0);
  const ok = await post("monthly");
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).url, outcome.url);
  assert.equal(calls[0].plan, "monthly");
  assert.equal(calls[0].priceId, "price_monthly");
  assert.equal(calls[0].origin, "http://localhost");
  outcome = { kind: "busy" };
  const busy = await post("annual");
  assert.equal(busy.status, 409);
  assert.equal((await busy.json()).code, "checkout_in_progress");
  outcome = { kind: "subscribed" };
  const subscribed = await post("annual");
  assert.equal(subscribed.status, 400);
  assert.equal((await subscribed.json()).code, "already_premium");
  outcome = { kind: "no_profile" };
  assert.equal((await post("annual")).status, 400);
});

function checkoutHarness() {
  const state = {
    lease: null,
    recorded: { session_id: null, plan: null },
    customerId: null,
    sessions: new Map(),
    subscriptions: [],
    customers: 0,
    loseLease: false,
  };
  const admin = {
    rpc: async (name, args) => {
      if (name === "claim_checkout_lease") {
        if (state.lease) return { data: [], error: null };
        state.lease = args.p_token;
        return { data: [{ ...state.recorded }], error: null };
      }
      if (state.loseLease || state.lease !== args.p_token)
        return { data: false, error: null };
      state.lease = null;
      if (args.p_session_id)
        state.recorded = { session_id: args.p_session_id, plan: args.p_plan };
      return { data: true, error: null };
    },
    from: () => {
      let update;
      const query = {
        select: () => query,
        eq: () => query,
        is: () => query,
        update: (values) => {
          update = values;
          return query;
        },
        maybeSingle: async () => {
          if (update) state.customerId = update.stripe_customer_id;
          return {
            data: { stripe_customer_id: state.customerId },
            error: null,
          };
        },
      };
      return query;
    },
  };
  const stripe = {
    customers: { create: async () => ({ id: `cus_${++state.customers}` }) },
    subscriptions: {
      list: async function* () {
        yield* state.subscriptions;
      },
    },
    checkout: {
      sessions: {
        list: async function* ({ customer, status }) {
          for (const session of state.sessions.values())
            if (session.customer === customer && session.status === status)
              yield session;
        },
        retrieve: async (id) => state.sessions.get(id),
        expire: async (id) => {
          const session = state.sessions.get(id);
          if (session.status !== "open") throw new Error("not expirable");
          session.status = "expired";
          return session;
        },
        create: async (params, options) => {
          const id = `cs_test_${state.sessions.size + 1}`;
          const session = {
            id,
            status: "open",
            customer: params.customer,
            url: `https://checkout.stripe.com/c/pay/${id}`,
            expires_at: params.expires_at,
            params,
            options,
          };
          state.sessions.set(id, session);
          return session;
        },
      },
    },
  };
  const { openCheckout } = loadSource("src/lib/billing/checkout.ts", {
    "~/lib/supabase/admin": { createAdminClient: () => admin },
    "~/lib/stripe": { stripeCustomerExists: async () => true },
  });
  const open = (plan) =>
    openCheckout({
      stripe,
      userId: "owner",
      email: "test@example.com",
      plan,
      priceId: `price_${plan}`,
      origin: "http://localhost:3100",
    });
  const payable = () =>
    [...state.sessions.values()].filter((s) => s.status === "open");
  return { state, open, payable };
}

test("checkout links one customer and never leaves two payable sessions", async () => {
  const { state, open, payable } = checkoutHarness();
  const first = await open("monthly");
  assert.equal(first.kind, "url");
  assert.equal(state.customers, 1);
  assert.equal(state.customerId, "cus_1");
  const [session] = payable();
  assert.equal(session.params.customer, "cus_1");
  assert.equal(session.params.customer_email, undefined);
  assert.equal(session.params.client_reference_id, "owner");
  assert.ok(
    session.params.success_url.includes("session_id={CHECKOUT_SESSION_ID}"),
  );
  assert.ok(session.params.cancel_url.endsWith("checkout=canceled"));
  const lifetime = session.params.expires_at - Date.now() / 1000;
  assert.ok(lifetime > 30 * 60 && lifetime <= 31 * 60, `lifetime ${lifetime}`);
  assert.ok(!session.options.idempotencyKey.includes("owner"));

  // Another tab, same plan: the same session comes back; nothing new is created.
  assert.deepEqual(await open("monthly"), first);
  assert.equal(state.sessions.size, 1);

  // Another tab, other plan: the earlier session closes before a new one opens.
  const annual = await open("annual");
  assert.notEqual(annual.url, first.url);
  assert.deepEqual(
    payable().map((s) => s.params.line_items[0].price),
    ["price_annual"],
  );
  assert.equal(state.customers, 1);
});

test("checkout refuses while another request holds the lease or Stripe has a subscription", async () => {
  const { state, open, payable } = checkoutHarness();
  state.lease = "other-request";
  assert.equal((await open("monthly")).kind, "busy");
  assert.equal(state.sessions.size, 0);
  state.lease = null;

  await open("monthly");
  // The profile still says Free (delayed webhook), but Stripe has the subscription.
  state.subscriptions = [{ id: "sub_1", status: "active" }];
  assert.equal((await open("annual")).kind, "subscribed");
  assert.equal((await open("monthly")).kind, "subscribed");
  assert.equal(payable().length, 0);
  for (const status of [
    "past_due",
    "unpaid",
    "incomplete",
    "trialing",
    "paused",
  ]) {
    state.subscriptions = [{ id: "sub_1", status }];
    assert.equal((await open("monthly")).kind, "subscribed", status);
  }
  state.subscriptions = [{ id: "sub_1", status: "canceled" }];
  assert.equal((await open("monthly")).kind, "url");
});

test("checkout never hands out a session created after its lease was taken over", async () => {
  const { state, open, payable } = checkoutHarness();
  state.loseLease = true;
  assert.equal((await open("annual")).kind, "busy");
  assert.equal(state.sessions.size, 1);
  assert.equal(payable().length, 0);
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

test("only size-limited image data URLs are stored", () => {
  const { storableImage, MAX_STORED_IMAGE_LENGTH } = loadSource(
    "src/lib/image-limits.ts",
  );
  const photo = (length, type = "jpeg") =>
    `data:image/${type};base64,${"A".repeat(length - 19 - type.length)}`;
  assert.equal(photo(30_000).length, 30_000);
  assert.equal(storableImage(photo(30_000)), photo(30_000));
  assert.equal(
    storableImage(photo(MAX_STORED_IMAGE_LENGTH)),
    photo(MAX_STORED_IMAGE_LENGTH),
  );
  assert.equal(storableImage(photo(MAX_STORED_IMAGE_LENGTH + 1)), null);
  assert.equal(storableImage(photo(5_000, "png")), photo(5_000, "png"));
  assert.equal(storableImage(photo(5_000, "svg+xml")), null);
  assert.equal(storableImage("https://example.com/a.jpg"), null);
  assert.equal(storableImage(null), null);
  assert.equal(storableImage(undefined), null);
});

test("Premium is matched by product and billing interval, with price ids as fallback", () => {
  const load = (env) =>
    loadSource("src/lib/stripe.ts", {
      "~/env": { env },
      stripe: function Stripe() {},
    });
  const sub = (price) => ({ items: { data: [{ price }] } });
  const { planFromSubscription } = load({
    STRIPE_PREMIUM_PRODUCT: "prod_premium",
    STRIPE_PRICE_MONTHLY: "price_m",
    STRIPE_PRICE_ANNUAL: "price_a",
  });
  // A replaced/grandfathered price on the Premium product still maps.
  assert.equal(
    planFromSubscription(
      sub({
        id: "price_old",
        product: "prod_premium",
        recurring: { interval: "year" },
      }),
    ),
    "annual",
  );
  assert.equal(
    planFromSubscription(
      sub({
        id: "price_old2",
        product: { id: "prod_premium" },
        recurring: { interval: "month" },
      }),
    ),
    "monthly",
  );
  assert.equal(
    planFromSubscription(
      sub({
        id: "price_x",
        product: "prod_other",
        recurring: { interval: "month" },
      }),
    ),
    null,
  );
  const fallback = load({ STRIPE_PRICE_MONTHLY: "price_m" });
  assert.equal(
    fallback.planFromSubscription(
      sub({
        id: "price_m",
        product: "prod_any",
        recurring: { interval: "month" },
      }),
    ),
    "monthly",
  );
  assert.equal(
    fallback.planFromSubscription(
      sub({
        id: "price_new",
        product: "prod_any",
        recurring: { interval: "month" },
      }),
    ),
    null,
  );
});

test("a failed renewal keeps Premium features for the grace window only", () => {
  const { subscriptionAccess } = loadSource("src/lib/billing/reconcile.ts", {
    "~/lib/stripe": {},
    "~/lib/supabase/admin": {},
  });
  const day = 86_400;
  const created = 1_800_000_000;
  const now = (days) => (created + days * day) * 1000;
  const renewal = {
    billing_reason: "subscription_cycle",
    status: "open",
    created,
  };
  const pastDue = { status: "past_due", latest_invoice: renewal };
  const inGrace = subscriptionAccess(pastDue, now(6.9));
  assert.equal(inGrace.premium, true);
  assert.equal(Date.parse(inGrace.graceUntil), now(7));
  assert.equal(subscriptionAccess(pastDue, now(7.1)).premium, false);
  // A failed first payment never grants anything.
  assert.equal(
    subscriptionAccess(
      {
        status: "past_due",
        latest_invoice: {
          billing_reason: "subscription_create",
          status: "open",
          created,
        },
      },
      now(0),
    ).premium,
    false,
  );
  assert.deepEqual(
    { ...subscriptionAccess({ status: "active", latest_invoice: renewal }) },
    { premium: true, graceUntil: null },
  );
  for (const status of ["unpaid", "canceled", "incomplete_expired"])
    assert.equal(
      subscriptionAccess({ status, latest_invoice: renewal }).premium,
      false,
    );
});

test("grace period keeps Premium features but not unlimited scans, and ends at read time", async () => {
  const { fetchSubscription } = subscription(false);
  const read = (row) =>
    fetchSubscription(
      {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: row, error: null }),
            }),
          }),
        }),
      },
      "user",
    );
  const future = new Date(Date.now() + 3_600_000).toISOString();
  const past = new Date(Date.now() - 1000).toISOString();
  const grace = await read({
    is_premium: true,
    subscription_status: "past_due",
    grace_until: future,
  });
  assert.equal(grace.isPremium, true);
  assert.equal(grace.inGracePeriod, true);
  assert.equal(grace.unlimitedScans, false);
  assert.equal(grace.graceUntil, future);
  const expired = await read({
    is_premium: true,
    subscription_status: "past_due",
    grace_until: past,
  });
  assert.equal(expired.isPremium, false);
  assert.equal(expired.inGracePeriod, false);
  const active = await read({
    is_premium: true,
    subscription_status: "active",
    grace_until: null,
  });
  assert.equal(active.isPremium, true);
  assert.equal(active.unlimitedScans, true);
  assert.equal(active.inGracePeriod, false);
});

test("legal pages stay marked as drafts until their effective date and law are set", () => {
  const site = loadSource("src/lib/site.ts");
  assert.equal(
    site.LEGAL_IS_DRAFT,
    site.LEGAL.effectiveDate === null || site.LEGAL.governingState === null,
  );
});

// A stand-in for a Supabase query builder: every method chains, and awaiting
// it resolves to whatever `resolve(calls)` returns for the calls it recorded.
function fakeQuery(resolve) {
  const calls = [];
  const query = new Proxy(
    {},
    {
      get(_target, method) {
        if (method === "then") {
          return (onFulfilled) => onFulfilled(resolve(calls));
        }
        return (...args) => {
          calls.push([method, ...args]);
          return query;
        };
      },
    },
  );
  return query;
}

function callArg(calls, method) {
  return calls.find(([name]) => name === method)?.[1];
}

const timeOverrides = (isPremium) => ({
  "~/lib/billing/subscription": {
    fetchSubscription: async () => ({ isPremium }),
  },
  "~/lib/timezone": { getUserTimeZone: async () => "UTC" },
});

test("portions scale, round, and describe the amount eaten", () => {
  const portion = loadSource("src/lib/portion.ts");
  assert.equal(portion.formatPortion(0.5), "½");
  assert.equal(portion.formatPortion(1.5), "1½");
  assert.equal(portion.formatPortion(0.75), "¾");
  assert.equal(portion.formatPortion(2), "2");
  assert.equal(portion.formatPortion(1.3), "1.3");
  const scaled = portion.scaleNutrition(
    { calories: 333, protein: 10.04, carbs: 41, fat: 7.5, fiber: 3, sugar: 2 },
    1.5,
  );
  assert.equal(scaled.calories, 500);
  assert.equal(scaled.protein, 15.1);
  assert.equal(scaled.fat, 11.3);
  assert.equal(portion.describePortion("1 bowl", 1.5), "1½ × 1 bowl");
  assert.equal(portion.describePortion(null, 2), "2 × 1 serving");
  assert.equal(portion.describePortion("1 bowl", 1), "1 bowl");
  for (const bad of [0, -1, 10.5, Number.NaN]) {
    assert.equal(portion.isValidPortion(bad), false);
  }
  assert.equal(portion.isValidPortion(10), true);
});

test("manual entry derives calories from macros and flags likely typos", () => {
  const { caloriesFromMacros, caloriesLookOff } = loadSource(
    "src/lib/macro-calories.ts",
  );
  // 4 kcal/g protein and carbs, 9 kcal/g fat.
  assert.equal(
    caloriesFromMacros({ protein: 20, carbs: 30, fat: 10, fiber: 0 }),
    290,
  );
  // Fiber inside the carbs counts 2 kcal/g instead of 4.
  assert.equal(
    caloriesFromMacros({ protein: 20, carbs: 30, fat: 10, fiber: 5 }),
    280,
  );
  // Fiber can never count for more than the carbs it's part of.
  assert.equal(
    caloriesFromMacros({ protein: 0, carbs: 2, fat: 0, fiber: 10 }),
    4,
  );
  assert.equal(caloriesLookOff(500, 290), true);
  assert.equal(caloriesLookOff(300, 290), false);
  assert.equal(caloriesLookOff(0, 290), false);
});

test("meals log to earlier days but never the future, and free accounts stay within their window", async () => {
  const { mealDateBounds, dayInBounds } = loadSource("src/lib/meal-time.ts");
  const now = new Date("2026-11-24T10:00:00Z");
  const free = mealDateBounds("UTC", false, now);
  assert.deepEqual({ ...free }, { today: "2026-11-24", min: "2026-11-11" });
  assert.equal(mealDateBounds("UTC", true, now).min, null);
  assert.equal(dayInBounds("2026-11-11", free), true);
  assert.equal(dayInBounds("2026-11-10", free), false);
  assert.equal(dayInBounds("2026-11-25", free), false);

  const day = 86_400_000;
  const ago = (ms) => new Date(Date.now() - ms).toISOString();
  const freeTime = loadSource(
    "src/lib/meal-time-server.ts",
    timeOverrides(false),
  );
  const premiumTime = loadSource(
    "src/lib/meal-time-server.ts",
    timeOverrides(true),
  );
  assert.deepEqual(
    { ...(await freeTime.resolveEatenAt({}, "u", null)) },
    {
      ok: true,
      eatenAt: undefined,
    },
  );
  assert.equal((await freeTime.resolveEatenAt({}, "u", ago(3 * day))).ok, true);
  assert.match(
    (await freeTime.resolveEatenAt({}, "u", ago(-60 * 60 * 1000))).error,
    /future/,
  );
  assert.match(
    (await freeTime.resolveEatenAt({}, "u", ago(30 * day))).error,
    /14 days/,
  );
  assert.equal(
    (await premiumTime.resolveEatenAt({}, "u", ago(400 * day))).ok,
    true,
  );
  assert.equal(
    (await premiumTime.resolveEatenAt({}, "u", "not a date")).ok,
    false,
  );
});

test("editing a meal checks the numbers and the time before saving", async () => {
  let saved;
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: () =>
      fakeQuery((calls) => {
        saved = callArg(calls, "update");
        return { data: [{ id: "x" }], error: null };
      }),
  };
  const actions = loadSource("src/app/(dashboard)/logs/actions.ts", {
    ...timeOverrides(false),
    "next/cache": { revalidatePath() {} },
    "~/lib/supabase/server": { createClient: async () => client },
  });
  const meal = {
    id: "5f0c7a52-2f6d-4f39-9d55-0d5a1c1f6a10",
    name: "  Rajma chawal ",
    servingSummary: "",
    calories: 550,
    protein: 22,
    carbs: 80,
    fat: 14,
    fiber: 12,
    sugar: 4,
    eatenAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
  };

  const tooBig = await actions.updateMeal({ ...meal, calories: 30_000 });
  assert.match(tooBig.error, /Calories must be between/);
  const future = await actions.updateMeal({
    ...meal,
    eatenAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
  assert.match(future.error, /future/);
  assert.equal(saved, undefined);

  assert.equal((await actions.updateMeal(meal)).ok, true);
  assert.equal(saved.dish_name, "Rajma chawal");
  assert.equal(saved.serving_summary, null);
  assert.equal(saved.eaten_at, meal.eatenAt);
});

test("Kitchen re-logs scale the stored dish by the chosen portion", async () => {
  let inserted;
  const dish = {
    id: "5f0c7a52-2f6d-4f39-9d55-0d5a1c1f6a11",
    name: "Amma's dal",
    serving_summary: "1 bowl",
    calories: "240",
    protein: "12",
    carbs: "30",
    fat: "8",
    fiber: "6",
    sugar: "2",
    times_logged: 3,
  };
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: () =>
      fakeQuery((calls) => {
        const insert = callArg(calls, "insert");
        if (insert) inserted = insert;
        if (insert || callArg(calls, "update")) return { error: null };
        return { data: dish, error: null };
      }),
  };
  const actions = loadSource("src/app/(dashboard)/kitchen/actions.ts", {
    ...timeOverrides(false),
    "~/env": { env: { CHALLENGE_EDITION: "false" } },
    "~/lib/supabase/admin": { createAdminClient: () => ({}) },
    "next/cache": { revalidatePath() {} },
    "~/lib/supabase/server": { createClient: async () => client },
  });

  assert.equal(
    (await actions.logKitchenDish(dish.id, { portion: 0 })).ok,
    false,
  );
  assert.equal(inserted, undefined);

  assert.equal(
    (await actions.logKitchenDish(dish.id, { portion: 2 })).ok,
    true,
  );
  assert.equal(inserted.calories, 480);
  assert.equal(inserted.protein, 24);
  assert.equal(inserted.serving_summary, "2 × 1 bowl");
  // No day picked: the column default (now) applies.
  assert.equal(inserted.eaten_at, undefined);
});

test("landing visits count only on the live site and send nothing private", () => {
  const visits = loadSource("src/lib/visits.ts", {}, { URLSearchParams });
  for (const host of ["www.trackdesicalories.com", "trackdesicalories.com"]) {
    assert.equal(visits.countsVisits(host), true);
  }
  for (const host of [
    "localhost",
    "track-desi-calories-git-x.vercel.app",
    "trackdesicalories.com.evil.test",
  ]) {
    assert.equal(visits.countsVisits(host), false);
  }

  const sent = (visit) =>
    Object.fromEntries(
      new URL(
        visits.visitUrl({
          referrer: "",
          search: "",
          screenWidth: 390,
          automated: false,
          ...visit,
        }),
      ).searchParams,
    );
  const base = {
    p: "/trackdesicalories.com",
    t: "TrackDesiCalories landing page",
    s: "390",
    b: "0",
  };
  assert.deepEqual(sent({}), base);
  assert.deepEqual(
    sent({
      referrer: "https://example.com/post?user=sam",
      search: "?account=deleted&email=sam@example.com&ref=reddit",
    }),
    { ...base, r: "https://example.com/post", q: "?ref=reddit" },
  );
  assert.deepEqual(
    sent({ referrer: "https://www.trackdesicalories.com/login" }),
    base,
  );
  assert.equal(sent({ automated: true }).b, "153");
});

test("a dropped visit is retried until it gets through, then stops", async () => {
  const attempt = async (failures) => {
    let calls = 0;
    const waits = [];
    const visits = loadSource(
      "src/lib/visits.ts",
      {},
      {
        URLSearchParams,
        fetch: async () => {
          calls++;
          if (calls <= failures) throw new TypeError("Failed to fetch");
        },
      },
    );
    const ok = await visits.sendVisit("https://count.test/", async (ms) => {
      waits.push(ms);
    });
    return { ok, calls, waits: waits.length };
  };
  assert.deepEqual(await attempt(0), { ok: true, calls: 1, waits: 0 });
  assert.deepEqual(await attempt(2), { ok: true, calls: 3, waits: 2 });
  assert.deepEqual(await attempt(99), { ok: false, calls: 7, waits: 6 });
});

test("the owner's browser can opt out of visit counts and back in", () => {
  const saved = new Map();
  const visits = loadSource(
    "src/lib/visits.ts",
    {},
    {
      alert() {},
      localStorage: {
        getItem: (key) => saved.get(key) ?? null,
        setItem: (key, value) => saved.set(key, value),
        removeItem: (key) => saved.delete(key),
      },
    },
  );
  assert.equal(visits.ownerOptedOut(""), false);
  assert.equal(visits.ownerOptedOut("#toggle-goatcounter"), true);
  assert.equal(visits.ownerOptedOut(""), true);
  assert.equal(visits.ownerOptedOut("#toggle-goatcounter"), false);
  assert.equal(visits.ownerOptedOut(""), false);
});
