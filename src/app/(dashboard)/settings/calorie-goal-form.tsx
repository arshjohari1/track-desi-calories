"use client";

import { useActionState, useId, useState } from "react";
import {
  CUSTOM_GOAL_MAX,
  CUSTOM_GOAL_MIN,
  LOW_GOAL_WARNING_BELOW,
} from "~/lib/calorie-goal";
import { cn } from "~/lib/utils";
import { type CalorieGoalState, updateCalorieGoal } from "./actions";

type Mode = "recommended" | "custom";

/**
 * Choose between the recommended daily goal (from the profile, recalculated
 * whenever it changes) and a number the user sets themselves.
 */
export function CalorieGoalForm({
  target,
  custom,
  recommended,
}: {
  /** The goal in use now. */
  target: number | null;
  custom: boolean;
  /** What the profile recommends right now. */
  recommended: number | null;
}) {
  const [state, formAction, isPending] = useActionState<
    CalorieGoalState,
    FormData
  >(updateCalorieGoal, {});
  const id = useId();
  const [mode, setMode] = useState<Mode>(custom ? "custom" : "recommended");
  const [value, setValue] = useState(
    custom && target !== null ? String(target) : String(recommended ?? ""),
  );

  const typed = Number(value);
  const inRange =
    Number.isInteger(typed) &&
    typed >= CUSTOM_GOAL_MIN &&
    typed <= CUSTOM_GOAL_MAX;
  const low = mode === "custom" && inRange && typed < LOW_GOAL_WARNING_BELOW;

  const option = (active: boolean) =>
    cn(
      "flex w-full flex-col gap-1 rounded-xl border p-4 text-left transition-colors",
      active
        ? "border-orange-600 bg-orange-600/10"
        : "border-border hover:bg-muted",
    );

  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <h2 className="text-lg font-semibold">Daily calorie goal</h2>
      <p className="mt-1 mb-5 text-sm text-muted-foreground">
        Use the goal we recommend from your profile, or set your own, for
        example one from a dietitian.
      </p>

      <form action={formAction} className="space-y-5">
        <input type="hidden" name="mode" value={mode} />
        <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <legend className="sr-only">Goal type</legend>
          <button
            type="button"
            aria-pressed={mode === "recommended"}
            onClick={() => setMode("recommended")}
            className={option(mode === "recommended")}
          >
            <span className="text-sm font-semibold">Recommended</span>
            <span className="text-2xl font-bold tracking-tight">
              {recommended !== null ? recommended.toLocaleString() : "—"}{" "}
              <span className="text-sm font-medium text-muted-foreground">
                kcal
              </span>
            </span>
            <span className="text-xs text-muted-foreground">
              Updates when you change your profile.
            </span>
          </button>
          <button
            type="button"
            aria-pressed={mode === "custom"}
            onClick={() => setMode("custom")}
            className={option(mode === "custom")}
          >
            <span className="text-sm font-semibold">Custom</span>
            <span className="text-xs text-muted-foreground">
              A fixed number you choose. Profile changes won&apos;t move it.
            </span>
          </button>
        </fieldset>

        {mode === "custom" && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-target`} className="text-sm font-medium">
              Your daily goal
            </label>
            <div className="relative w-44">
              <input
                id={`${id}-target`}
                name="target"
                type="number"
                inputMode="numeric"
                required
                min={CUSTOM_GOAL_MIN}
                max={CUSTOM_GOAL_MAX}
                step={1}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full rounded-lg border border-input bg-background py-2 pr-12 pl-3 text-sm tabular-nums focus:ring-2 focus:ring-orange-500 focus:outline-none"
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
                kcal
              </span>
            </div>
            {value !== "" && !inRange && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                Enter a whole number from {CUSTOM_GOAL_MIN.toLocaleString()} to{" "}
                {CUSTOM_GOAL_MAX.toLocaleString()}.
              </p>
            )}
            {low && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                {`Most adults shouldn't eat under ${LOW_GOAL_WARNING_BELOW.toLocaleString()} kcal a day without a doctor's or dietitian's guidance.`}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="submit"
            disabled={isPending || (mode === "custom" && !inRange)}
            className="w-full rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:px-8"
          >
            {isPending ? "Saving…" : "Save goal"}
          </button>
          {state.success && typeof state.target === "number" && (
            <p
              role="status"
              className="text-sm font-medium text-orange-700 dark:text-orange-400"
            >
              Saved: {state.target.toLocaleString()} kcal a day
              {state.custom ? " (custom)" : ""}.
            </p>
          )}
          {state.error && (
            <p
              role="alert"
              className="text-sm font-medium text-red-600 dark:text-red-400"
            >
              {state.error}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
