import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CredentialsForm } from "~/components/auth/credentials-form";
import { GoogleSection } from "~/components/auth/google-section";
import { AuthShell } from "~/components/auth-shell";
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
      <CredentialsForm mode="login" urlError={error} urlNotice={message} />

      <GoogleSection />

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
