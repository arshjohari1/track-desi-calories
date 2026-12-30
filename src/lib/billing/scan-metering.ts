import "server-only";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { endOfDay, isValidTimeZone, startOfDay } from "~/lib/date";
import { createAdminClient } from "~/lib/supabase/admin";
import {
  FREE_DAILY_SCANS,
  PREMIUM_FAIR_USE_SCANS_PER_MONTH,
} from "./constants";

type ScanResult = { eventId: string } | { response: NextResponse };

export type ScanUsage = {
  used: number | null;
  resetsAt: string | null;
  timeZone: string;
};

export async function fetchScanUsage(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
): Promise<ScanUsage> {
  const { data, error: zoneError } = await supabase
    .from("scan_quota_timezones")
    .select("time_zone")
    .eq("user_id", userId)
    .maybeSingle();
  if (zoneError) {
    console.error("[scan/quota-timezone]", zoneError);
    return { used: null, resetsAt: null, timeZone };
  }
  const zone = isValidTimeZone(data?.time_zone) ? data.time_zone : timeZone;
  const now = new Date();
  const { count, error } = await supabase
    .from("scan_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", startOfDay(zone, now).toISOString())
    .lt("created_at", endOfDay(zone, now).toISOString());

  if (error) {
    console.error("[scan/quota-count]", error);
    return { used: null, resetsAt: null, timeZone: zone };
  }
  return {
    used: count,
    resetsAt: endOfDay(zone, now).toISOString(),
    timeZone: zone,
  };
}

export async function countScansToday(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
): Promise<number | null> {
  return (await fetchScanUsage(supabase, userId, timeZone)).used;
}

function imageDigest(image: string): string {
  return createHash("sha256").update(image).digest("hex");
}

export async function reserveScan(
  userId: string,
  type: "meal" | "label",
  timeZone: string,
  image: string,
): Promise<ScanResult> {
  try {
    const { data, error } = await createAdminClient()
      .rpc("reserve_scan", {
        p_user_id: userId,
        p_type: type,
        p_time_zone: timeZone,
        p_image_digest: type === "meal" ? imageDigest(image) : null,
        // Never bypass the quota, including while billing is off.
        p_challenge: false,
        p_free_limit: FREE_DAILY_SCANS,
        p_fair_use_limit: PREMIUM_FAIR_USE_SCANS_PER_MONTH,
      })
      .single<{ event_id: string | null; retry_after_seconds: number }>();
    if (error || !data) throw error ?? new Error("Missing scan reservation");
    if (data.event_id) return { eventId: data.event_id };

    if (data.retry_after_seconds > 0) {
      const minutes = Math.ceil(data.retry_after_seconds / 60);
      return {
        response: NextResponse.json(
          {
            error: `You've scanned a lot this month, so Premium scans are spaced 15 minutes apart. Your next scan is ready in about ${minutes} min.`,
            code: "fair_use_cooldown",
            retryAfterSeconds: data.retry_after_seconds,
          },
          {
            status: 429,
            headers: { "Retry-After": String(data.retry_after_seconds) },
          },
        ),
      };
    }
    return {
      response: NextResponse.json(
        {
          error: `You've used your ${FREE_DAILY_SCANS} free scans for today. They reset at midnight.`,
          code: "scan_limit",
          used: FREE_DAILY_SCANS,
          limit: FREE_DAILY_SCANS,
        },
        { status: 402 },
      ),
    };
  } catch (error) {
    console.error("[scan/reserve]", error);
    return {
      response: NextResponse.json(
        { error: "Scan limits are temporarily unavailable. Please try again." },
        { status: 503 },
      ),
    };
  }
}

export async function markAnalysisReady(eventId: string): Promise<void> {
  const { error } = await createAdminClient()
    .from("scan_events")
    .update({ analysis_ready: true })
    .eq("id", eventId);
  if (error) throw error;
}

export async function refundScan(eventId: string): Promise<void> {
  try {
    const { error } = await createAdminClient()
      .from("scan_events")
      .delete()
      .eq("id", eventId);
    if (error) console.error("[scan/refund]", error);
  } catch (error) {
    console.error("[scan/refund]", error);
  }
}

export async function beginEstimate(
  userId: string,
  scanId: string,
  image: string,
): Promise<number | null> {
  const { data, error } = await createAdminClient().rpc("begin_scan_estimate", {
    p_user_id: userId,
    p_scan_id: scanId,
    p_image_digest: imageDigest(image),
  });
  if (error) throw error;
  return typeof data === "number" ? data : null;
}

export async function finishEstimate(
  scanId: string,
  attempt: number,
): Promise<void> {
  try {
    const { error } = await createAdminClient()
      .from("scan_events")
      .update({ estimate_started_at: null })
      .eq("id", scanId)
      .eq("estimate_attempts", attempt);
    if (error) console.error("[scan/finish-estimate]", error);
  } catch (error) {
    console.error("[scan/finish-estimate]", error);
  }
}
