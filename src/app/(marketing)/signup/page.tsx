import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signup } from "~/app/auth/actions";
import {
  AUTH_INPUT,
  AUTH_SUBMIT,
  AuthAlerts,
  AuthShell,
} from "~/components/auth-shell";
import { GoogleSignInButton } from "~/components/google-sign-in-button";
import { SubmitButton } from "~/components/submit-button";
import { authErrorMessage } from "~/lib/auth-messages";
import { createClient } from "~/lib/supabase/server";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  // Already signed in? There's nothing to do here — send them into the app.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    redirect("/dashboard");
  }

  const { error } = await searchParams;

  return (
    <AuthShell
      eyebrow="Create an account"
      title="Start tracking"
      accent="your desi meals."
      subtitle="It takes under a minute. For adults 18 and older."
    >
      <AuthAlerts error={authErrorMessage(error)} notice={null} />

      <form action={signup} className="space-y-4">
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
          <label htmlFor="password" className="text-sm font-medium">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="new-password"
            minLength={6}
            placeholder="••••••••"
            className={AUTH_INPUT}
          />
        </div>

        <SubmitButton
          pendingLabel="Creating your account…"
          className={AUTH_SUBMIT}
        >
          Create account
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

      <p className="text-center text-xs leading-relaxed text-muted-foreground">
        By creating an account, you agree to our{" "}
        <Link href="/terms" className="underline underline-offset-4">
          Terms of Service
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline underline-offset-4">
          Privacy Policy
        </Link>
        .
      </p>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-medium text-foreground underline decoration-orange-500 decoration-2 underline-offset-4 hover:text-orange-600"
        >
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
