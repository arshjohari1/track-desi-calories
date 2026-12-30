import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogsIcon, UploadIcon } from "~/components/dashboard/icons";
import { MealRow } from "~/components/dashboard/meal-row";
import { SaveToKitchenButton } from "~/components/dashboard/save-to-kitchen-button";
import { FREE_HISTORY_DAYS } from "~/lib/billing/constants";
import { fetchSubscription } from "~/lib/billing/subscription";
import { recentHistoryStart, toDateParam } from "~/lib/date";
import { mealDateBounds, toTimeInput } from "~/lib/meal-time";
import {
  fetchDayTotals,
  fetchMealPage,
  groupMealsByDay,
  parseMealCursor,
  toEditableMeal,
} from "~/lib/meals";
import { createClient } from "~/lib/supabase/server";
import { getUserTimeZone } from "~/lib/timezone";
import { DeleteMealButton } from "./delete-meal-button";
import { EditMealButton } from "./edit-meal-button";

export const metadata: Metadata = { title: "Logs" };

const PAGE_SIZE = 20;

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<{ before?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const before = parseMealCursor((await searchParams).before);
  const timeZone = await getUserTimeZone();
  const subscription = await fetchSubscription(supabase, user.id);

  // Free users see a rolling recent window; premium sees the full history.
  const since = subscription.isPremium
    ? undefined
    : recentHistoryStart(timeZone, FREE_HISTORY_DAYS);
  // Days a meal can be moved to when edited.
  const bounds = mealDateBounds(timeZone, subscription.isPremium);

  const meals = await fetchMealPage(supabase, user.id, {
    since,
    before,
    limit: PAGE_SIZE + 1,
    includeImages: true,
  });
  const days = groupMealsByDay(meals.slice(0, PAGE_SIZE), timeZone);
  const lastMeal = meals.length > PAGE_SIZE ? meals[PAGE_SIZE - 1] : undefined;
  // A day can straddle two pages; headers show the whole day regardless.
  const dayTotals = await fetchDayTotals(supabase, user.id, timeZone, days, {
    since,
  });

  if (days.length === 0) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center justify-center gap-4 py-24 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <LogsIcon className="size-7" />
        </span>
        <h1 className="text-3xl font-medium tracking-[-0.035em] sm:text-4xl">
          Logs
        </h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          {before
            ? "There are no older meals in this history window."
            : subscription.isPremium
              ? "Your meal history will appear here once you start logging."
              : `No meals in the last ${FREE_HISTORY_DAYS} days. Premium includes your full history.`}
        </p>
        <Link
          href={before ? "/logs" : "/scan"}
          className="mt-1 flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-700"
        >
          <UploadIcon className="size-4" />
          {before ? "Back to newest meals" : "Log a meal"}
        </Link>
        {!subscription.isPremium && (
          <Link href="/pricing" className="text-sm font-medium underline">
            See Premium
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-medium tracking-[-0.035em] sm:text-4xl">
            Logs
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your meals, newest first, grouped by day.
          </p>
        </div>
        <Link
          href="/scan"
          className="flex h-11 items-center gap-2 rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-orange-700 sm:h-10"
        >
          <UploadIcon className="size-4" />
          Log a meal
        </Link>
      </div>

      <div className="flex flex-col gap-6">
        {days.map((day) => {
          const whole = dayTotals.get(day.key) ?? {
            total: day.total,
            count: day.meals.length,
          };
          // Only the first and last day on a page can be split.
          const continues =
            whole.count > day.meals.length
              ? `Showing ${day.meals.length} of this day's ${whole.count} meals. The rest are on another page.`
              : null;
          return (
            <section
              key={day.key}
              className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-b border-border px-5 py-3">
                <h2 className="font-semibold">{day.label}</h2>
                <span className="text-sm text-muted-foreground">
                  {whole.count} {whole.count === 1 ? "meal" : "meals"} ·{" "}
                  <span className="font-semibold text-foreground">
                    {Math.round(whole.total).toLocaleString()} kcal
                  </span>
                </span>
                {continues && (
                  <p className="w-full text-xs text-muted-foreground">
                    {continues}
                  </p>
                )}
              </div>
              <div className="divide-y divide-border">
                {day.meals.map((meal) => (
                  <MealRow
                    key={meal.id}
                    meal={meal}
                    timeZone={timeZone}
                    action={
                      <div className="flex items-center gap-0.5">
                        <EditMealButton
                          meal={toEditableMeal(meal)}
                          date={toDateParam(new Date(meal.eatenAt), timeZone)}
                          time={toTimeInput(new Date(meal.eatenAt), timeZone)}
                          bounds={bounds}
                        />
                        <SaveToKitchenButton
                          variant="icon"
                          defaultName={meal.dishName}
                          mealId={meal.id}
                        />
                        <DeleteMealButton
                          mealId={meal.id}
                          dishName={meal.dishName}
                        />
                      </div>
                    }
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {(before || lastMeal) && (
        <nav
          aria-label="Meal history pages"
          className="mt-6 flex justify-center gap-3"
        >
          {before && (
            <Link
              href="/logs"
              className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted"
            >
              Newest meals
            </Link>
          )}
          {lastMeal && (
            <Link
              href={`/logs?before=${encodeURIComponent(`${lastMeal.eatenAt},${lastMeal.id}`)}`}
              className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted"
            >
              Older meals
            </Link>
          )}
        </nav>
      )}

      {!subscription.isPremium && (
        <div className="mt-8 rounded-xl border border-orange-600/30 bg-orange-600/5 p-5 text-center">
          <p className="font-semibold">
            Showing your last {FREE_HISTORY_DAYS} days
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Older meals stay saved. Premium includes your full history, Trends,
            and CSV export. Manual entry stays free.
          </p>
          <Link
            href="/pricing"
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-700"
          >
            See Premium
          </Link>
        </div>
      )}
    </div>
  );
}
