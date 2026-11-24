import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signout } from "~/app/auth/actions";
import { LogoMark } from "~/components/brand/logo";
import { createClient } from "~/lib/supabase/server";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your profile" };

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Onboarding is a one-time flow. If this user has already completed it, send
  // them straight to the dashboard.
  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_completed")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.onboarding_completed) {
    redirect("/dashboard");
  }

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div
        aria-hidden="true"
        className="absolute -top-1/3 left-1/2 -z-10 size-[52rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,var(--glow),transparent_62%)]"
      />
      <div className="stagger-in w-full max-w-lg">
        <div className="mb-8 space-y-2 text-center">
          <LogoMark className="mx-auto mb-4 size-12" />
          <p className="eyebrow">Welcome to TrackDesiCalories</p>
          <h1 className="text-4xl font-medium tracking-[-0.035em] sm:text-5xl">
            Let&apos;s set up{" "}
            <span className="font-display text-orange-600 dark:text-orange-400">
              your profile
            </span>
          </h1>
          <p className="text-sm text-muted-foreground">
            A few quick questions so we can calculate your daily calorie goal.
            You can change any of this later in Settings.
          </p>
        </div>

        <OnboardingForm />

        {/* An escape hatch for someone who signed in with the wrong account:
            onboarding sits outside the app chrome, so there's no other way
            out of it. */}
        <form
          action={signout}
          className="mt-6 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-sm text-muted-foreground"
        >
          <span>Signed in as {user.email ?? "your account"}.</span>
          <button
            type="submit"
            className="font-medium text-foreground underline underline-offset-4 hover:text-orange-600"
          >
            Not you? Sign out
          </button>
        </form>
      </div>
    </main>
  );
}
