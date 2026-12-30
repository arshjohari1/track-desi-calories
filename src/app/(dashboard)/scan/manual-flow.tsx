"use client";

import { useState } from "react";
import { PlusIcon } from "~/components/dashboard/icons";
import { LoggedCard } from "~/components/meals/logged-card";
import {
  MealTimeField,
  mealTimeInFuture,
} from "~/components/meals/meal-time-field";
import { withNetworkFallback } from "~/lib/action-client";
import { caloriesFromMacros, caloriesLookOff } from "~/lib/macro-calories";
import {
  MAX_MACRO_GRAMS,
  MAX_MEAL_CALORIES,
  withinMealLimits,
} from "~/lib/meal-limits";
import {
  type MealDateBounds,
  type MealTime,
  mealTimeToIso,
} from "~/lib/meal-time";
import { cn } from "~/lib/utils";
import { logMeal } from "./actions";

const logMealSafely = withNetworkFallback(logMeal);

type LogState = "idle" | "saving" | "saved";

const MACRO_KEYS = ["protein", "carbs", "fat", "fiber", "sugar"] as const;
type MacroKey = (typeof MACRO_KEYS)[number];

const MACRO_LABELS: Record<MacroKey, string> = {
  protein: "Protein",
  carbs: "Carbs",
  fat: "Fat",
  fiber: "Fiber",
  sugar: "Sugar",
};

type Fields = Record<MacroKey, string>;

const EMPTY_FIELDS: Fields = {
  protein: "",
  carbs: "",
  fat: "",
  fiber: "",
  sugar: "",
};

/** Parse a user-entered numeric string; never negative, never NaN. */
function toNum(v: string): number {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Block "e"/sign keys that <input type="number"> otherwise accepts. */
function blockNonNumericKeys(e: React.KeyboardEvent<HTMLInputElement>) {
  if (["e", "E", "+", "-"].includes(e.key)) {
    e.preventDefault();
  }
}

function limitDecimals(value: string, places = 2): string {
  const dot = value.indexOf(".");
  if (dot === -1) return value;
  return value.slice(0, dot + 1 + places);
}

/**
 * Manual meal entry: type a food and its macros, no photo and no AI. This is one
 * of the two zero-cost logging paths (the other is re-logging from the Kitchen),
 * so it never touches the daily scan limit — it makes no AI call.
 */
export function ManualFlow({
  bounds,
  initialMealTime,
}: {
  bounds: MealDateBounds;
  /** Pre-picked day when arriving from a past day on the dashboard. */
  initialMealTime: MealTime;
}) {
  const [name, setName] = useState("");
  const [servingSummary, setServingSummary] = useState("");
  const [calories, setCalories] = useState("");
  const [fields, setFields] = useState<Fields>(EMPTY_FIELDS);
  const [logState, setLogState] = useState<LogState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [mealTime, setMealTime] = useState<MealTime>(initialMealTime);
  const timeInFuture = mealTimeInFuture(mealTime, bounds.today);

  const caloriesNum = toNum(calories);
  // What the macros imply (4/4/9 kcal per gram; see macro-calories.ts), so
  // someone who knows the macros but not the calories can still log, and a
  // typo in either shows up.
  const fromMacros = caloriesFromMacros({
    protein: toNum(fields.protein),
    carbs: toNum(fields.carbs),
    fat: toNum(fields.fat),
    fiber: toNum(fields.fiber),
  });
  const suggestFromMacros = calories === "" && fromMacros > 0;
  const looksOff = caloriesLookOff(caloriesNum, fromMacros);
  const useMacroCalories = () => setCalories(String(fromMacros));
  const withinLimits = withinMealLimits({
    calories: caloriesNum,
    protein: toNum(fields.protein),
    carbs: toNum(fields.carbs),
    fat: toNum(fields.fat),
    fiber: toNum(fields.fiber),
    sugar: toNum(fields.sugar),
  });
  const canLog =
    name.trim().length > 0 &&
    caloriesNum > 0 &&
    withinLimits &&
    !timeInFuture &&
    logState !== "saving";

  const reset = () => {
    setName("");
    setServingSummary("");
    setCalories("");
    setFields(EMPTY_FIELDS);
    setLogState("idle");
    setError(null);
    // Keep the picked day: adding several meals to yesterday is the common case.
  };

  const handleLog = async () => {
    if (!canLog) return;
    setError(null);
    setLogState("saving");
    const result = await logMealSafely({
      image: null,
      dishName: name.trim().slice(0, 200),
      servingSummary: servingSummary.trim() || null,
      cuisine: null,
      isSouthAsian: false,
      calories: caloriesNum,
      protein: toNum(fields.protein),
      carbs: toNum(fields.carbs),
      fat: toNum(fields.fat),
      fiber: toNum(fields.fiber),
      sugar: toNum(fields.sugar),
      // The user typed these numbers themselves — no estimation uncertainty.
      confidence: "high",
      assumptions: [],
      tip: null,
      eatenAt: mealTimeToIso(mealTime),
    });
    if (result.ok) {
      setLogState("saved");
    } else {
      setLogState("idle");
      setError(result.error);
    }
  };

  if (logState === "saved") {
    return (
      <LoggedCard
        calories={caloriesNum}
        mealTime={mealTime}
        bounds={bounds}
        anotherLabel="Add another"
        anotherIcon={<PlusIcon className="size-4" />}
        onAnother={reset}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-900 dark:bg-red-950 dark:text-red-400">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="manual-name"
            className="text-xs font-medium text-muted-foreground"
          >
            Food name
          </label>
          <input
            id="manual-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={200}
            placeholder="e.g. Handful of almonds"
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm font-medium placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="manual-serving"
            className="text-xs font-medium text-muted-foreground"
          >
            Portion <span className="text-muted-foreground/70">(optional)</span>
          </label>
          <input
            id="manual-serving"
            type="text"
            value={servingSummary}
            onChange={(e) => setServingSummary(e.target.value)}
            maxLength={200}
            placeholder="e.g. 1 small bowl, 30 g"
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="manual-calories"
            className="text-xs font-medium text-muted-foreground"
          >
            Calories
          </label>
          <div className="relative w-40">
            <input
              id="manual-calories"
              type="number"
              min={0}
              inputMode="decimal"
              value={calories}
              onKeyDown={blockNonNumericKeys}
              onChange={(e) => setCalories(limitDecimals(e.target.value))}
              placeholder="0"
              className="w-full rounded-lg border border-input bg-background py-2 pl-3 pr-12 text-sm tabular-nums placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-muted-foreground">
              kcal
            </span>
          </div>
        </div>

        <div>
          <p className="text-sm font-semibold">
            Macros{" "}
            <span className="font-normal text-muted-foreground">
              (optional)
            </span>
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {MACRO_KEYS.map((key) => (
              <div key={key} className="flex flex-col gap-1">
                <label
                  htmlFor={`manual-${key}`}
                  className="text-xs text-muted-foreground"
                >
                  {MACRO_LABELS[key]}
                </label>
                <div className="relative">
                  <input
                    id={`manual-${key}`}
                    type="number"
                    min={0}
                    inputMode="decimal"
                    value={fields[key]}
                    onKeyDown={blockNonNumericKeys}
                    onChange={(e) =>
                      setFields((prev) => ({
                        ...prev,
                        [key]: limitDecimals(e.target.value),
                      }))
                    }
                    placeholder="0"
                    className="w-full rounded-lg border border-input bg-background py-2 pl-2.5 pr-7 text-sm tabular-nums placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-muted-foreground">
                    g
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {(suggestFromMacros || looksOff) && (
          <div
            className={cn(
              "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2.5 text-sm",
              looksOff
                ? "border-amber-500/40 bg-amber-500/10"
                : "border-orange-600/30 bg-orange-600/5",
            )}
          >
            <p className="min-w-0 flex-1">
              {looksOff ? (
                <>
                  These macros add up to about{" "}
                  <span className="font-semibold">
                    {fromMacros.toLocaleString()} kcal
                  </span>
                  , not {Math.round(caloriesNum).toLocaleString()}. Double-check
                  for a typo.
                </>
              ) : (
                <>
                  These macros add up to about{" "}
                  <span className="font-semibold">
                    {fromMacros.toLocaleString()} kcal
                  </span>
                  .
                </>
              )}
            </p>
            <button
              type="button"
              onClick={useMacroCalories}
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-muted"
            >
              Use {fromMacros.toLocaleString()} kcal
            </button>
          </div>
        )}
      </div>

      <MealTimeField value={mealTime} onChange={setMealTime} bounds={bounds} />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleLog}
          disabled={!canLog}
          className="flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {logState === "saving" ? (
            <>
              <span
                className="size-5 animate-spin rounded-full border-2 border-white border-t-transparent"
                aria-hidden="true"
              />
              Logging…
            </>
          ) : (
            <>
              <PlusIcon className="size-4" />
              Log this meal
            </>
          )}
        </button>
        {!canLog && logState !== "saving" && (
          <span
            className={cn(
              "text-xs",
              withinLimits && !timeInFuture
                ? "text-muted-foreground"
                : "font-medium text-red-600 dark:text-red-400",
            )}
          >
            {timeInFuture
              ? "Pick a time that's already happened."
              : !withinLimits
                ? `One entry can hold up to ${MAX_MEAL_CALORIES.toLocaleString("en-US")} kcal and ${MAX_MACRO_GRAMS.toLocaleString("en-US")} g of each macro. Check for a typo.`
                : suggestFromMacros
                  ? "Add calories, or use the estimate from your macros."
                  : "Add a name and calories to log."}
          </span>
        )}
      </div>

      <p className="text-center text-xs text-muted-foreground">
        Manual entry is always free — it doesn&apos;t use an AI scan.
      </p>
    </div>
  );
}
