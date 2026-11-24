import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { FREE_HISTORY_DAYS } from "~/lib/billing/constants";
import { fetchSubscription } from "~/lib/billing/subscription";
import { recentHistoryStart } from "~/lib/date";
import { FREE_LOG_WINDOW_MESSAGE, FUTURE_TOLERANCE_MS } from "~/lib/meal-time";
import { getUserTimeZone } from "~/lib/timezone";

export type EatenAtResult =
  | { ok: true; eatenAt: string | undefined }
  | { ok: false; error: string };

/**
 * Check a client-supplied "eaten at" time. Undefined/null means now (the
 * column default). Rejects the future and, on the free plan, anything before
 * the visible history window.
 */
export async function resolveEatenAt(
  supabase: SupabaseClient,
  userId: string,
  raw: string | null | undefined,
): Promise<EatenAtResult> {
  if (!raw) return { ok: true, eatenAt: undefined };

  const instant = new Date(raw);
  if (Number.isNaN(instant.getTime()) || instant.getUTCFullYear() < 2000) {
    return { ok: false, error: "That date doesn't look right." };
  }
  if (instant.getTime() > Date.now() + FUTURE_TOLERANCE_MS) {
    return { ok: false, error: "You can't log a meal in the future." };
  }

  const { isPremium } = await fetchSubscription(supabase, userId);
  if (!isPremium) {
    const windowStart = recentHistoryStart(
      await getUserTimeZone(),
      FREE_HISTORY_DAYS,
    );
    if (instant < windowStart) {
      return { ok: false, error: FREE_LOG_WINDOW_MESSAGE };
    }
  }
  return { ok: true, eatenAt: instant.toISOString() };
}
