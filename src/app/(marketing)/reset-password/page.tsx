import type { Metadata } from "next";
import Link from "next/link";
import { updatePassword } from "~/app/auth/actions";
import {
  AUTH_INPUT,
  AUTH_SUBMIT,
  AuthAlerts,
  AuthShell,
} from "~/components/auth-shell";
import { SubmitButton } from "~/components/submit-button";
import { authErrorMessage, authNoticeMessage } from "~/lib/auth-messages";
import { createClient } from "~/lib/supabase/server";

export const metadata: Metadata = { title: "Choose a new password" };

/**
 * Step 2 of a password reset. The emailed link goes through /auth/callback,
 * which signs the user in and sends them here to pick a new password.
 */
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  const { error, message } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const linkClass =
    "font-medium text-foreground underline decoration-orange-500 decoration-2 underline-offset-4 hover:text-orange-600";

  if (message === "password_updated" && user) {
    return (
      <AuthShell
        eyebrow="Password reset"
        title="You're all"
        accent="set."
        subtitle="Use your new password the next time you sign in."
      >
        <AuthAlerts error={null} notice={authNoticeMessage(message)} />
        <Link
          href="/dashboard"
          className={`${AUTH_SUBMIT} flex items-center justify-center`}
        >
          Continue to your dashboard
        </Link>
      </AuthShell>
    );
  }

  if (!user) {
    return (
      <AuthShell
        eyebrow="Password reset"
        title="This link has"
        accent="expired."
        subtitle="Reset links work once and only for a short time."
      >
        <p className="text-sm text-muted-foreground">
          <Link href="/forgot-password" className={linkClass}>
            Request a new reset link
          </Link>{" "}
          or{" "}
          <Link href="/login" className={linkClass}>
            sign in
          </Link>
          .
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      eyebrow="Password reset"
      title="Choose a new"
      accent="password."
      subtitle={`For ${user.email ?? "your account"}.`}
    >
      <AuthAlerts error={authErrorMessage(error)} notice={null} />

      <form action={updatePassword} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="password" className="text-sm font-medium">
            New password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            className={AUTH_INPUT}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="confirmPassword" className="text-sm font-medium">
            Confirm new password
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            className={AUTH_INPUT}
          />
        </div>

        <SubmitButton pendingLabel="Saving…" className={AUTH_SUBMIT}>
          Save new password
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
