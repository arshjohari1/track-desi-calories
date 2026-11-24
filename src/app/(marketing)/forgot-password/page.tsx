import type { Metadata } from "next";
import Link from "next/link";
import { requestPasswordReset } from "~/app/auth/actions";
import {
  AUTH_INPUT,
  AUTH_SUBMIT,
  AuthAlerts,
  AuthShell,
} from "~/components/auth-shell";
import { SubmitButton } from "~/components/submit-button";
import { authErrorMessage, authNoticeMessage } from "~/lib/auth-messages";

export const metadata: Metadata = { title: "Reset your password" };

/** Step 1 of a password reset: email the user a one-time sign-in link. */
export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  const { error, message } = await searchParams;
  const notice = authNoticeMessage(message);

  return (
    <AuthShell
      eyebrow="Password reset"
      title="Forgot your"
      accent="password?"
      subtitle="Enter your account's email and we'll send you a link to choose a new one."
    >
      <AuthAlerts error={authErrorMessage(error)} notice={notice} />

      <form action={requestPasswordReset} className="space-y-4">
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
            className={AUTH_INPUT}
          />
        </div>

        <SubmitButton pendingLabel="Sending…" className={AUTH_SUBMIT}>
          {notice ? "Send another link" : "Send reset link"}
        </SubmitButton>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Signed up with Google? Just{" "}
        <Link
          href="/login"
          className="font-medium text-foreground underline decoration-orange-500 decoration-2 underline-offset-4 hover:text-orange-600"
        >
          sign in with Google
        </Link>{" "}
        instead.
      </p>
    </AuthShell>
  );
}
