"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { storableImage } from "~/lib/image-limits";
import {
  MAX_MACRO_GRAMS,
  MAX_MEAL_CALORIES,
  mealFieldError,
} from "~/lib/meal-limits";
import { resolveEatenAt } from "~/lib/meal-time-server";
import { createClient } from "~/lib/supabase/server";

export type LogMealResult = { ok: true } | { ok: false; error: string };

// Mirrors the fields the scan flow already has on the result screen. The image
// is the same compressed data URL that was sent to the AI, or null if we somehow
// lost it. Generous numeric ceilings just guard against garbage, not real meals.
const logMealSchema = z.object({
  image: z.string().max(1_000_000).nullable(),
  dishName: z.string().min(1).max(200),
  servingSummary: z.string().max(500).nullable(),
  cuisine: z.string().max(120).nullable(),
  isSouthAsian: z.boolean(),
  calories: z.number().min(0).max(MAX_MEAL_CALORIES),
  protein: z.number().min(0).max(MAX_MACRO_GRAMS),
  carbs: z.number().min(0).max(MAX_MACRO_GRAMS),
  fat: z.number().min(0).max(MAX_MACRO_GRAMS),
  fiber: z.number().min(0).max(MAX_MACRO_GRAMS),
  sugar: z.number().min(0).max(MAX_MACRO_GRAMS),
  confidence: z.enum(["low", "medium", "high"]),
  assumptions: z.array(z.string()).max(20),
  tip: z.string().max(2000).nullable(),
  /** When it was eaten (ISO); omitted or null means now. */
  eatenAt: z.string().max(40).nullable().optional(),
});

export type LogMealInput = z.infer<typeof logMealSchema>;

/** Persist a scanned meal so it shows up in the tracker, recent meals, and logs. */
export async function logMeal(input: LogMealInput): Promise<LogMealResult> {
  const parsed = logMealSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        mealFieldError(parsed.error.issues[0]?.path[0]) ??
        "Some details of this meal are missing. Please try again.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "You need to be signed in to log a meal." };
  }

  const m = parsed.data;
  const when = await resolveEatenAt(supabase, user.id, m.eatenAt);
  if (!when.ok) return { ok: false, error: when.error };

  const { error } = await supabase.from("meals").insert({
    user_id: user.id,
    // Undefined lets the column default (now) apply.
    eaten_at: when.eatenAt,
    dish_name: m.dishName,
    serving_summary: m.servingSummary,
    cuisine: m.cuisine,
    is_south_asian: m.isSouthAsian,
    image_url: storableImage(m.image),
    calories: m.calories,
    protein: m.protein,
    carbs: m.carbs,
    fat: m.fat,
    fiber: m.fiber,
    sugar: m.sugar,
    confidence: m.confidence,
    assumptions: m.assumptions,
    tip: m.tip,
  });

  if (error) {
    console.error("[logMeal]", error);
    return { ok: false, error: "Couldn't save this meal. Please try again." };
  }

  // Refresh the tracker and history so the new meal shows up immediately.
  revalidatePath("/dashboard");
  revalidatePath("/logs");
  revalidatePath("/trends");
  return { ok: true };
}
