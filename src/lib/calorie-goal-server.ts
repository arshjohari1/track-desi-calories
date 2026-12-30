import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalorieGoal } from "~/lib/calorie-goal";

/**
 * The user's calorie goal and whether it's custom. Reads the custom flag in
 * its own query and treats a failure as "not custom", so the app keeps working
 * (with recommended goals only) if the custom_calorie_goal migration hasn't
 * been applied yet.
 */
export async function fetchCalorieGoal(
  supabase: SupabaseClient,
  userId: string,
): Promise<CalorieGoal> {
  const withFlag = await supabase
    .from("profiles")
    .select("daily_calorie_target, calorie_goal_custom")
    .eq("id", userId)
    .maybeSingle();
  if (!withFlag.error) {
    return {
      target: withFlag.data?.daily_calorie_target ?? null,
      custom: Boolean(withFlag.data?.calorie_goal_custom),
    };
  }

  const { data } = await supabase
    .from("profiles")
    .select("daily_calorie_target")
    .eq("id", userId)
    .maybeSingle();
  return { target: data?.daily_calorie_target ?? null, custom: false };
}
