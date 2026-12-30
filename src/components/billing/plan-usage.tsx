import Link from "next/link";
import {
  FREE_DAILY_SCANS,
  FREE_HISTORY_DAYS,
  FREE_KITCHEN_DISHES,
} from "~/lib/billing/constants";
import type { ScanUsage } from "~/lib/billing/scan-metering";

const scanSlots = Array.from({ length: FREE_DAILY_SCANS }, (_, position) => ({
  id: `scan-${position}`,
  position,
}));

export function ScanAllowance({
  usage,
  needsPayment = false,
  canUpgrade = true,
}: {
  usage: ScanUsage;
  /** A renewal failed: point to billing instead of upgrading. */
  needsPayment?: boolean;
  /** False while billing is off: there is no plan to offer. */
  canUpgrade?: boolean;
}) {
  const left =
    usage.used === null ? null : Math.max(0, FREE_DAILY_SCANS - usage.used);
  const reset = usage.resetsAt
    ? new Intl.DateTimeFormat("en-US", {
        timeZone: usage.timeZone,
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      }).format(new Date(usage.resetsAt))
    : null;
  return (
    <section
      aria-label="Daily scan allowance"
      className="rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">
            {left === null
              ? "Scan allowance unavailable"
              : `${left} of ${FREE_DAILY_SCANS} free scans left today`}
          </p>
          <p
            className="mt-1 text-xs leading-relaxed text-muted-foreground"
            title={usage.timeZone}
          >
            {reset
              ? `${needsPayment ? "Unlimited scans return once your payment goes through. " : ""}Resets ${reset}. Meal photos and labels share this allowance.`
              : "Please try again shortly. Manual entry is always available."}
          </p>
        </div>
        {canUpgrade && (
          <Link
            href={needsPayment ? "/settings?tab=billing" : "/pricing"}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm font-semibold hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {needsPayment ? "Update payment" : "See Premium"}
          </Link>
        )}
      </div>
      {left !== null && (
        <div>
          <meter
            className="sr-only"
            aria-label="Free scans remaining"
            min={0}
            max={FREE_DAILY_SCANS}
            value={left}
          />
          <div aria-hidden="true" className="mt-3 flex gap-1.5">
            {scanSlots.map((slot) => (
              <span
                key={slot.id}
                className={`h-1.5 flex-1 rounded-full ${slot.position < left ? "bg-gradient-to-r from-orange-500 to-orange-600" : "bg-muted"}`}
              />
            ))}
          </div>
        </div>
      )}
      {left === 0 && (
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          You can keep tracking with{" "}
          <Link
            href="/scan?mode=manual"
            className="font-medium text-foreground underline underline-offset-4"
          >
            manual entry
          </Link>{" "}
          or{" "}
          <Link
            href="/kitchen"
            className="font-medium text-foreground underline underline-offset-4"
          >
            Kitchen re-logs
          </Link>
          . Both are free and use no scans.
        </p>
      )}
    </section>
  );
}

export function KitchenAllowance({ count }: { count: number }) {
  return (
    <section
      aria-label="Saved dish allowance"
      className="rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold">
          {count} / {FREE_KITCHEN_DISHES} saved Kitchen dishes
        </p>
        <Link
          href="/pricing"
          className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
        >
          Unlimited Kitchen with Premium
        </Link>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        {count > FREE_KITCHEN_DISHES
          ? `All your saved dishes remain available for re-logging. Free can save a new dish once your Kitchen has fewer than ${FREE_KITCHEN_DISHES} dishes.`
          : count === FREE_KITCHEN_DISHES
            ? "Your Free Kitchen is full. Existing dishes stay available for unlimited re-logging; remove a dish to save a new one."
            : "Save your everyday dishes once, then re-log them as often as you like. Re-logs never use a scan."}
      </p>
    </section>
  );
}

export function HistoryAllowance() {
  return (
    <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm leading-relaxed text-muted-foreground">
      Free includes your most recent{" "}
      <span className="font-semibold text-foreground">
        {FREE_HISTORY_DAYS} days, including today
      </span>
      . Older meals stay saved. Premium adds full history, Trends, and CSV
      export.
    </div>
  );
}
