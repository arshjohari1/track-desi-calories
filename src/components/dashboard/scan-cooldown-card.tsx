"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { KitchenIcon, PlusIcon, ScanIcon } from "~/components/dashboard/icons";
import { PREMIUM_FAIR_USE_SCANS_PER_MONTH } from "~/lib/billing/constants";

/**
 * Shown when a Premium member hits the fair-use spacing (scans are 15 minutes
 * apart after PREMIUM_FAIR_USE_SCANS_PER_MONTH in 30 days). It's an expected,
 * temporary pause for a paying user — not an error and not an upsell — so it
 * stays calm, says exactly when the next scan is ready, counts down, and clears
 * itself (calling onReady) when the wait is over.
 */
export function ScanCooldownCard({
  availableAt,
  onReady,
}: {
  /** Epoch milliseconds when the next scan is allowed. */
  availableAt: number;
  onReady: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const remainingMs = Math.max(0, availableAt - now);

  useEffect(() => {
    if (remainingMs === 0) {
      onReady();
      return;
    }
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.min(remainingMs, 1000),
    );
    return () => clearTimeout(timer);
  }, [remainingMs, onReady]);

  const minutes = Math.floor(remainingMs / 60_000);
  const seconds = Math.floor((remainingMs % 60_000) / 1000);
  const readyTime = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(availableAt));

  return (
    <section
      aria-label="Scans paused"
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <ScanIcon className="size-5" />
        </span>
        <div>
          <h3 className="font-semibold">Short pause between scans</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            You’ve scanned a lot this month, so Premium scans are spaced 15
            minutes apart for now. Your next scan is ready at{" "}
            <span className="font-medium text-foreground">{readyTime}</span>.
          </p>
        </div>
      </div>

      <p
        className="font-mono text-2xl font-semibold tabular-nums"
        role="timer"
        aria-live="off"
        aria-label={`Next scan in ${minutes} minutes ${seconds} seconds`}
      >
        {minutes}:{String(seconds).padStart(2, "0")}
      </p>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/kitchen"
          className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-muted"
        >
          <KitchenIcon className="size-4" />
          Log from Kitchen
        </Link>
        <Link
          href="/scan?mode=manual"
          className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-muted"
        >
          <PlusIcon className="size-4" />
          Enter manually
        </Link>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        Spacing starts after {PREMIUM_FAIR_USE_SCANS_PER_MONTH} scans in 30 days
        and eases off as older scans age out. It’s a short pause, not a limit —
        Kitchen re-logs and manual entries are always available.
      </p>
    </section>
  );
}
