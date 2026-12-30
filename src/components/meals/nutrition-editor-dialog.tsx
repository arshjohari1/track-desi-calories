"use client";

import { useId, useRef, useState } from "react";
import { PencilIcon } from "~/components/dashboard/icons";
import { mealTimeInFuture } from "~/components/meals/meal-time-field";
import { caloriesFromMacros, caloriesLookOff } from "~/lib/macro-calories";
import {
  MAX_MACRO_GRAMS,
  MAX_MEAL_CALORIES,
  withinMealLimits,
} from "~/lib/meal-limits";
import { type MealDateBounds, mealTimeToIso } from "~/lib/meal-time";
import { formatPortion, scaleNutrition } from "~/lib/portion";
import { cn } from "~/lib/utils";

export type NutritionValues = {
  name: string;
  servingSummary: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
};

export type SaveResult = { ok: true } | { ok: false; error: string };

const NUMBER_KEYS = [
  "calories",
  "protein",
  "carbs",
  "fat",
  "fiber",
  "sugar",
] as const;
type NumberKey = (typeof NUMBER_KEYS)[number];

const LABELS: Record<NumberKey, string> = {
  calories: "Calories",
  protein: "Protein",
  carbs: "Carbs",
  fat: "Fat",
  fiber: "Fiber",
  sugar: "Sugar",
};

const SCALE_STEPS = [0.5, 1.5, 2] as const;

const INPUT =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-orange-500";

type Draft = {
  name: string;
  servingSummary: string;
  numbers: Record<NumberKey, string>;
  date: string;
  time: string;
};

function toDraft(
  values: NutritionValues,
  when?: { date: string; time: string },
): Draft {
  return {
    name: values.name,
    servingSummary: values.servingSummary ?? "",
    numbers: {
      calories: String(Math.round(values.calories)),
      protein: String(values.protein),
      carbs: String(values.carbs),
      fat: String(values.fat),
      fiber: String(values.fiber),
      sugar: String(values.sugar),
    },
    date: when?.date ?? "",
    time: when?.time ?? "",
  };
}

function toNum(value: string): number {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * A pencil button that opens a modal editor for a logged meal or a saved
 * Kitchen dish. Uses the native <dialog> so focus is trapped, Escape closes it
 * and the rest of the page is inert while it's open. Pass `when` to also edit
 * the date and time (meals only).
 */
export function NutritionEditorDialog({
  title,
  description,
  triggerLabel,
  values,
  when,
  onSave,
}: {
  title: string;
  description: string;
  triggerLabel: string;
  values: NutritionValues;
  when?: { date: string; time: string; bounds: MealDateBounds };
  onSave: (
    values: NutritionValues & { eatenAt?: string },
  ) => Promise<SaveResult>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() => toDraft(values, when));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const open = () => {
    // Start from the current saved values every time, not a stale draft.
    setDraft(toDraft(values, when));
    setError(null);
    dialogRef.current?.showModal();
  };
  const close = () => dialogRef.current?.close();

  const numbers = Object.fromEntries(
    NUMBER_KEYS.map((key) => [key, toNum(draft.numbers[key])]),
  ) as Record<NumberKey, number>;
  const fromMacros = caloriesFromMacros(numbers);
  const looksOff = caloriesLookOff(numbers.calories, fromMacros);
  const withinLimits = withinMealLimits(numbers);
  const timeInFuture =
    when !== undefined &&
    mealTimeInFuture({ date: draft.date, time: draft.time }, when.bounds.today);
  const outOfWindow =
    when !== undefined &&
    (draft.date > when.bounds.today ||
      (when.bounds.min !== null && draft.date < when.bounds.min));
  const canSave =
    draft.name.trim().length > 0 &&
    withinLimits &&
    !timeInFuture &&
    !outOfWindow &&
    (!when || (draft.date !== "" && draft.time !== "")) &&
    !saving;

  const setNumber = (key: NumberKey, value: string) =>
    setDraft((d) => ({ ...d, numbers: { ...d.numbers, [key]: value } }));

  const scaleAll = (factor: number) => {
    const scaled = scaleNutrition(numbers, factor);
    setDraft((d) => ({
      ...d,
      numbers: Object.fromEntries(
        NUMBER_KEYS.map((key) => [key, String(scaled[key])]),
      ) as Record<NumberKey, string>,
    }));
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError(null);
    const eatenAt = when
      ? (mealTimeToIso({ date: draft.date, time: draft.time }) ?? undefined)
      : undefined;
    const result = await onSave({
      name: draft.name.trim(),
      servingSummary: draft.servingSummary.trim() || null,
      ...numbers,
      eatenAt,
    });
    setSaving(false);
    if (result.ok) close();
    else setError(result.error);
  };

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label={triggerLabel}
        title={triggerLabel}
        className="flex size-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:size-8"
      >
        <PencilIcon className="size-4" />
      </button>

      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the click only catches
          backdrop clicks; keyboard users close with Escape, built into <dialog> */}
      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-desc`}
        // Clicking the backdrop (the dialog element itself, outside the panel)
        // closes it, like most modals.
        onClick={(event) => {
          if (event.target === dialogRef.current) close();
        }}
        className="m-auto max-h-[min(90dvh,48rem)] w-[min(34rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm"
      >
        <form onSubmit={save} className="flex flex-col gap-5 p-5 sm:p-6">
          <div>
            <h2 id={`${id}-title`} className="text-lg font-semibold">
              {title}
            </h2>
            <p id={`${id}-desc`} className="mt-1 text-sm text-muted-foreground">
              {description}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-name`} className="text-xs font-medium">
              Name
            </label>
            <input
              id={`${id}-name`}
              type="text"
              required
              maxLength={200}
              value={draft.name}
              onChange={(e) =>
                setDraft((d) => ({ ...d, name: e.target.value }))
              }
              className={INPUT}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-serving`} className="text-xs font-medium">
              Portion{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </label>
            <input
              id={`${id}-serving`}
              type="text"
              maxLength={500}
              value={draft.servingSummary}
              placeholder="e.g. 1 medium bowl"
              onChange={(e) =>
                setDraft((d) => ({ ...d, servingSummary: e.target.value }))
              }
              className={INPUT}
            />
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium">Calories &amp; macros</p>
              <div className="flex items-center gap-1">
                <span className="text-xs text-muted-foreground">Scale all</span>
                {SCALE_STEPS.map((factor) => (
                  <button
                    key={factor}
                    type="button"
                    onClick={() => scaleAll(factor)}
                    className="min-h-9 rounded-full border border-border px-2.5 text-xs font-semibold tabular-nums hover:bg-muted sm:min-h-0 sm:py-1"
                  >
                    {formatPortion(factor)}×
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {NUMBER_KEYS.map((key) => (
                <div key={key} className="flex flex-col gap-1">
                  <label
                    htmlFor={`${id}-${key}`}
                    className="text-xs text-muted-foreground"
                  >
                    {LABELS[key]}
                  </label>
                  <div className="relative">
                    <input
                      id={`${id}-${key}`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={
                        key === "calories" ? MAX_MEAL_CALORIES : MAX_MACRO_GRAMS
                      }
                      step="any"
                      value={draft.numbers[key]}
                      onChange={(e) => setNumber(key, e.target.value)}
                      className={cn(INPUT, "pr-10 tabular-nums")}
                    />
                    <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground">
                      {key === "calories" ? "kcal" : "g"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            {looksOff && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
                <p className="min-w-0 flex-1">
                  These macros add up to about{" "}
                  <span className="font-semibold">
                    {fromMacros.toLocaleString()} kcal
                  </span>
                  . Double-check for a typo.
                </p>
                <button
                  type="button"
                  onClick={() => setNumber("calories", String(fromMacros))}
                  className="rounded-md border border-border bg-background px-2 py-1 font-semibold hover:bg-muted"
                >
                  Use {fromMacros.toLocaleString()} kcal
                </button>
              </div>
            )}
            {!withinLimits && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                One entry can hold up to{" "}
                {MAX_MEAL_CALORIES.toLocaleString("en-US")} kcal and{" "}
                {MAX_MACRO_GRAMS.toLocaleString("en-US")} g of each macro.
              </p>
            )}
          </div>

          {when && (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium">When you ate it</p>
              <div className="flex flex-wrap gap-3">
                <input
                  aria-label="Date"
                  type="date"
                  required
                  value={draft.date}
                  min={when.bounds.min ?? undefined}
                  max={when.bounds.today}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, date: e.target.value }))
                  }
                  className={cn(INPUT, "w-auto")}
                />
                <input
                  aria-label="Time"
                  type="time"
                  required
                  value={draft.time}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, time: e.target.value }))
                  }
                  className={cn(INPUT, "w-auto")}
                />
              </div>
              {(timeInFuture || outOfWindow) && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">
                  {timeInFuture
                    ? "That time hasn't happened yet."
                    : "That date is outside the days you can log to."}
                </p>
              )}
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600 dark:border-red-900 dark:bg-red-950 dark:text-red-400"
            >
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={close}
              className="min-h-11 rounded-lg border border-border px-4 text-sm font-medium hover:bg-muted sm:min-h-10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSave}
              className="min-h-11 rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10"
            >
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
