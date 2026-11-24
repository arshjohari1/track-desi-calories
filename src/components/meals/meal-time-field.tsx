"use client";

import { useId, useState } from "react";
import { ClockIcon } from "~/components/dashboard/icons";
import {
  FREE_LOG_WINDOW_MESSAGE,
  type MealDateBounds,
  type MealTime,
} from "~/lib/meal-time";

const INPUT =
  "rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500";

/** The day before a `YYYY-MM-DD` key, by calendar arithmetic. */
function previousDay(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

function dayLabel(day: string, today: string): string {
  if (day === today) return "Today";
  if (day === previousDay(today)) return "Yesterday";
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function timeLabel(time: string): string {
  const [h, min] = time.split(":").map(Number);
  const suffix = h < 12 ? "AM" : "PM";
  return `${h % 12 === 0 ? 12 : h % 12}:${String(min).padStart(2, "0")} ${suffix}`;
}

/** Current `HH:mm` in the browser, for a fresh picker. */
function nowTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

/** Whether the picked time is later than now (only possible on today). */
export function mealTimeInFuture(value: MealTime, today: string): boolean {
  return value !== null && value.date === today && value.time > nowTime();
}

/**
 * "When did you eat this?" — collapsed to a one-line summary ("Logging to
 * Today · now") with a Change button, so the common case costs nothing.
 * Expanded, it's a date and a time input bounded by the plan's history window.
 */
export function MealTimeField({
  value,
  onChange,
  bounds,
  label = "Logging to",
}: {
  value: MealTime;
  onChange: (value: MealTime) => void;
  bounds: MealDateBounds;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const future = mealTimeInFuture(value, bounds.today);

  const summary = value
    ? `${dayLabel(value.date, bounds.today)} · ${timeLabel(value.time)}`
    : "Today · now";

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <ClockIcon className="size-4 shrink-0 text-muted-foreground" />
        <p className="text-sm">
          <span className="text-muted-foreground">{label} </span>
          <span className="font-semibold">{summary}</span>
        </p>
        <div className="ml-auto flex items-center gap-1">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Use now
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!open && !value) {
                onChange({ date: bounds.today, time: nowTime() });
              }
              setOpen((v) => !v);
            }}
            aria-expanded={open}
            aria-controls={`${id}-fields`}
            className="rounded-md px-2 py-1 text-xs font-semibold text-orange-700 hover:bg-orange-600/10 dark:text-orange-400"
          >
            {open ? "Done" : "Change"}
          </button>
        </div>
      </div>

      {open && value && (
        <div id={`${id}-fields`} className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor={`${id}-date`}
              className="text-xs text-muted-foreground"
            >
              Date
            </label>
            <input
              id={`${id}-date`}
              type="date"
              value={value.date}
              min={bounds.min ?? undefined}
              max={bounds.today}
              required
              onChange={(e) =>
                e.target.value && onChange({ ...value, date: e.target.value })
              }
              className={INPUT}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor={`${id}-time`}
              className="text-xs text-muted-foreground"
            >
              Time
            </label>
            <input
              id={`${id}-time`}
              type="time"
              value={value.time}
              required
              onChange={(e) =>
                e.target.value && onChange({ ...value, time: e.target.value })
              }
              className={INPUT}
            />
          </div>
          {bounds.min && (
            <p className="w-full text-xs text-muted-foreground">
              {FREE_LOG_WINDOW_MESSAGE}
            </p>
          )}
        </div>
      )}

      {future && (
        <p
          role="alert"
          className="text-xs font-medium text-red-600 dark:text-red-400"
        >
          That time hasn&apos;t happened yet. Pick an earlier time.
        </p>
      )}
    </div>
  );
}
