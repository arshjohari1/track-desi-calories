import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const root = path.resolve(import.meta.dirname, "..");
assert.equal(
  new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin,
  "http://127.0.0.1:55321",
);
const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const filename = path.join(root, ".codex/commercial/demo-accounts.json");
let accounts = [];
try {
  accounts = JSON.parse(await readFile(filename, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
function check(result) {
  assert.equal(result.error, null, result.error?.message);
  return result.data;
}
for (const plan of ["free", "premium"]) {
  let account = accounts.find((entry) => entry.plan === plan);
  if (!account || (await admin.auth.admin.getUserById(account.id)).error) {
    const email = `${plan}@tdc.example`;
    // Only disposable localhost accounts use this published fixture password.
    const password = "Local-only-TDC-2026!";
    const { user } = check(
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: `${plan === "free" ? "Free" : "Premium"} Local Demo`,
        },
      }),
    );
    account = { plan, id: user.id, email, password };
    accounts = accounts.filter((entry) => entry.plan !== plan);
    accounts.push(account);
    // Persist immediately so an interrupted seed can be resumed without duplicates.
    await writeFile(filename, JSON.stringify(accounts, null, 2));
  }
  // The fixture owns only these named accounts in the isolated local project.
  const local = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  check(await local.auth.signInWithPassword(account));
  check(
    await local.from("profiles").upsert({
      id: account.id,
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
  check(
    await admin
      .from("profiles")
      .update({
        is_premium: plan === "premium",
        subscription_status: plan === "premium" ? "active" : null,
        plan: plan === "premium" ? "annual" : null,
      })
      .eq("id", account.id),
  );
  if (!check(await local.from("meals").select("id").limit(1)).length) {
    check(
      await local.from("meals").insert(
        Array.from({ length: 30 }, (_, day) => ({
          user_id: account.id,
          dish_name: day % 2 ? "Demo: dal and roti" : "Demo: vegetable biryani",
          serving_summary: "Sample portion",
          calories: day % 2 ? 520 : 640,
          protein: 20,
          carbs: 80,
          fat: 15,
          fiber: 8,
          sugar: 4,
          confidence: "medium",
          assumptions: ["Sample data for local development only."],
          eaten_at: new Date(Date.now() - day * 86400000).toISOString(),
        })),
      ),
    );
  }
}
console.log(
  "Local Free and Premium demo accounts ready. Login details are in ignored .codex/commercial/demo-accounts.json.",
);
