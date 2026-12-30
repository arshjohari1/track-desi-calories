import "server-only";

import { NextResponse } from "next/server";
import { env } from "~/env";

/**
 * The placeholder key the local billing rehearsal (`pnpm dev:commercial`)
 * runs with. That stack deliberately never inherits the paid AI Gateway key,
 * so every scan used to fail at the gateway with a 401 — which surfaced as the
 * generic "Something went wrong", with nothing saying AI was simply switched
 * off. Keep in sync with scripts/commercial-local.mjs.
 */
export const LOCAL_NO_AI_KEY = "local-billing-rehearsal-no-ai";

/**
 * A ready 503 when AI scanning is switched off in this environment, or null
 * when scans can go ahead. Routes call it before reserving a scan, so a
 * disabled environment never uses up anyone's daily allowance.
 */
export function aiUnavailableResponse(): NextResponse | null {
  if ((env.AI_GATEWAY_API_KEY ?? "") !== LOCAL_NO_AI_KEY) return null;
  return NextResponse.json(
    {
      error:
        "AI scanning is turned off in this local test environment. Restart it with `pnpm dev:commercial:ai` to use real AI scans.",
      code: "ai_disabled",
    },
    { status: 503 },
  );
}
