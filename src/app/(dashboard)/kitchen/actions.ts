"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { env } from "~/env";
import {
  FREE_HISTORY_DAYS,
  FREE_KITCHEN_DISHES,
} from "~/lib/billing/constants";
import { fetchSubscription } from "~/lib/billing/subscription";
import { parseDateParam, recentHistoryStart, toDateParam } from "~/lib/date";
import { storableImage } from "~/lib/image-limits";
import {
  MAX_MACRO_GRAMS,
  MAX_MEAL_CALORIES,
  mealFieldError,
  withinMealLimits,
} from "~/lib/meal-limits";
import { resolveEatenAt } from "~/lib/meal-time-server";
import { editableNutritionSchema } from "~/lib/nutrition-schema";
import {
  describePortion,
  isValidPortion,
  MAX_PORTION,
  MIN_PORTION,
  scaleNutrition,
} from "~/lib/portion";
import { createAdminClient } from "~/lib/supabase/admin";
import { createClient } from "~/lib/supabase/server";
import { getUserTimeZone } from "~/lib/timezone";

export type KitchenResult =
  | { ok: true }
  | { ok: false; error: string; code?: "duplicate" | "limit" };

async function insertKitchenDish(
  userId: string,
  dish: Record<string, unknown>,
): Promise<KitchenResult> {
  try {
    const { data, error } = await createAdminClient().rpc("save_kitchen_dish", {
      p_user_id: userId,
      p_dish: dish,
      p_challenge: env.CHALLENGE_EDITION === "true",
      p_free_limit: FREE_KITCHEN_DISHES,
    });
    if (error?.code === UNIQUE_VIOLATION) {
      return { ok: false, error: DUPLICATE_MESSAGE, code: "duplicate" };
    }
    if (error) throw error;
    if (data === false) {
      return {
        ok: false,
        code: "limit",
        error: `Your free plan saves up to ${FREE_KITCHEN_DISHES} dishes. Go Premium for an unlimited Kitchen.`,
      };
    }
    if (data !== true) throw new Error("Missing Kitchen save result");
  } catch (error) {
    console.error("[saveKitchenDish]", error);
    return { ok: false, error: "Couldn't save this dish. Please try again." };
  }
  revalidatePath("/kitchen");
  revalidatePath("/dashboard");
  return { ok: true };
}

/** Postgres unique_violation — the (user_id, lower(name)) index rejected a dupe. */
const UNIQUE_VIOLATION = "23505";

const DUPLICATE_MESSAGE =
  "You already have a dish with that name. Try a different one.";

/**
 * Mirrors what the scan and label result screens already hold. `thumbUrl` is
 * the display-sized copy the flows generate at file-select — never the
 * full-size image sent to the AI.
 */
const saveDishSchema = z.object({
  name: z.string().min(1).max(200),
  source: z.enum(["photo", "label"]),
  thumbUrl: z.string().max(1_000_000).nullable(),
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
  prepAnswers: z
    .array(
      z.object({
        question: z.string().max(500),
        answer: z.string().max(500),
      }),
    )
    .max(20),
  assumptions: z.array(z.string()).max(20),
  tip: z.string().max(2000).nullable(),
});

export type SaveDishInput = z.infer<typeof saveDishSchema>;

/** Save a finished scan to the Kitchen so it can be re-logged without AI calls. */
export async function saveDishToKitchen(
  input: SaveDishInput,
): Promise<KitchenResult> {
  const parsed = saveDishSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        mealFieldError(parsed.error.issues[0]?.path[0]) ??
        "Some details of this dish are missing. Please try again.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "You need to be signed in to save a dish." };
  }

  const d = parsed.data;
  return insertKitchenDish(user.id, {
    name: d.name.trim(),
    source: d.source,
    cuisine: d.cuisine,
    is_south_asian: d.isSouthAsian,
    thumb_url: storableImage(d.thumbUrl),
    serving_summary: d.servingSummary,
    calories: d.calories,
    protein: d.protein,
    carbs: d.carbs,
    fat: d.fat,
    fiber: d.fiber,
    sugar: d.sugar,
    confidence: d.confidence,
    prep_answers: d.prepAnswers,
    assumptions: d.assumptions,
    tip: d.tip,
  });
}

const saveMealSchema = z.object({
  mealId: z.string().uuid(),
  name: z.string().min(1).max(200),
});

/**
 * Save an already-logged meal to the Kitchen.
 *
 * Takes only the meal id and reads the row server-side: a logged meal already
 * *is* a snapshot (name, macros, image, portion), so there's no reason to make
 * the browser re-upload a payload it already sent — especially the image.
 *
 * `prep_answers` is empty here — the scan's questions are long gone by the time
 * a meal reaches the logs — so the dish card falls back to its assumptions.
 */
export async function saveMealToKitchen(
  mealId: string,
  name: string,
): Promise<KitchenResult> {
  const parsed = saveMealSchema.safeParse({ mealId, name });
  if (!parsed.success) {
    return { ok: false, error: "That meal can't be saved. Please try again." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "You need to be signed in to save a dish." };
  }

  const [{ isPremium }, timeZone] = await Promise.all([
    fetchSubscription(supabase, user.id),
    getUserTimeZone(),
  ]);
  let mealQuery = supabase
    .from("meals")
    .select(
      "dish_name, serving_summary, cuisine, is_south_asian, image_url, calories, protein, carbs, fat, fiber, sugar, confidence, assumptions, tip",
    )
    .eq("id", parsed.data.mealId)
    .eq("user_id", user.id);
  if (!isPremium) {
    mealQuery = mealQuery.gte(
      "eaten_at",
      recentHistoryStart(timeZone, FREE_HISTORY_DAYS).toISOString(),
    );
  }
  const { data: meal, error: readError } = await mealQuery.single();

  if (readError || !meal) {
    return { ok: false, error: "Couldn't find that meal." };
  }

  return insertKitchenDish(user.id, {
    name: parsed.data.name.trim(),
    // Meals don't record which flow produced them; a photo is the safe default
    // and only affects a label on the card.
    source: "photo",
    cuisine: meal.cuisine,
    is_south_asian: meal.is_south_asian,
    thumb_url: storableImage(meal.image_url),
    serving_summary: meal.serving_summary,
    calories: meal.calories,
    protein: meal.protein,
    carbs: meal.carbs,
    fat: meal.fat,
    fiber: meal.fiber,
    sugar: meal.sugar ?? 0,
    confidence: meal.confidence,
    prep_answers: [],
    assumptions: meal.assumptions ?? [],
    tip: meal.tip,
  });
}

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Log a saved dish as a meal.
 *
 * The macros come from the stored row, never from the client — the browser only
 * says *which* dish, so a tampered request can't invent a 0-calorie biryani.
 * The client may only choose a portion multiplier (½×, 2×…) and, from a past
 * day on the dashboard, which day it was eaten (logged at midday that day).
 */
export async function logKitchenDish(
  dishId: string,
  opts: { portion?: number; day?: string } = {},
): Promise<KitchenResult> {
  if (!z.string().uuid().safeParse(dishId).success) {
    return { ok: false, error: "Couldn't find that dish." };
  }
  const portion = opts.portion ?? 1;
  if (!isValidPortion(portion)) {
    return {
      ok: false,
      error: `Pick a portion from ${MIN_PORTION}× to ${MAX_PORTION}×.`,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "You need to be signed in to log a meal." };
  }

  let eatenAt: string | undefined;
  if (opts.day) {
    const timeZone = await getUserTimeZone();
    const midnight = DAY_PATTERN.test(opts.day)
      ? parseDateParam(opts.day, timeZone)
      : null;
    if (!midnight) return { ok: false, error: "That date doesn't look right." };
    // Today means now; an earlier day gets midday, a neutral meal time.
    if (opts.day !== toDateParam(new Date(), timeZone)) {
      const when = await resolveEatenAt(
        supabase,
        user.id,
        new Date(midnight.getTime() + 12 * 60 * 60 * 1000).toISOString(),
      );
      if (!when.ok) return { ok: false, error: when.error };
      eatenAt = when.eatenAt;
    }
  }

  const { data: dish, error: readError } = await supabase
    .from("kitchen_dishes")
    .select(
      "id, name, serving_summary, cuisine, is_south_asian, thumb_url, calories, protein, carbs, fat, fiber, sugar, confidence, assumptions, tip, times_logged",
    )
    .eq("id", dishId)
    .eq("user_id", user.id)
    .single();

  if (readError || !dish) {
    return { ok: false, error: "Couldn't find that dish." };
  }

  const amounts = scaleNutrition(
    {
      calories: Number(dish.calories) || 0,
      protein: Number(dish.protein) || 0,
      carbs: Number(dish.carbs) || 0,
      fat: Number(dish.fat) || 0,
      fiber: Number(dish.fiber) || 0,
      sugar: Number(dish.sugar) || 0,
    },
    portion,
  );
  if (!withinMealLimits(amounts)) {
    return {
      ok: false,
      error:
        "That portion is more than one entry can hold. Pick a smaller one.",
    };
  }

  const { error: insertError } = await supabase.from("meals").insert({
    user_id: user.id,
    kitchen_dish_id: dish.id,
    dish_name: dish.name,
    serving_summary: describePortion(dish.serving_summary, portion),
    cuisine: dish.cuisine,
    is_south_asian: dish.is_south_asian,
    image_url: storableImage(dish.thumb_url),
    ...amounts,
    confidence: dish.confidence,
    assumptions: dish.assumptions ?? [],
    tip: dish.tip,
    // Undefined leaves the column default (now).
    eaten_at: eatenAt,
  });

  if (insertError) {
    console.error("[logKitchenDish] insert", insertError);
    return { ok: false, error: "Couldn't log this dish. Please try again." };
  }

  // Best-effort: the meal is already saved, so a failed counter bump shouldn't
  // read as a failed log. It only affects ordering in the Kitchen.
  const { error: bumpError } = await supabase
    .from("kitchen_dishes")
    .update({
      times_logged: (Number(dish.times_logged) || 0) + 1,
      last_logged_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", dish.id)
    .eq("user_id", user.id);

  if (bumpError) console.error("[logKitchenDish] bump", bumpError);

  revalidatePath("/dashboard");
  revalidatePath("/logs");
  revalidatePath("/kitchen");
  return { ok: true };
}

const updateDishSchema = editableNutritionSchema.extend({ id: z.uuid() });

export type UpdateDishInput = z.input<typeof updateDishSchema>;

/**
 * Rename a saved dish or correct its portion and numbers. Meals already logged
 * from it keep the values they were logged with; only future re-logs change.
 */
export async function updateKitchenDish(
  input: UpdateDishInput,
): Promise<KitchenResult> {
  const parsed = updateDishSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        mealFieldError(parsed.error.issues[0]?.path[0]) ??
        "Some details of this dish are missing. Please try again.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "You need to be signed in to edit a dish." };
  }

  const d = parsed.data;
  const { data, error } = await supabase
    .from("kitchen_dishes")
    .update({
      name: d.name,
      serving_summary: d.servingSummary,
      calories: d.calories,
      protein: d.protein,
      carbs: d.carbs,
      fat: d.fat,
      fiber: d.fiber,
      sugar: d.sugar,
      updated_at: new Date().toISOString(),
    })
    .eq("id", d.id)
    .eq("user_id", user.id)
    .select("id");

  if (error?.code === UNIQUE_VIOLATION) {
    return { ok: false, error: DUPLICATE_MESSAGE, code: "duplicate" };
  }
  if (error) {
    console.error("[updateKitchenDish]", error);
    return { ok: false, error: "Couldn't save this dish. Please try again." };
  }
  if (!data?.length) return { ok: false, error: "Couldn't find that dish." };

  revalidatePath("/kitchen");
  revalidatePath("/dashboard");
  return { ok: true };
}

/**
 * Remove a saved dish. Meals already logged from it are untouched — the foreign
 * key nulls out rather than cascading, so past days keep their totals.
 */
export async function deleteKitchenDish(
  dishId: string,
): Promise<KitchenResult> {
  if (!z.string().uuid().safeParse(dishId).success) {
    return { ok: false, error: "Couldn't find that dish." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "You need to be signed in to delete a dish." };
  }

  const { error } = await supabase
    .from("kitchen_dishes")
    .delete()
    .eq("id", dishId)
    .eq("user_id", user.id);

  if (error) {
    console.error("[deleteKitchenDish]", error);
    return { ok: false, error: "Couldn't delete this dish. Please try again." };
  }

  revalidatePath("/kitchen");
  revalidatePath("/dashboard");
  return { ok: true };
}
