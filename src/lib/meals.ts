import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  endOfDay,
  formatDayLabel,
  parseDateParam,
  toDateParam,
} from "~/lib/date";

/**
 * Meal reads for the dashboard tracker, "recent meals", the day-picker, and the
 * logs view.
 *
 * Macro columns are Postgres `numeric`, which PostgREST can serialize as either
 * a JSON number or a string depending on the setup — every value is coerced
 * through `Number()` in `toMeal` so callers always get real numbers to sum.
 */

export type Confidence = "low" | "medium" | "high";

export type Meal = {
  id: string;
  dishName: string;
  servingSummary: string | null;
  cuisine: string | null;
  isSouthAsian: boolean;
  imageUrl: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  confidence: Confidence | null;
  eatenAt: string;
};

const MEAL_SELECT =
  "id, dish_name, serving_summary, cuisine, is_south_asian, image_url, calories, protein, carbs, fat, fiber, sugar, confidence, eaten_at";

type RawMeal = {
  id: string;
  dish_name: string;
  serving_summary: string | null;
  cuisine: string | null;
  is_south_asian: boolean;
  image_url: string | null;
  calories: number | string;
  protein: number | string;
  carbs: number | string;
  fat: number | string;
  fiber: number | string;
  // Nullable: meals logged before the sugar column existed have no value.
  sugar: number | string | null;
  confidence: Confidence | null;
  eaten_at: string;
};

function toMeal(row: RawMeal): Meal {
  return {
    id: row.id,
    dishName: row.dish_name,
    servingSummary: row.serving_summary,
    cuisine: row.cuisine,
    isSouthAsian: Boolean(row.is_south_asian),
    imageUrl: row.image_url ?? null,
    calories: Number(row.calories) || 0,
    protein: Number(row.protein) || 0,
    carbs: Number(row.carbs) || 0,
    fat: Number(row.fat) || 0,
    fiber: Number(row.fiber) || 0,
    sugar: Number(row.sugar) || 0,
    confidence: row.confidence,
    eatenAt: row.eaten_at,
  };
}

/**
 * Fetch a user's meals, newest first. `since`/`until` bound the eaten_at window
 * (e.g. a single day) and `limit` caps the count. Returns an empty array on any
 * error so pages degrade to their empty states.
 */
export async function fetchMeals(
  supabase: SupabaseClient,
  userId: string,
  opts: { since?: Date; until?: Date; limit?: number } = {},
): Promise<Meal[]> {
  if (!userId) return [];

  let query = supabase
    .from("meals")
    .select(MEAL_SELECT)
    .eq("user_id", userId)
    .order("eaten_at", { ascending: false });

  if (opts.since) query = query.gte("eaten_at", opts.since.toISOString());
  if (opts.until) query = query.lt("eaten_at", opts.until.toISOString());
  if (opts.limit) query = query.limit(opts.limit);

  const { data, error } = await query;
  if (error || !data) return [];
  return (data as RawMeal[]).map(toMeal);
}

/**
 * The fields the meal editor needs. Passing the whole Meal to the client would
 * also ship its photo (a data URL up to 100 KB) a second time for every row.
 */
export function toEditableMeal(meal: Meal) {
  return {
    id: meal.id,
    dishName: meal.dishName,
    servingSummary: meal.servingSummary,
    calories: meal.calories,
    protein: meal.protein,
    carbs: meal.carbs,
    fat: meal.fat,
    fiber: meal.fiber,
    sugar: meal.sugar,
  };
}

type MealCursor = { eatenAt: string; id: string };

export function parseMealCursor(value: unknown): MealCursor | undefined {
  if (typeof value !== "string") return;
  const [eatenAt, id, extra] = value.split(",");
  if (
    extra !== undefined ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(
      eatenAt,
    ) ||
    !Number.isFinite(Date.parse(eatenAt)) ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id ?? "")
  )
    return;
  return { eatenAt, id };
}

/** Page in a stable order even when multiple meals have the same timestamp. */
export async function fetchMealPage(
  supabase: SupabaseClient,
  userId: string,
  opts: {
    since?: Date;
    until?: Date;
    before?: MealCursor;
    limit: number;
    includeImages?: boolean;
  },
): Promise<Meal[]> {
  let query = supabase
    .from("meals")
    .select(
      opts.includeImages ? MEAL_SELECT : MEAL_SELECT.replace(", image_url", ""),
    )
    .eq("user_id", userId)
    .order("eaten_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(opts.limit);

  if (opts.since) query = query.gte("eaten_at", opts.since.toISOString());
  if (opts.until) query = query.lt("eaten_at", opts.until.toISOString());
  if (opts.before) {
    const { eatenAt, id } = opts.before;
    query = query.or(
      `eaten_at.lt.${eatenAt},and(eaten_at.eq.${eatenAt},id.lt.${id})`,
    );
  }
  const { data, error } = await query;
  if (error)
    throw new Error("Couldn't load your meal history.", { cause: error });
  return ((data ?? []) as unknown as RawMeal[]).map(toMeal);
}

/** Read every matching row in batches small enough for the Data API. */
export async function* fetchMealBatches(
  supabase: SupabaseClient,
  userId: string,
  window: { since?: Date; until?: Date } = {},
): AsyncGenerator<Meal[]> {
  const limit = 250;
  let before: MealCursor | undefined;
  for (;;) {
    const meals = await fetchMealPage(supabase, userId, {
      ...window,
      before,
      limit,
    });
    if (meals.length === 0) return;
    yield meals;
    before = meals[meals.length - 1];
  }
}

export function sumCalories(meals: Meal[]): number {
  return meals.reduce((total, meal) => total + meal.calories, 0);
}

export type MacroTotals = {
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
};

/** Sum the gram macros across meals (for the dashboard's daily breakdown). */
export function sumMacros(meals: Meal[]): MacroTotals {
  return meals.reduce<MacroTotals>(
    (totals, meal) => ({
      protein: totals.protein + meal.protein,
      carbs: totals.carbs + meal.carbs,
      fat: totals.fat + meal.fat,
      fiber: totals.fiber + meal.fiber,
      sugar: totals.sugar + meal.sugar,
    }),
    { protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0 },
  );
}

export type MealDay = {
  key: string;
  label: string;
  meals: Meal[];
  total: number;
};

/**
 * Group meals (assumed newest-first) into calendar days in `timeZone`, newest
 * day first, with a friendly label and per-day calorie total.
 */
export function groupMealsByDay(meals: Meal[], timeZone: string): MealDay[] {
  const groups = new Map<string, Meal[]>();
  for (const meal of meals) {
    const key = toDateParam(new Date(meal.eatenAt), timeZone);
    const bucket = groups.get(key);
    if (bucket) bucket.push(meal);
    else groups.set(key, [meal]);
  }

  return [...groups.entries()].map(([key, dayMeals]) => ({
    key,
    label: formatDayLabel(new Date(dayMeals[0].eatenAt), timeZone),
    meals: dayMeals,
    total: sumCalories(dayMeals),
  }));
}

/**
 * Whole-day meal counts and calorie totals for every calendar day touched by
 * `meals`. A paged list can split one day's meals across two pages; these
 * totals let each page's day header show the full day, not just its slice.
 * `since` keeps the free tier's history window. Falls back to the visible
 * meals' own totals on error.
 */
export async function fetchDayTotals(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
  days: MealDay[],
  opts: { since?: Date } = {},
): Promise<Map<string, { total: number; count: number }>> {
  const fallback = new Map(
    days.map((day) => [day.key, { total: day.total, count: day.meals.length }]),
  );
  const newest = days[0];
  const oldest = days[days.length - 1];
  if (!newest || !oldest) return fallback;

  // Days are newest first; span from the oldest day's start to the end of the
  // newest day.
  const rangeStart = parseDateParam(oldest.key, timeZone);
  const newestStart = parseDateParam(newest.key, timeZone);
  if (!rangeStart || !newestStart) return fallback;
  const since = opts.since && opts.since > rangeStart ? opts.since : rangeStart;

  const { data, error } = await supabase
    .from("meals")
    .select("eaten_at, calories")
    .eq("user_id", userId)
    .gte("eaten_at", since.toISOString())
    .lt("eaten_at", endOfDay(timeZone, newestStart).toISOString());
  if (error || !data) return fallback;

  const totals = new Map<string, { total: number; count: number }>();
  for (const row of data as { eaten_at: string; calories: number | string }[]) {
    const key = toDateParam(new Date(row.eaten_at), timeZone);
    const entry = totals.get(key) ?? { total: 0, count: 0 };
    entry.total += Number(row.calories) || 0;
    entry.count += 1;
    totals.set(key, entry);
  }
  // Keep only the page's days, preferring the fallback if a day went missing
  // (e.g. deleted between the two reads).
  return new Map(
    days.map((day) => [
      day.key,
      totals.get(day.key) ?? { total: day.total, count: day.meals.length },
    ]),
  );
}

export type MealDaySummary = {
  /** `YYYY-MM-DD` in local time; empty string is reserved for a synthetic "today". */
  date: string;
  label: string;
  count: number;
  total: number;
};

/**
 * Lightweight per-day summaries (no images) for the day-picker: each day the
 * user has logged, newest first, with its meal count and calorie total.
 */
export async function fetchMealDaySummaries(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
  opts: { since?: Date } = {},
): Promise<MealDaySummary[]> {
  if (!userId) return [];

  // The database groups meals by day (meal_day_summaries migration), so every
  // logged day comes back however long the history is. The API returns at
  // most 1,000 rows per request, hence the paging.
  const PAGE = 1000;
  const days: {
    day: string;
    meal_count: number;
    total_calories: number | string;
  }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .rpc("meal_day_summaries", {
        p_time_zone: timeZone,
        p_since: opts.since?.toISOString() ?? null,
      })
      .range(from, from + PAGE - 1);
    // Most likely the migration isn't applied yet: use the older row-based
    // grouping rather than showing an empty picker.
    if (error || !data) {
      return fetchDaySummariesFromRows(supabase, userId, timeZone, opts);
    }
    days.push(...data);
    if (data.length < PAGE) break;
  }

  return days.flatMap((row) => {
    const midnight = parseDateParam(row.day, timeZone);
    if (!midnight) return [];
    // Midday sits safely inside the day for the "Today"/"Yesterday" label.
    const midday = new Date(midnight.getTime() + 12 * 60 * 60 * 1000);
    return [
      {
        date: row.day,
        label: formatDayLabel(midday, timeZone),
        count: Number(row.meal_count) || 0,
        total: Math.round(Number(row.total_calories) || 0),
      },
    ];
  });
}

/**
 * Fallback for before the meal_day_summaries migration: group the newest 500
 * meals in the app. Older days drop out of the picker past that cap.
 */
async function fetchDaySummariesFromRows(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
  opts: { since?: Date },
): Promise<MealDaySummary[]> {
  let query = supabase
    .from("meals")
    .select("eaten_at, calories")
    .eq("user_id", userId)
    .order("eaten_at", { ascending: false })
    .limit(500);

  // Free users only see recent days in the picker; premium passes no bound.
  if (opts.since) query = query.gte("eaten_at", opts.since.toISOString());

  const { data, error } = await query;

  if (error || !data) return [];

  const groups = new Map<
    string,
    { total: number; count: number; instant: Date }
  >();
  for (const row of data as { eaten_at: string; calories: number | string }[]) {
    const instant = new Date(row.eaten_at);
    const key = toDateParam(instant, timeZone);
    const calories = Number(row.calories) || 0;
    const group = groups.get(key);
    if (group) {
      group.total += calories;
      group.count += 1;
    } else {
      // Rows are newest-first, so this instant lands in `key`'s day — any
      // instant within the day is enough to label it.
      groups.set(key, { total: calories, count: 1, instant });
    }
  }

  return [...groups.entries()].map(([date, group]) => ({
    date,
    label: formatDayLabel(group.instant, timeZone),
    count: group.count,
    total: Math.round(group.total),
  }));
}
