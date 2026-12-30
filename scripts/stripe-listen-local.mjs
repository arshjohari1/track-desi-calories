import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseEnv } from "node:util";
import Stripe from "stripe";

assert.equal(
  new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin,
  "http://127.0.0.1:55321",
);
assert.match(process.env.STRIPE_SECRET_KEY ?? "", /^(sk|rk)_test_/);
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
for await (const endpoint of stripe.webhookEndpoints.list({ limit: 100 })) {
  assert.equal(
    endpoint.status,
    "disabled",
    "Isolate hosted test webhook endpoints before using this local rehearsal.",
  );
}
const root = path.resolve(import.meta.dirname, "..");
const envPath = path.join(root, ".codex/commercial/.env.local");
const env = {
  ...process.env,
  STRIPE_API_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_NO_AUTO_UPDATE: "1",
};
const events = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
  "subscription_schedule.created",
  "subscription_schedule.updated",
  "subscription_schedule.released",
  "subscription_schedule.canceled",
  "subscription_schedule.completed",
].join(",");
const baseArgs = [
  "listen",
  "--skip-update",
  "--events-from",
  "@self",
  "--events",
  events,
  "--latest",
];

const secret = await new Promise((resolve, reject) => {
  const child = spawn("stripe", [...baseArgs, "--print-secret"], {
    env,
    cwd: root,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (data) => {
    output += data;
  });
  child.stderr.on("data", (data) => {
    output += data;
  });
  child.on("error", reject);
  child.on("close", (code) => {
    const match = output.match(/whsec_[A-Za-z0-9_]+/);
    if (code === 0 && match) resolve(match[0]);
    else
      reject(
        new Error(
          "Stripe CLI could not initialize the local test listener. Check that Stripe CLI is installed and the test key is valid.",
        ),
      );
  });
});
const local = parseEnv(await readFile(envPath, "utf8"));
local.STRIPE_WEBHOOK_SECRET = secret;
await writeFile(
  envPath,
  `${Object.entries(local)
    .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
    .join("\n")}\n`,
);
console.log(
  "Local signing secret saved securely. Start or restart pnpm dev:commercial to load it.",
);
console.log(
  "Forwarding only Stripe test billing events to http://127.0.0.1:3100/api/stripe/webhook. Ctrl+C stops forwarding.",
);
const child = spawn(
  "stripe",
  [...baseArgs, "--forward-to", "http://127.0.0.1:3100/api/stripe/webhook"],
  { env, cwd: root, windowsHide: true, stdio: ["inherit", "pipe", "pipe"] },
);
// Never print the signing secret, even if CLI messages arrive in split chunks.
function forward(stream, target) {
  let pending = "";
  stream.on("data", (chunk) => {
    pending += chunk;
    const lines = pending.split(/\r?\n/);
    pending = lines.pop();
    for (const line of lines)
      target.write(
        `${line.replace(/whsec_[A-Za-z0-9_]+/g, "[local signing secret]")}\n`,
      );
  });
  stream.on("end", () => {
    if (pending)
      target.write(
        pending.replace(/whsec_[A-Za-z0-9_]+/g, "[local signing secret]"),
      );
  });
}
forward(child.stdout, process.stdout);
forward(child.stderr, process.stderr);
child.on("error", () => {
  console.error("Local Stripe listener could not start.");
  process.exitCode = 1;
});
child.on("close", (code) => {
  process.exitCode = code ?? 1;
});
