"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CheckIcon, LogsIcon } from "~/components/dashboard/icons";
import type { MealDateBounds, MealTime } from "~/lib/meal-time";

/**
 * Confirmation after logging from any flow (photo, label, manual). Names the
 * day the meal went to, since it may not be today, and links the dashboard to
 * that day.
 */
export function LoggedCard({
  calories,
  mealTime,
  bounds,
  anotherLabel,
  anotherIcon,
  onAnother,
}: {
  calories: number;
  mealTime: MealTime;
  bounds: MealDateBounds;
  anotherLabel: string;
  anotherIcon: ReactNode;
  onAnother: () => void;
}) {
  const pastDay =
    mealTime && mealTime.date !== bounds.today ? mealTime.date : null;
  const dayText = pastDay
    ? new Date(`${pastDay}T00:00:00Z`).toLocaleDateString("en-US", {
        timeZone: "UTC",
        weekday: "long",
        month: "long",
        day: "numeric",
      })
    : "today";

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-green-600/30 bg-green-600/5 p-5">
      <div className="flex items-center gap-2 font-semibold text-green-700 dark:text-green-400">
        <CheckIcon className="size-5" />
        {pastDay ? `Logged to ${dayText}` : "Logged to your day"}
      </div>
      <p className="text-sm text-muted-foreground">
        {Math.round(calories).toLocaleString()} kcal added to{" "}
        {pastDay ? `${dayText}'s` : "today’s"} total. It’s in your logs now.
      </p>
      <div className="flex flex-wrap gap-3 pt-1">
        <Link
          href={pastDay ? `/dashboard?date=${pastDay}` : "/dashboard"}
          className="rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-700"
        >
          {pastDay ? "View that day" : "View dashboard"}
        </Link>
        <Link
          href="/logs"
          className="flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-muted"
        >
          <LogsIcon className="size-4" />
          Open logs
        </Link>
        <button
          type="button"
          onClick={onAnother}
          className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {anotherIcon}
          {anotherLabel}
        </button>
      </div>
    </div>
  );
}
