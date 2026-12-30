/**
 * When a meal was eaten. Logging defaults to "now", but a meal can be placed on
 * an earlier day and time (forgot to log lunch yesterday) or moved by editing.
 *
 * Free accounts only see the last FREE_HISTORY_DAYS days, so they can only log
 * into that window; a meal placed earlier would vanish from their view.
 *
 * Shared by the browser pickers and the server checks (no "server-only").
 */

import { FREE_HISTORY_DAYS } from "~/lib/billing/constants";
import { DISPLAY_LOCALE, recentDateParams, toDateParam } from "~/lib/date";

/** A picked date and time (`YYYY-MM-DD`, `HH:mm`), or null for "now". */
export type MealTime = { date: string; time: string } | null;

/** The earliest and latest day a meal may be logged to, as `YYYY-MM-DD`. */
export type MealDateBounds = { today: string; min: string | null };

/** Small clock skew between browser and server shouldn't reject "now". */
export const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

export const FREE_LOG_WINDOW_MESSAGE = `The free plan can log meals up to ${FREE_HISTORY_DAYS} days back.`;

export function mealDateBounds(
  timeZone: string,
  isPremium: boolean,
  now: Date = new Date(),
): MealDateBounds {
  return {
    today: toDateParam(now, timeZone),
    min: isPremium
      ? null
      : recentDateParams(timeZone, FREE_HISTORY_DAYS, now)[0],
  };
}

/** Whether a `YYYY-MM-DD` key falls within the bounds. */
export function dayInBounds(day: string, bounds: MealDateBounds): boolean {
  return day <= bounds.today && (bounds.min === null || day >= bounds.min);
}

/** `HH:mm` wall-clock time of `date` in `timeZone`, for a time input. */
export function toTimeInput(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/**
 * The picked time as an ISO instant, read in the browser's own zone (the zone
 * the user is looking at the picker in). Null means "now".
 */
export function mealTimeToIso(value: MealTime): string | null {
  if (!value) return null;
  const instant = new Date(`${value.date}T${value.time}`);
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}
