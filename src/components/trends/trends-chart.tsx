"use client";

import { useRef, useState } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "~/components/motion/gsap";
import type { CalorieState } from "~/lib/goal-status";
import { cn } from "~/lib/utils";

export type TrendDay = {
  /** `YYYY-MM-DD` in the user's zone. */
  key: string;
  calories: number;
  meals: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Against the goal (±5% counts as on goal); null with no goal or no meals. */
  status: CalorieState | null;
};

const BAR_FILL: Record<CalorieState | "none", string> = {
  under:
    "bg-gradient-to-t from-orange-700/80 via-orange-500/80 to-[var(--turmeric)]",
  "on-target":
    "bg-gradient-to-t from-orange-700 via-[var(--brand)] to-[var(--turmeric)] ring-2 ring-[var(--turmeric)]/60 ring-offset-1 ring-offset-card",
  over: "bg-gradient-to-t from-[var(--chili)] via-[var(--chili)] to-[var(--rose)]",
  none: "bg-gradient-to-t from-orange-700/80 via-orange-500/80 to-[var(--turmeric)]",
};

function parseKey(key: string): Date {
  return new Date(`${key}T00:00:00Z`);
}

function shortDate(key: string): string {
  return parseKey(key).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
}

function longDate(key: string): string {
  return parseKey(key).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

/** Round the axis top up to a tidy step so gridline labels read cleanly. */
function niceMax(value: number): number {
  const step = value <= 2000 ? 250 : value <= 5000 ? 500 : 1000;
  return Math.max(step, Math.ceil(value / step) * step);
}

/**
 * The Trends calorie chart: one bar per day with dates along the bottom, a
 * dashed line at the daily goal, and bars tinted by how the day landed
 * against it. Every bar is a button (arrow keys move between them) that fills
 * the details panel with that day's numbers, so the values work on touch
 * screens and with a keyboard, not just on hover.
 *
 * Bars, gridlines and the goal line are fully drawn in the server HTML. GSAP
 * only adds the entrance (bars rise left to right, then the goal line draws
 * across) when the chart scrolls into view, and skips it for reduced motion.
 */
export function TrendsChart({
  days,
  goal,
}: {
  days: TrendDay[];
  goal: number | null;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const barRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lastIndex = days.length - 1;
  // Defaults to today, so the panel is useful before any interaction.
  const [active, setActive] = useState(lastIndex);

  const peak = Math.max(0, ...days.map((d) => d.calories));
  const top = niceMax(Math.max(peak, goal ?? 0) * 1.08);
  const gridSteps = [1, 0.75, 0.5, 0.25];
  const goalPct = goal ? Math.min(100, (goal / top) * 100) : null;
  const day = days[active];

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root || prefersReducedMotion()) return;
      const timeline = gsap.timeline({
        scrollTrigger: { trigger: root, start: "top 85%", once: true },
      });
      timeline.from(root.querySelectorAll("[data-bar]"), {
        scaleY: 0,
        transformOrigin: "50% 100%",
        duration: 0.9,
        stagger: 0.022,
        ease: "expo.out",
        clearProps: "transform",
      });
      timeline.from(
        root.querySelectorAll("[data-grid-label]"),
        { opacity: 0, x: -6, duration: 0.5, stagger: 0.05 },
        0,
      );
      const goalLine = root.querySelector("[data-goal-line]");
      if (goalLine) {
        timeline.from(
          goalLine,
          {
            scaleX: 0,
            transformOrigin: "0% 50%",
            duration: 1.1,
            ease: "power3.inOut",
            clearProps: "transform",
          },
          0.35,
        );
        timeline.from(
          root.querySelector("[data-goal-label]"),
          { opacity: 0, y: 6, duration: 0.5 },
          "-=0.3",
        );
      }
    },
    { scope: rootRef },
  );

  const focusBar = (index: number) => {
    const next = Math.max(0, Math.min(lastIndex, index));
    setActive(next);
    barRefs.current[next]?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const moves: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: lastIndex,
    };
    if (event.key in moves) {
      event.preventDefault();
      focusBar(moves[event.key]);
    }
  };

  // Date ticks every 7 days counting back from today, so "Today" is always
  // labelled and the rest fall on the same weekday.
  const tickLabel = (index: number) =>
    index === lastIndex
      ? "Today"
      : (lastIndex - index) % 7 === 0
        ? shortDate(days[index].key)
        : null;

  const vsGoal =
    goal && day && day.meals > 0 ? Math.round(day.calories - goal) : null;

  return (
    <div ref={rootRef} className="flex flex-col gap-4">
      <div className="flex">
        {/* Y axis */}
        <div
          aria-hidden="true"
          className="relative h-56 w-11 shrink-0 text-[0.65rem] text-muted-foreground tabular-nums sm:h-64 sm:w-12"
        >
          {gridSteps.map((step) => (
            <span
              key={step}
              data-grid-label
              className="absolute right-2 -translate-y-1/2"
              style={{ top: `${(1 - step) * 100}%` }}
            >
              {Math.round(top * step).toLocaleString()}
            </span>
          ))}
          <span className="absolute right-2 bottom-0 translate-y-1/2">0</span>
        </div>

        {/* Plot */}
        <div className="relative min-w-0 flex-1">
          <div className="relative h-56 sm:h-64">
            {gridSteps.map((step) => (
              <div
                key={step}
                aria-hidden="true"
                className="absolute inset-x-0 border-t border-foreground/[0.07]"
                style={{ top: `${(1 - step) * 100}%` }}
              />
            ))}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 border-t border-foreground/20"
            />

            <div
              role="toolbar"
              aria-label="Daily calories, last 30 days. Use the arrow keys to move between days."
              className="group/chart absolute inset-0 flex items-end gap-[2px] sm:gap-[3px]"
            >
              {days.map((d, index) => {
                const height =
                  d.calories > 0 ? Math.max(2, (d.calories / top) * 100) : 0;
                const isActive = index === active;
                return (
                  <button
                    key={d.key}
                    ref={(el) => {
                      barRefs.current[index] = el;
                    }}
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    aria-pressed={isActive}
                    aria-label={`${longDate(d.key)}: ${d.calories.toLocaleString()} kcal, ${d.meals} ${d.meals === 1 ? "meal" : "meals"}`}
                    onClick={() => setActive(index)}
                    onPointerEnter={(e) => {
                      if (e.pointerType === "mouse") setActive(index);
                    }}
                    onFocus={() => setActive(index)}
                    onKeyDown={(e) => onKeyDown(e, index)}
                    className="relative flex h-full min-w-0 flex-1 items-end rounded-t-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
                  >
                    {/* Day with nothing logged: a faint stub, so the gap reads
                        as "no data" rather than a missing bar. */}
                    {d.calories === 0 ? (
                      <span
                        aria-hidden="true"
                        className="mx-auto h-1 w-1 rounded-full bg-foreground/15"
                      />
                    ) : (
                      <span
                        data-bar
                        aria-hidden="true"
                        className={cn(
                          "w-full rounded-t-md transition-[opacity,filter] duration-300",
                          BAR_FILL[d.status ?? "none"],
                          isActive
                            ? "brightness-110"
                            : "group-hover/chart:opacity-45",
                        )}
                        style={{ height: `${height}%` }}
                      />
                    )}
                    {isActive && d.calories > 0 && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 -translate-y-full rounded-md bg-foreground px-1.5 py-0.5 text-[0.65rem] font-semibold whitespace-nowrap text-background tabular-nums shadow"
                        style={{ bottom: `calc(${height}% + 6px)` }}
                      >
                        {d.calories.toLocaleString()}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {goal && goalPct !== null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0"
                style={{ bottom: `${goalPct}%` }}
              >
                <div
                  data-goal-line
                  className="border-t-2 border-dashed border-foreground/55"
                />
                <span
                  data-goal-label
                  className="absolute right-0 bottom-1 rounded-full border border-border bg-card/90 px-2 py-0.5 text-[0.65rem] font-semibold tabular-nums shadow-sm backdrop-blur"
                >
                  Goal {goal.toLocaleString()}
                </span>
              </div>
            )}
          </div>

          {/* Date labels */}
          <div
            aria-hidden="true"
            className="mt-2 flex gap-[2px] text-[0.65rem] text-muted-foreground sm:gap-[3px]"
          >
            {days.map((d, index) => {
              const label = tickLabel(index);
              return (
                <div key={d.key} className="relative h-4 min-w-0 flex-1">
                  {label && (
                    <span
                      className={cn(
                        "absolute top-0 whitespace-nowrap",
                        index === lastIndex
                          ? "right-0 font-semibold text-foreground"
                          : "left-1/2 -translate-x-1/2",
                      )}
                    >
                      {label}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-gradient-to-t from-orange-700/80 to-[var(--turmeric)]" />
          {goal ? "Under goal" : "Calories"}
        </span>
        {goal && (
          <>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-[var(--brand)] ring-2 ring-[var(--turmeric)]/60" />
              On goal (±5%)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-[var(--chili)]" />
              Over goal
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-foreground/55" />
              Daily goal
            </span>
          </>
        )}
      </div>

      {/* Details for the selected day */}
      {day && (
        <div
          key={day.key}
          aria-live="polite"
          className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-background/60 p-4 sm:grid-cols-[1.4fr_repeat(4,1fr)]"
          style={{ animation: "fade-in 0.25s ease both" }}
        >
          <div className="col-span-2 sm:col-span-1">
            <p className="text-xs text-muted-foreground">
              {active === lastIndex ? "Today" : longDate(day.key)}
            </p>
            <p className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums">
              {day.calories.toLocaleString()}{" "}
              <span className="text-sm font-medium text-muted-foreground">
                kcal
              </span>
            </p>
            <p
              className={cn(
                "text-xs font-medium",
                day.status === "over"
                  ? "text-[var(--chili)]"
                  : "text-muted-foreground",
              )}
            >
              {day.meals === 0
                ? "Nothing logged"
                : vsGoal === null
                  ? `${day.meals} ${day.meals === 1 ? "meal" : "meals"}`
                  : day.status === "on-target"
                    ? `On goal · ${day.meals} ${day.meals === 1 ? "meal" : "meals"}`
                    : `${Math.abs(vsGoal).toLocaleString()} ${vsGoal > 0 ? "over" : "under"} goal · ${day.meals} ${day.meals === 1 ? "meal" : "meals"}`}
            </p>
          </div>
          {(
            [
              ["Protein", day.protein, "var(--chili)"],
              ["Carbs", day.carbs, "var(--turmeric)"],
              ["Fat", day.fat, "var(--brand)"],
              ["Meals", day.meals, "var(--cardamom)"],
            ] as const
          ).map(([label, value, color]) => (
            <div key={label}>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span
                  className="size-1.5 rounded-full"
                  style={{ background: color }}
                />
                {label}
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">
                {Math.round(value)}
                {label === "Meals" ? "" : "g"}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
