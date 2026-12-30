import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogDishButton } from "~/app/(dashboard)/kitchen/log-dish-button";
import { DeleteMealButton } from "~/app/(dashboard)/logs/delete-meal-button";
import { EditMealButton } from "~/app/(dashboard)/logs/edit-meal-button";
import { CheckoutReturn } from "~/components/billing/checkout-return";
import { ScanAllowance } from "~/components/billing/plan-usage";
import { CalorieRing } from "~/components/dashboard/calorie-ring";
import {
  KitchenIcon,
  LogsIcon,
  PlusIcon,
  UploadIcon,
} from "~/components/dashboard/icons";
import { MealRow } from "~/components/dashboard/meal-row";
import { CountUp } from "~/components/motion/count-up";
import {
  FREE_HISTORY_DAYS,
  FREE_KITCHEN_DISHES,
} from "~/lib/billing/constants";
import { fetchScanUsage } from "~/lib/billing/scan-metering";
import { fetchSubscription } from "~/lib/billing/subscription";
import {
  DISPLAY_LOCALE,
  endOfDay,
  formatDayLabel,
  parseDateParam,
  recentHistoryStart,
  startOfDay,
  toDateParam,
} from "~/lib/date";
import { getCalorieStatus } from "~/lib/goal-status";
import { fetchKitchenDishCount, fetchKitchenDishes } from "~/lib/kitchen";
import { mealDateBounds, toTimeInput } from "~/lib/meal-time";
import {
  fetchMeals,
  sumCalories,
  sumMacros,
  toEditableMeal,
} from "~/lib/meals";
import { GOALS, type Goal } from "~/lib/onboarding";
import { createClient } from "~/lib/supabase/server";
import { getUserTimeZone } from "~/lib/timezone";
import { cn } from "~/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

// Status highlights use the app's brand orange in every state — no green.
const STATUS_ACCENT = "text-orange-700 dark:text-orange-400";

function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("surface rounded-2xl p-4 sm:p-6", className)}>
      {children}
    </div>
  );
}

/** One macro tile. Each nutrient keeps its own spice colour app-wide, and the
 *  bar shows it relative to the day's largest macro. */
function MacroStat({
  label,
  value,
  max,
  color,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
}) {
  const share = max > 0 ? Math.max(0.04, value / max) : 0;
  return (
    <div className="group relative overflow-hidden rounded-xl border border-border bg-background/60 px-3.5 py-3.5 transition-colors hover:border-foreground/20">
      <div className="flex items-center gap-1.5">
        <span className="size-2 rounded-full" style={{ background: color }} />
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight">
        <CountUp to={Math.round(value)} duration={1.4} />
        <span className="ml-0.5 text-sm font-medium text-muted-foreground">
          g
        </span>
      </p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/[0.06]">
        <div
          className="h-full origin-left rounded-full"
          style={{
            width: `${share * 100}%`,
            background: color,
            animation: "bar-grow 1.4s cubic-bezier(0.16,1,0.3,1) both",
          }}
        />
      </div>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  hint,
  action,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 px-5 py-12 text-center",
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-2xl border border-dashed border-border bg-background/60 text-muted-foreground">
        <Icon className="size-5" />
      </span>
      <p className="text-sm font-medium">{title}</p>
      {hint && <p className="max-w-xs text-xs text-muted-foreground">{hint}</p>}
      {action}
    </div>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string;
    checkout?: string;
    session_id?: string;
  }>;
}) {
  const { date, checkout, session_id: sessionId } = await searchParams;
  const timeZone = await getUserTimeZone();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");
  const userId = user.id;
  const subscription = await fetchSubscription(supabase, userId);
  const today = startOfDay(timeZone);
  const selectedDay = parseDateParam(date, timeZone) ?? today;
  // While billing is off every feature is open, but nobody is on Premium.
  const showsPremium = subscription.isPremium && !subscription.isFreeLaunch;
  const historyStart = subscription.isPremium
    ? undefined
    : recentHistoryStart(timeZone, FREE_HISTORY_DAYS);
  if (historyStart && selectedDay < historyStart) redirect("/logs");
  // Nothing can be logged to a future day.
  if (selectedDay > today) redirect("/dashboard");

  const dayEnd = endOfDay(timeZone, selectedDay);
  const isToday = selectedDay.getTime() === today.getTime();
  const selectedKey = toDateParam(selectedDay, timeZone);
  // Logging from a past day's view puts the meal on that day.
  const scanHref = isToday ? "/scan" : `/scan?date=${selectedKey}`;
  const manualHref = isToday
    ? "/scan?mode=manual"
    : `/scan?mode=manual&date=${selectedKey}`;
  const bounds = mealDateBounds(timeZone, subscription.isPremium);
  const dayLabel = formatDayLabel(selectedDay, timeZone);
  // Always the calendar date, even for "Today", for the header eyebrow.
  const fullDate = selectedDay.toLocaleDateString(DISPLAY_LOCALE, {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  // Display name from Auth user_metadata; greet with just the first name.
  const fullName =
    typeof user?.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : "";
  const firstName = fullName.trim().split(/\s+/)[0] ?? "";

  const [
    { data: profile },
    dayMeals,
    recentMeals,
    topDishes,
    savedDishCount,
    scanUsage,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("daily_calorie_target, goal")
      .eq("id", userId)
      .maybeSingle(),
    fetchMeals(supabase, userId, { since: selectedDay, until: dayEnd }),
    fetchMeals(supabase, userId, { limit: 5, since: historyStart }),
    // The rail is the point of the Kitchen: repeat logging happens here, not
    // on a page the user has to navigate to.
    fetchKitchenDishes(supabase, userId, { limit: 3 }),
    fetchKitchenDishCount(supabase, userId),
    subscription.unlimitedScans
      ? null
      : fetchScanUsage(supabase, userId, timeZone),
  ]);

  const target: number | null = profile?.daily_calorie_target ?? null;
  const consumed = Math.round(sumCalories(dayMeals));
  const macros = sumMacros(dayMeals);
  const macroMax = Math.max(
    macros.protein,
    macros.carbs,
    macros.fat,
    macros.fiber,
    macros.sugar,
  );
  const remaining = target !== null ? target - consumed : null;
  const goalLabel = GOALS.find((g) => g.value === profile?.goal)?.label ?? null;

  // Goal-aware status once there's something logged; drives the message and the
  // Remaining tile (so going over reads as "Over by X", not a scary "-X").
  const status =
    target !== null && dayMeals.length > 0
      ? getCalorieStatus(
          (profile?.goal as Goal | null) ?? null,
          target,
          consumed,
        )
      : null;

  const remainingDisplay =
    target === null
      ? "—"
      : status?.state === "on-target"
        ? "On target"
        : status?.state === "over"
          ? status.diff.toLocaleString()
          : (remaining ?? 0).toLocaleString();

  return (
    <div className="stagger-in mx-auto max-w-7xl">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{fullDate}</p>
          <h1 className="mt-2 text-3xl font-medium tracking-[-0.035em] sm:text-4xl">
            {firstName ? (
              <>
                Hey,{" "}
                <span className="font-display text-orange-600 dark:text-orange-400">
                  {firstName}
                </span>
              </>
            ) : (
              <>
                Your{" "}
                <span className="font-display text-orange-600 dark:text-orange-400">
                  day
                </span>
              </>
            )}
          </h1>
        </div>
        {/* Plan indicator — always visible so users know which tier they're on. */}
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
            showsPremium
              ? "bg-orange-600/10 text-orange-700 dark:text-orange-400"
              : "border border-border text-muted-foreground",
          )}
        >
          <span
            className={cn(
              "size-1.5 rounded-full",
              showsPremium ? "bg-orange-600" : "bg-muted-foreground",
            )}
          />
          {showsPremium ? "Premium plan" : "Free plan"}
        </span>
      </div>

      {checkout === "success" && sessionId && !subscription.isFreeLaunch && (
        <CheckoutReturn sessionId={sessionId} />
      )}

      {/* Free-tier meter: reinforces the daily allowance and offers the upgrade
          path. Hidden for premium, who have no daily cap. */}
      {scanUsage && (
        <div className="mb-6">
          <ScanAllowance
            usage={scanUsage}
            needsPayment={subscription.status === "past_due"}
            canUpgrade={!subscription.isFreeLaunch}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
        {/* Main column */}
        <div className="flex flex-col gap-6">
          {/* Today's calories — no goal set yet */}
          <Card>
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
              <CalorieRing consumed={consumed} target={target} />
              {/* Figures above actions at every width: with the Kitchen rail beside
                  this card the column is too narrow for both on one row. */}
              <div className="flex w-full min-w-0 flex-1 flex-col gap-5">
                <div>
                  <p className="eyebrow whitespace-nowrap">
                    {isToday ? "Today's Calories" : `Calories · ${dayLabel}`}
                  </p>
                  <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
                    <span className="text-5xl font-semibold tracking-[-0.045em]">
                      <CountUp to={consumed} />
                    </span>
                    {target !== null && (
                      <span className="text-lg font-medium whitespace-nowrap text-muted-foreground">
                        / {target.toLocaleString()}
                      </span>
                    )}
                    <span className="font-display text-xl text-orange-600 dark:text-orange-400">
                      kcal
                    </span>
                  </p>
                </div>

                {/* Equal-width on phones so the pair reads as one control group
                  and each half is a comfortable tap target. */}
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                  <Link
                    href={scanHref}
                    className="btn-brand flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold sm:h-10 sm:px-5"
                  >
                    <UploadIcon className="size-4 shrink-0" />
                    Upload Photo
                  </Link>
                  <Link
                    href={manualHref}
                    className="flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-background/60 px-4 text-sm font-medium transition-colors hover:border-foreground/25 hover:bg-muted sm:h-10 sm:px-5"
                  >
                    <PlusIcon className="size-4 shrink-0" />
                    Add Meal
                  </Link>
                </div>
              </div>
            </div>

            {/* Goal status on its own full-width line so it can wrap freely
                without ever shifting the action buttons above it. */}
            {status && isToday ? (
              <p className={cn("mt-3 text-sm font-medium", STATUS_ACCENT)}>
                {status.message}
              </p>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                {target !== null
                  ? `Daily goal: ${target.toLocaleString()} kcal${goalLabel ? ` · ${goalLabel}` : ""}`
                  : "No daily goal set yet"}
              </p>
            )}

            <div className="mt-6 grid grid-cols-3 divide-x divide-border rounded-xl border border-border bg-background/50 py-4">
              <div className="px-2 text-center sm:px-4 sm:text-left">
                <p className="text-xs text-muted-foreground">
                  {status?.state === "over" ? "Over goal" : "Remaining"}
                </p>
                <p
                  className={cn(
                    "mt-0.5 text-lg font-bold",
                    target === null && "text-muted-foreground",
                    (status?.state === "over" ||
                      status?.state === "on-target") &&
                      STATUS_ACCENT,
                  )}
                >
                  {remainingDisplay}
                </p>
              </div>
              <div className="px-2 text-center sm:px-4 sm:text-left">
                <p className="text-xs text-muted-foreground">Logged meals</p>
                <p className="mt-0.5 text-lg font-bold">{dayMeals.length}</p>
              </div>
              <div className="px-2 text-center sm:px-4 sm:text-left">
                <p className="text-xs text-muted-foreground">Saved dishes</p>
                <p className="mt-0.5 text-lg font-bold">
                  {savedDishCount}
                  {!subscription.isPremium && (
                    <span className="text-base font-normal text-muted-foreground">
                      {" "}
                      / {FREE_KITCHEN_DISHES}
                    </span>
                  )}
                </p>
              </div>
            </div>
          </Card>

          {/* Macros for the selected day */}
          {dayMeals.length > 0 && (
            <Card>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-medium tracking-tight">
                  {isToday ? "Macros today" : `Macros · ${dayLabel}`}
                </h2>
                <span className="text-xs text-muted-foreground">grams</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                <MacroStat
                  label="Protein"
                  value={macros.protein}
                  max={macroMax}
                  color="var(--chili)"
                />
                <MacroStat
                  label="Carbs"
                  value={macros.carbs}
                  max={macroMax}
                  color="var(--turmeric)"
                />
                <MacroStat
                  label="Fat"
                  value={macros.fat}
                  max={macroMax}
                  color="var(--brand)"
                />
                <MacroStat
                  label="Fiber"
                  value={macros.fiber}
                  max={macroMax}
                  color="var(--cardamom)"
                />
                <MacroStat
                  label="Sugar"
                  value={macros.sugar}
                  max={macroMax}
                  color="var(--rose)"
                />
              </div>
            </Card>
          )}

          {/* Selected day's meals — the day in view is what matters most, so it
              sits above the rolling recent list. */}
          <Card className="p-0">
            <div className="border-b border-border px-4 py-4 sm:px-5">
              <h2 className="text-lg font-medium tracking-tight">
                {isToday ? "Today's meals" : `Meals · ${dayLabel}`}
              </h2>
            </div>
            {dayMeals.length > 0 ? (
              <div className="divide-y divide-border">
                {dayMeals.map((meal) => (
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
                        <DeleteMealButton
                          mealId={meal.id}
                          dishName={meal.dishName}
                        />
                      </div>
                    }
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={KitchenIcon}
                title={
                  isToday ? "Nothing logged today" : `No meals on ${dayLabel}`
                }
                hint={
                  isToday
                    ? "Your breakfast, lunch, snacks, and dinner will show up here."
                    : undefined
                }
              />
            )}
            <div className="flex items-center justify-between border-t border-border bg-foreground/[0.02] px-4 py-4 sm:px-6">
              <span className="text-sm font-semibold">Total</span>
              <span className="text-sm font-bold">
                {consumed.toLocaleString()} kcal
              </span>
            </div>
          </Card>

          {/* Recent meals */}
          <Card className="p-0">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
              <h2 className="text-lg font-medium tracking-tight">
                Recent meals
              </h2>
              {recentMeals.length > 0 && (
                // Negative margin keeps the visual position while giving the
                // link a 40px tap target on touch screens.
                <Link
                  href="/logs"
                  className="-my-2.5 inline-flex shrink-0 items-center py-2.5 text-sm font-medium text-orange-600 transition-colors hover:text-orange-700"
                >
                  View all
                </Link>
              )}
            </div>
            {recentMeals.length > 0 ? (
              <div className="divide-y divide-border">
                {recentMeals.map((meal) => (
                  <MealRow
                    key={meal.id}
                    meal={meal}
                    timeZone={timeZone}
                    showDay
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={LogsIcon}
                title="No meals logged yet"
                hint="Upload a photo of your meal to log your first entry."
                action={
                  <Link
                    href="/scan"
                    className="mt-1 flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-700"
                  >
                    <UploadIcon className="size-4" />
                    Scan a meal
                  </Link>
                }
              />
            )}
          </Card>
        </div>

        {/* Right rail */}
        <div className="flex flex-col gap-6">
          {/* Kitchen */}
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium tracking-tight">Kitchen</h2>
              {topDishes.length > 0 && (
                <Link
                  href="/kitchen"
                  className="-my-3 inline-flex shrink-0 items-center py-3 text-xs font-medium text-orange-600 transition-colors hover:text-orange-700"
                >
                  View all
                </Link>
              )}
            </div>
            {topDishes.length > 0 ? (
              <div className="mt-3 flex flex-col gap-3">
                {topDishes.map((dish) => (
                  <div
                    key={dish.id}
                    className="group flex items-center gap-3 rounded-xl border border-border bg-background/50 p-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-md"
                  >
                    {dish.thumbUrl ? (
                      // biome-ignore lint/performance/noImgElement: stored data URL, not a remote asset
                      <img
                        src={dish.thumbUrl}
                        alt={dish.name}
                        className="size-10 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <KitchenIcon className="size-5" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {dish.name}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {Math.round(dish.calories).toLocaleString()} kcal
                        {dish.servingSummary ? ` · ${dish.servingSummary}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0">
                      <LogDishButton
                        dishId={dish.id}
                        servingSummary={null}
                        size="sm"
                        day={isToday ? undefined : selectedKey}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={KitchenIcon}
                title="Your Kitchen is empty"
                hint="Save a dish after a scan and it will show up here for one-tap logging."
                action={
                  <Link
                    href="/scan"
                    className="mt-1 rounded-lg border border-orange-600 px-4 py-2 text-sm font-semibold text-orange-600 transition-colors hover:bg-orange-50 dark:hover:bg-orange-950/40"
                  >
                    Scan a meal
                  </Link>
                }
                className="px-0 py-8"
              />
            )}
          </Card>
        </div>
      </div>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        Estimates for South Asian home-cooked meals. Save once, log faster next
        time.
      </p>
    </div>
  );
}
