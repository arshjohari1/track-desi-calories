import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseEnv } from "node:util";

const root = path.resolve(import.meta.dirname, "..");
const workspace = path.join(root, ".codex/commercial");
const envPath = path.join(workspace, ".env.local");
const cli = path.join(root, "node_modules/supabase/dist/supabase.js");

function run(args, { env = process.env, capture = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: root,
      env,
      stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`Local command failed (${code}). ${stderr}`));
    });
  });
}

async function optionalEnv(filename) {
  try {
    return parseEnv(await readFile(filename, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

function assertLocal(env) {
  const url = new URL(env.NEXT_PUBLIC_SUPABASE_URL);
  if (url.origin !== "http://127.0.0.1:55321") {
    throw new Error(
      "Commercial development requires its isolated local backend.",
    );
  }
  if (env.STRIPE_SECRET_KEY && !/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY)) {
    throw new Error("Commercial development refuses live Stripe credentials.");
  }
  if (env.CHALLENGE_EDITION !== "false") {
    throw new Error(
      "Commercial development must exercise the Free/Premium tiers.",
    );
  }
}

async function setup() {
  const supabase = path.join(workspace, "supabase");
  await mkdir(supabase, { recursive: true });
  const config = (
    await readFile(path.join(root, "supabase/config.toml"), "utf8")
  )
    .replace(/^project_id = .*/m, 'project_id = "tdc-commercial-local"')
    .replace(/\b543\d{2}\b/g, (port) => String(Number(port) + 1000))
    .replace(/127\.0\.0\.1:3000/g, "127.0.0.1:3100")
    .replace(
      'additional_redirect_urls = ["https://127.0.0.1:3100"]',
      'additional_redirect_urls = ["http://127.0.0.1:3100/auth/callback"]',
    )
    .replace("inspector_port = 8083", "inspector_port = 8183")
    .replace(/(\[db.seed\][\s\S]*?)enabled = true/, "$1enabled = false");
  await writeFile(path.join(supabase, "config.toml"), config);
  await cp(
    path.join(root, "supabase/migrations"),
    path.join(supabase, "migrations"),
    {
      recursive: true,
    },
  );
  console.log(
    "Starting isolated Supabase (tdc-commercial-local, ports 55320–55329)…",
  );
  await run(
    [
      cli,
      "start",
      "--workdir",
      workspace,
      "--exclude",
      "realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor",
    ],
    { capture: true },
  );
  await run([cli, "migration", "up", "--local", "--workdir", workspace], {
    capture: true,
  });
  const status = JSON.parse(
    await run([cli, "status", "--workdir", workspace, "-o", "json"], {
      capture: true,
    }),
  );
  const source = await optionalEnv(path.join(root, ".env.local"));
  const previous = await optionalEnv(envPath);
  const stripeKey =
    previous.STRIPE_SECRET_KEY || source.STRIPE_SECRET_KEY || "";
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
    CHALLENGE_EDITION: "false",
    // Real AI requests are outside the billing rehearsal. Never inherit its paid key.
    AI_GATEWAY_API_KEY: "local-billing-rehearsal-no-ai",
    STRIPE_SECRET_KEY: stripeKey,
    STRIPE_WEBHOOK_SECRET:
      previous.STRIPE_WEBHOOK_SECRET ||
      `whsec_${randomBytes(32).toString("hex")}`,
    STRIPE_PRICE_MONTHLY:
      previous.STRIPE_PRICE_MONTHLY || source.STRIPE_PRICE_MONTHLY || "",
    STRIPE_PRICE_ANNUAL:
      previous.STRIPE_PRICE_ANNUAL || source.STRIPE_PRICE_ANNUAL || "",
    STRIPE_PREMIUM_PRODUCT:
      previous.STRIPE_PREMIUM_PRODUCT || source.STRIPE_PREMIUM_PRODUCT || "",
    SKIP_ENV_VALIDATION: "",
  };
  assertLocal(env);
  for (const key of [
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  ]) {
    if (!env[key]) throw new Error(`Local Supabase did not return ${key}.`);
  }
  await writeFile(
    envPath,
    `${Object.entries(env)
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
      .join("\n")}\n`,
  );
  console.log(
    "Local backend ready. Credentials saved in ignored .codex/commercial/.env.local.",
  );
  console.log(
    "Run pnpm dev:commercial for http://127.0.0.1:3100; pnpm test:billing for tier checks.",
  );
}

try {
  const command = process.argv[2];
  if (command === "setup") {
    await setup();
  } else if (command === "stop") {
    await run(
      [
        cli,
        "stop",
        "--project-id",
        "tdc-commercial-local",
        "--workdir",
        workspace,
      ],
      { capture: true },
    );
    console.log("Stopped commercial Supabase; local data preserved.");
  } else if (
    [
      "dev",
      "dev-ai",
      "test",
      "stripe",
      "listen",
      "seed",
      "build",
      "portal",
    ].includes(command)
  ) {
    const local = await optionalEnv(envPath);
    if (!local.NEXT_PUBLIC_SUPABASE_URL)
      throw new Error("Run pnpm commercial:setup first.");
    assertLocal(local);
    const env = { ...process.env, ...local };
    // Opt-in only: `dev-ai` runs the same local stack but with the real AI
    // Gateway key from .env.local, so meal and label scans work. Every scan
    // then spends real AI Gateway credits. Plain `dev` keeps the no-AI
    // placeholder, which the scan routes now report as "AI scanning is off".
    if (command === "dev-ai") {
      const source = await optionalEnv(path.join(root, ".env.local"));
      if (!source.AI_GATEWAY_API_KEY)
        throw new Error("dev-ai needs AI_GATEWAY_API_KEY in .env.local.");
      env.AI_GATEWAY_API_KEY = source.AI_GATEWAY_API_KEY;
    }
    const commands = {
      dev: [
        path.join(root, "node_modules/next/dist/bin/next"),
        "dev",
        "--hostname",
        "127.0.0.1",
        "--port",
        "3100",
      ],
      test: [path.join(root, "scripts/billing.integration.mjs")],
      stripe: [path.join(root, "scripts/stripe.integration.mjs")],
      listen: [path.join(root, "scripts/stripe-listen-local.mjs")],
      seed: [path.join(root, "scripts/seed-commercial.mjs")],
      portal: [path.join(root, "scripts/stripe-portal-config.mjs")],
      build: [path.join(root, "node_modules/next/dist/bin/next"), "build"],
    };
    await run(commands[command === "dev-ai" ? "dev" : command], { env });
  } else {
    throw new Error(
      "Usage: node scripts/commercial-local.mjs setup|dev|dev-ai|test|stripe|listen|seed|build|portal|stop",
    );
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
