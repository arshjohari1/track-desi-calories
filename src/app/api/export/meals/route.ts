import { NextResponse } from "next/server";
import { fetchSubscription } from "~/lib/billing/subscription";
import { toDateParam } from "~/lib/date";
import { fetchMealBatches } from "~/lib/meals";
import { createClient } from "~/lib/supabase/server";
import { getUserTimeZone } from "~/lib/timezone";

export const runtime = "nodejs";

/** Escape CSV syntax and keep user-entered text from becoming a spreadsheet formula. */
function csvCell(value: string | number): string {
  const raw = String(value);
  const s =
    typeof value === "string" && /^\s*[=+@-]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Export the signed-in user's meal history as CSV. Premium-only — it's part of
 * the paid analytics/history tier.
 */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const subscription = await fetchSubscription(supabase, user.id);
  if (!subscription.isPremium) {
    return NextResponse.json(
      { error: "Data export is a Premium feature." },
      { status: 403 },
    );
  }

  const timeZone = await getUserTimeZone();

  // Local date and time first (what people sort and filter by in a
  // spreadsheet), with the exact UTC instant kept at the end.
  const timeFormat = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const header = [
    "date",
    "time",
    "dish_name",
    "serving",
    "cuisine",
    "calories",
    "protein_g",
    "carbs_g",
    "fat_g",
    "fiber_g",
    "sugar_g",
    "confidence",
    "eaten_at_utc",
  ];

  const lines = [header.map(csvCell).join(",")];
  try {
    for await (const meals of fetchMealBatches(supabase, user.id)) {
      for (const m of meals) {
        lines.push(
          [
            toDateParam(new Date(m.eatenAt), timeZone),
            timeFormat.format(new Date(m.eatenAt)),
            m.dishName,
            m.servingSummary ?? "",
            m.cuisine ?? "",
            m.calories,
            m.protein,
            m.carbs,
            m.fat,
            m.fiber,
            m.sugar,
            m.confidence ?? "",
            m.eatenAt,
          ]
            .map(csvCell)
            .join(","),
        );
      }
    }
  } catch (error) {
    console.error("[export/meals]", error);
    return NextResponse.json(
      { error: "Couldn't export your meal history. Please try again." },
      { status: 503 },
    );
  }
  // The byte-order mark tells Excel the file is UTF-8; without it, dish names
  // with accents or non-Latin script open as garbled characters.
  const csv = `﻿${lines.join("\r\n")}`;
  const today = toDateParam(new Date(), timeZone);

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="trackdesi-meals-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
