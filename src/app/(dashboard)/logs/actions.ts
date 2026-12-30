"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mealFieldError } from "~/lib/meal-limits";
import { resolveEatenAt } from "~/lib/meal-time-server";
import { editableNutritionSchema } from "~/lib/nutrition-schema";
import { createClient } from "~/lib/supabase/server";

export type DeleteMealResult = { ok: true } | { ok: false; error: string };
export type UpdateMealResult = DeleteMealResult;

const updateMealSchema = editableNutritionSchema.extend({
  id: z.uuid(),
  /** When it was eaten, as an ISO instant. */
  eatenAt: z.string().min(1).max(40),
});

export type UpdateMealInput = z.input<typeof updateMealSchema>;

/**
 * Correct a logged meal: its name, portion text, numbers, or when it was eaten
 * (moving it to another day). Photo, AI notes and confidence are kept.
 */
export async function updateMeal(
  input: UpdateMealInput,
): Promise<UpdateMealResult> {
  const parsed = updateMealSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        mealFieldError(parsed.error.issues[0]?.path[0]) ??
        "Some details of this meal are missing. Please try again.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "You need to be signed in to edit a meal." };
  }

  const m = parsed.data;
  const when = await resolveEatenAt(supabase, user.id, m.eatenAt);
  if (!when.ok) return { ok: false, error: when.error };

  const { data, error } = await supabase
    .from("meals")
    .update({
      dish_name: m.name,
      serving_summary: m.servingSummary,
      calories: m.calories,
      protein: m.protein,
      carbs: m.carbs,
      fat: m.fat,
      fiber: m.fiber,
      sugar: m.sugar,
      eaten_at: when.eatenAt,
    })
    .eq("id", m.id)
    .eq("user_id", user.id)
    .select("id");

  if (error) {
    console.error("[updateMeal]", error);
    return { ok: false, error: "Couldn't save this meal. Please try again." };
  }
  if (!data?.length)
    return { ok: false, error: "That meal couldn't be found." };

  revalidatePath("/logs");
  revalidatePath("/dashboard");
  revalidatePath("/trends");
  return { ok: true };
}

const mealIdSchema = z.uuid();

/** Remove one of the current user's logged meals. RLS also scopes this to the
 * owner; the explicit user_id filter is defense in depth. */
export async function deleteMeal(mealId: string): Promise<DeleteMealResult> {
  const parsed = mealIdSchema.safeParse(mealId);
  if (!parsed.success) {
    return { ok: false, error: "That meal couldn't be found." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "You need to be signed in to delete a meal." };
  }

  const { error } = await supabase
    .from("meals")
    .delete()
    .eq("id", parsed.data)
    .eq("user_id", user.id);

  if (error) {
    console.error("[deleteMeal]", error);
    return { ok: false, error: "Couldn't delete this meal. Please try again." };
  }

  // Drop it from the history and recompute the dashboard tracker.
  revalidatePath("/logs");
  revalidatePath("/dashboard");
  return { ok: true };
}
