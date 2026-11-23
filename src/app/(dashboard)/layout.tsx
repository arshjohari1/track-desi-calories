import { redirect } from "next/navigation";
import { GraceBanner } from "~/components/billing/grace-banner";
import { DashboardSidebar } from "~/components/dashboard/sidebar";
import { TimezoneSync } from "~/components/dashboard/timezone-sync";
import { DashboardTopbar } from "~/components/dashboard/topbar";
import { FREE_HISTORY_DAYS } from "~/lib/billing/constants";
import { fetchSubscription } from "~/lib/billing/subscription";
import { recentHistoryStart } from "~/lib/date";
import { fetchMealDaySummaries } from "~/lib/meals";
import { createClient } from "~/lib/supabase/server";
import { getUserTimeZone } from "~/lib/timezone";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // First-run gate: users who haven't finished onboarding are sent to collect
  // the basic profile info the app needs before they can use the dashboard.
  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_completed")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.onboarding_completed) {
    redirect("/onboarding");
  }

  // Read premium separately (fails safe to free) so onboarding detection never
  // depends on the billing columns existing.
  const { isPremium, graceUntil } = await fetchSubscription(supabase, user.id);
  const timeZone = await getUserTimeZone();
  // Free users' day-picker only reaches back the recent window; premium is full.
  const since = isPremium
    ? undefined
    : recentHistoryStart(timeZone, FREE_HISTORY_DAYS);
  const days = await fetchMealDaySummaries(supabase, user.id, timeZone, {
    since,
  });

  return (
    // The shell is the plain page background; cards (the `surface` utility)
    // carry their own border, highlight and shadow to lift off it.
    <div className="relative isolate flex min-h-screen bg-background">
      {/* Soft stage lighting behind the whole app: a saffron bloom top-right
          and a faint dot grid, both fixed so they stay put while scrolling. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -top-64 -right-48 size-[46rem] rounded-full bg-[radial-gradient(circle,var(--glow),transparent_62%)] opacity-70" />
        <div className="absolute inset-0 bg-[radial-gradient(color-mix(in_oklch,var(--foreground)_7%,transparent)_1px,transparent_1px)] bg-[size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
      </div>
      <TimezoneSync serverTimeZone={timeZone} />
      <DashboardSidebar
        isAdmin={user.app_metadata?.role === "admin"}
        isPremium={isPremium}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardTopbar
          email={user.email ?? ""}
          days={days}
          timeZone={timeZone}
          isAdmin={user.app_metadata?.role === "admin"}
        />
        {graceUntil && (
          <GraceBanner graceUntil={graceUntil} timeZone={timeZone} />
        )}
        <main className="page-enter flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
