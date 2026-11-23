import Link from "next/link";
import { redirect } from "next/navigation";
import { login } from "~/app/auth/actions";
import { AUTH_INPUT, AUTH_SUBMIT, AuthShell } from "~/components/auth-shell";
import { GoogleSignInButton } from "~/components/google-sign-in-button";
import { createClient } from "~/lib/supabase/server";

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
      {message && (
        <p
          role="status"
          className="rounded-lg border border-border bg-muted px-4 py-3 text-sm"
        >
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-800 dark:bg-red-950 dark:text-red-400">
          {error}
        </p>
      )}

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
          <label htmlFor="password" className="text-sm font-medium">
            Password
          </label>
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

        <button type="submit" className={AUTH_SUBMIT}>
          Sign in
        </button>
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
