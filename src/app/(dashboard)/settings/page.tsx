import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { fetchScanUsage } from "~/lib/billing/scan-metering";
import { fetchSubscription } from "~/lib/billing/subscription";
import { fetchCalorieGoal } from "~/lib/calorie-goal-server";
import { fetchKitchenDishCount } from "~/lib/kitchen";
import { calculateDailyCalorieTarget } from "~/lib/onboarding";
import { createClient } from "~/lib/supabase/server";
import { getUserTimeZone } from "~/lib/timezone";
import { DEFAULT_UNITS, isValidUnits, UNITS_COOKIE } from "~/lib/units";
import type { ProfileValues } from "./profile-form";
import { SettingsClient } from "./settings-client";

export const metadata: Metadata = { title: "Settings" };

// Server component: load the user's canonical (metric) profile so the Profile
// tab's editor can be pre-filled. The dashboard layout already gates unfinished
// onboarding, so a profile row is expected here.
export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("goal, sex, age, height_cm, weight_kg, activity_level")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    redirect("/onboarding");
  }

  const subscription = await fetchSubscription(supabase, user.id);
  const timeZone = await getUserTimeZone();
  const [scanUsage, kitchenCount, calorieGoal] = await Promise.all([
    subscription.unlimitedScans
      ? null
      : fetchScanUsage(supabase, user.id, timeZone),
    subscription.isPremium ? 0 : fetchKitchenDishCount(supabase, user.id),
    fetchCalorieGoal(supabase, user.id),
  ]);
  const { tab } = await searchParams;
  const initialTab =
    tab === "billing" ? "billing" : tab === "profile" ? "profile" : "account";

  const values: ProfileValues = {
    goal: profile.goal,
    sex: profile.sex,
    age: Number(profile.age),
    heightCm: Number(profile.height_cm),
    weightKg: Number(profile.weight_kg),
    activityLevel: profile.activity_level,
  };

  // Default the form's unit toggle to whatever the user last chose (cookie).
  const unitsCookie = (await cookies()).get(UNITS_COOKIE)?.value;
  const defaultUnits = isValidUnits(unitsCookie) ? unitsCookie : DEFAULT_UNITS;

  // Display name lives in Auth user_metadata; email is the login identity.
  const fullName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : "";
  const email = user.email ?? "";

  return (
    <SettingsClient
      key={initialTab}
      initialTab={initialTab}
      profile={values}
      defaultUnits={defaultUnits}
      fullName={fullName}
      email={email}
      calorieGoal={{
        ...calorieGoal,
        recommended: calculateDailyCalorieTarget(values),
      }}
      billing={{
        isChallengeEdition: subscription.isChallengeEdition,
        isPremium: subscription.isPremium,
        inGracePeriod: subscription.inGracePeriod,
        graceUntil: subscription.graceUntil,
        plan: subscription.plan,
        status: subscription.status,
        currentPeriodEnd: subscription.currentPeriodEnd,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
        scheduledPlan: subscription.scheduledPlan,
        scheduledChangeAt: subscription.scheduledChangeAt,
        hasBillingAccount: Boolean(subscription.stripeCustomerId),
        timeZone,
        scanUsage,
        kitchenCount,
      }}
    />
  );
}
