"use client";

import Link from "next/link";
import { useActionState } from "react";
import { type AuthFormState, login, signup } from "~/app/auth/actions";
import { AuthAlerts } from "~/components/auth-alerts";
import { AUTH_INPUT, AUTH_SUBMIT } from "~/components/auth-shell";
import { PasswordInput } from "~/components/password-input";
import { SubmitButton } from "~/components/submit-button";

const INITIAL: AuthFormState = {};

/**
 * The email + password form for sign-in and sign-up. A failed attempt comes
 * back from the server action as an error code and is shown right above the
 * fields, with the email still filled in, instead of reloading the page into
 * an empty form. Success redirects from the server.
 */
export function CredentialsForm({
  mode,
  urlError,
  urlNotice,
}: {
  mode: "login" | "signup";
  /** An error code carried in the URL, e.g. from a failed Google return. */
  urlError?: string;
  /** A notice code carried in the URL, e.g. "check your email". */
  urlNotice?: string;
}) {
  const [state, formAction] = useActionState(
    mode === "login" ? login : signup,
    INITIAL,
  );
  // Codes from the URL describe what happened before this page loaded; once
  // the form has been submitted, only its own result is relevant.
  const submitted = state !== INITIAL;
  const error = submitted ? state.error : urlError;
  const badCredentials = state.error === "invalid_credentials";

  return (
    <>
      <AuthAlerts error={error} notice={submitted ? null : urlNotice} />

      <form action={formAction} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            // React resets the form after each submit; this puts the email
            // back so a wrong password doesn't cost them the email too.
            defaultValue={state.email ?? ""}
            aria-invalid={badCredentials || undefined}
            className={AUTH_INPUT}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>
            {mode === "login" && (
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Forgot password?
              </Link>
            )}
          </div>
          <PasswordInput
            id="password"
            name="password"
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            minLength={mode === "signup" ? 6 : undefined}
            className={AUTH_INPUT}
          />
        </div>

        <SubmitButton
          pendingLabel={
            mode === "login" ? "Signing in…" : "Creating your account…"
          }
          className={AUTH_SUBMIT}
        >
          {mode === "login" ? "Sign in" : "Create account"}
        </SubmitButton>
      </form>
    </>
  );
}
