"use client";

import { useId, useRef, useState } from "react";
import type { PlanId } from "~/lib/billing/constants";

/**
 * Kicks off a billing redirect: POSTs to a Stripe route, then sends the browser
 * to the returned URL (Checkout or the Billing Portal). Shared by the Upgrade
 * and Manage-billing buttons.
 */
function useBillingRedirect(
  url: string,
  body?: unknown,
  onBusyChange?: (busy: boolean) => void,
) {
  const busy = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    onBusyChange?.(true);
    setError(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
        signal: AbortSignal.timeout(20_000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(
          data.error ?? "Couldn't open billing. Please try again.",
        );
      }
      const destination = new URL(data.url);
      if (
        destination.protocol !== "https:" ||
        !["checkout.stripe.com", "billing.stripe.com"].includes(
          destination.hostname,
        )
      ) {
        throw new Error("Couldn't open secure billing. Please try again.");
      }
      window.location.assign(destination.href);
    } catch (error) {
      setError(
        error instanceof Error && error.name !== "TimeoutError"
          ? error.message
          : "Billing took too long to respond. Please try again.",
      );
      busy.current = false;
      setLoading(false);
      onBusyChange?.(false);
    }
  };

  return { go, loading, error };
}

export function UpgradeButton({
  plan = "annual",
  className,
  children,
  loadingLabel = "Starting…",
  onBusyChange,
}: {
  plan?: PlanId;
  className?: string;
  children: React.ReactNode;
  loadingLabel?: string;
  onBusyChange?: (busy: boolean) => void;
}) {
  const errorId = useId();
  const { go, loading, error } = useBillingRedirect(
    "/api/stripe/checkout",
    {
      plan,
    },
    onBusyChange,
  );

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={go}
        disabled={loading}
        aria-busy={loading}
        aria-describedby={error ? errorId : undefined}
        className={className}
      >
        {loading ? loadingLabel : children}
      </button>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error} Your plan stays the same until checkout is complete.
        </p>
      )}
    </div>
  );
}

export function ManageBillingButton({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const errorId = useId();
  const { go, loading, error } = useBillingRedirect("/api/stripe/portal");

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={go}
        disabled={loading}
        aria-busy={loading}
        aria-describedby={error ? errorId : undefined}
        className={className}
      >
        {loading ? "Opening…" : children}
      </button>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
