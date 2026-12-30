"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type State =
  | "checking"
  | "syncing"
  | "active"
  | "pending"
  | "expired"
  | "delayed"
  | "error";

/** sessionStorage key marking a checkout whose welcome was already shown. */
function welcomedKey(sessionId: string) {
  return `checkout-welcomed:${sessionId}`;
}

export function CheckoutReturn({ sessionId }: { sessionId: string }) {
  const [attempt, setAttempt] = useState(0);
  // null until we've checked whether this checkout was already welcomed.
  const [welcomed, setWelcomed] = useState<boolean | null>(null);

  // The return URL keeps ?checkout=success&session_id=… so that the status
  // check survives the router refresh that unlocks Premium. Once the welcome
  // has been shown, a reload (or coming back to the tab later) would show it
  // again forever; instead, drop the card and tidy the address bar.
  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(welcomedKey(sessionId)) !== null;
    } catch {
      // Storage blocked (private mode): just show the status card.
    }
    setWelcomed(seen);
    if (seen) {
      const url = new URL(window.location.href);
      url.searchParams.delete("checkout");
      url.searchParams.delete("session_id");
      window.history.replaceState(window.history.state, "", url);
    }
  }, [sessionId]);

  if (welcomed !== false) return null;
  return (
    <CheckoutStatus
      key={attempt}
      sessionId={sessionId}
      onRetry={() => setAttempt((value) => value + 1)}
    />
  );
}

function CheckoutStatus({
  sessionId,
  onRetry,
}: {
  sessionId: string;
  onRetry: () => void;
}) {
  const router = useRouter();
  const [state, setState] = useState<State>("checking");
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let polls = 0;
    async function check() {
      try {
        const response = await fetch(
          `/api/stripe/status?session_id=${encodeURIComponent(sessionId)}`,
          {
            cache: "no-store",
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(10_000),
            ]),
          },
        );
        if (!response.ok) throw new Error("Confirmation unavailable");
        const result = (await response.json()) as {
          state: "active" | "syncing" | "pending" | "expired";
        };
        if (controller.signal.aborted) return;
        setState(result.state);
        if (result.state === "active") {
          try {
            sessionStorage.setItem(welcomedKey(sessionId), "1");
          } catch {
            // Storage blocked: the card simply shows again on reload.
          }
          router.refresh();
        } else if (result.state === "syncing" || result.state === "pending") {
          if (++polls < 20) timer = setTimeout(check, 2500);
          else setState("delayed");
        }
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    }
    void check();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [sessionId, router]);

  const message: Record<State, { title: string; detail: string }> = {
    checking: {
      title: "Checking your checkout",
      detail: "We'll confirm payment and update your plan automatically.",
    },
    syncing: {
      title: "Payment confirmed. Updating your plan…",
      detail: "Keep this page open for a moment. You don't need to pay again.",
    },
    active: {
      title: "Welcome to Premium",
      detail:
        "Your full history, trends, export, and unlimited Kitchen are ready.",
    },
    pending: {
      title: "Checkout hasn't completed yet",
      detail: "Your plan will update after Stripe confirms payment.",
    },
    expired: {
      title: "This checkout has expired",
      detail: "Choose a plan to start a new checkout.",
    },
    delayed: {
      title: "Your plan is taking a little longer to update",
      detail:
        "If you completed payment, don't pay again. Check your plan below or try confirmation again.",
    },
    error: {
      title: "We couldn't confirm your checkout",
      detail:
        "Check your billing settings or try again. This message doesn't change your plan.",
    },
  };
  return (
    <section
      aria-label="Checkout confirmation"
      className="mb-6 rounded-2xl border border-border bg-card p-5 sm:p-6"
    >
      <div role="status" aria-live="polite">
        <p className="font-semibold tracking-tight">{message[state].title}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {message[state].detail}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm font-semibold">
        {(state === "error" || state === "delayed") && (
          <button
            type="button"
            onClick={onRetry}
            className="min-h-11 rounded-lg border border-border px-4 hover:bg-muted"
          >
            Check again
          </button>
        )}
        <Link
          href={state === "expired" ? "/pricing" : "/settings?tab=billing"}
          className="inline-flex min-h-11 items-center underline underline-offset-4"
        >
          {state === "expired" ? "Choose a plan" : "View plan & billing"}
        </Link>
      </div>
    </section>
  );
}
