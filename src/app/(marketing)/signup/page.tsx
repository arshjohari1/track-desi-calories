import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CredentialsForm } from "~/components/auth/credentials-form";
import { GoogleSection } from "~/components/auth/google-section";
import { AuthShell } from "~/components/auth-shell";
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
      <CredentialsForm mode="signup" urlError={error} />

      <GoogleSection />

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
