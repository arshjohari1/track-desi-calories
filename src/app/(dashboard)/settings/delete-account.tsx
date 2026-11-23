"use client";

import { useActionState, useId, useState } from "react";
import { type DeleteAccountState, deleteAccount } from "./actions";

const CONFIRMATION = "DELETE";

/**
 * Permanent account deletion. Spells out exactly what is removed and, for
 * subscribers, that billing stops now with no refund — then requires typing the
 * confirmation word (checked again on the server).
 */
export function DeleteAccount({
  hasSubscription,
}: {
  /** A Premium subscription is still billing (or retrying a payment). */
  hasSubscription: boolean;
}) {
  const [state, formAction, isPending] = useActionState<
    DeleteAccountState,
    FormData
  >(deleteAccount, {});
  const [typed, setTyped] = useState("");
  const inputId = useId();
  const errorId = useId();
  const confirmed = typed === CONFIRMATION;

  return (
    <section
      aria-labelledby={`${inputId}-title`}
      className="rounded-xl border border-destructive/40 bg-card p-6"
    >
      <h2 id={`${inputId}-title`} className="text-lg font-semibold">
        Delete account
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        This permanently deletes your account, profile, logged meals, photos,
        saved Kitchen dishes, and scan history. It can’t be undone.
      </p>
      {hasSubscription && (
        <p className="mt-3 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm leading-relaxed">
          <span className="font-semibold">
            Your Premium subscription will be cancelled immediately.
          </span>{" "}
          <span className="text-muted-foreground">
            You won’t be charged again, and remaining paid time isn’t refunded.
            To keep Premium until the end of your billing period instead, cancel
            in the Billing tab and delete your account later.
          </span>
        </p>
      )}
      <form action={formAction} className="mt-5 flex flex-col gap-3">
        <label htmlFor={inputId} className="text-sm">
          Type <span className="font-mono font-semibold">{CONFIRMATION}</span>{" "}
          to confirm
        </label>
        <input
          id={inputId}
          name="confirmation"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          aria-describedby={state.error ? errorId : undefined}
          className="w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-sm sm:max-w-xs"
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            type="submit"
            disabled={!confirmed || isPending}
            className="min-h-11 rounded-lg bg-destructive px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? "Deleting…" : "Delete my account"}
          </button>
          {state.error && (
            <p
              id={errorId}
              role="alert"
              className="text-sm font-medium text-destructive"
            >
              {state.error}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
