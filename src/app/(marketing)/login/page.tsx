import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { login } from "~/app/auth/actions";
import {
  AUTH_INPUT,
  AUTH_SUBMIT,
  AuthAlerts,
  AuthShell,
} from "~/components/auth-shell";
import { GoogleSignInButton } from "~/components/google-sign-in-button";
import { SubmitButton } from "~/components/submit-button";
import { authErrorMessage, authNoticeMessage } from "~/lib/auth-messages";
import { createClient } from "~/lib/supabase/server";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  // Already signed in? There's nothing to do here — send them into the app.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    redirect("/dashboard");
  }

  const { error, message } = await searchParams;

  return (
    <AuthShell
      eyebrow="Sign in"
      title="Welcome"
      accent="back."
      subtitle="Sign in to your account"
    >
      <AuthAlerts
        error={authErrorMessage(error)}
        notice={authNoticeMessage(message)}
      />

      <form action={login} className="space-y-4">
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

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            placeholder="••••••••"
            className={AUTH_INPUT}
          />
        </div>

        <SubmitButton pendingLabel="Signing in…" className={AUTH_SUBMIT}>
          Sign in
        </SubmitButton>
      </form>

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="eyebrow bg-background px-3">or</span>
        </div>
      </div>

      <GoogleSignInButton />

      <p className="text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link
          href="/signup"
          className="font-medium text-foreground underline decoration-orange-500 decoration-2 underline-offset-4 hover:text-orange-600"
        >
          Sign up
        </Link>
      </p>
    </AuthShell>
  );
}
