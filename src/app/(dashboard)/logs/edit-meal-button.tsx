"use client";

import { NutritionEditorDialog } from "~/components/meals/nutrition-editor-dialog";
import { withNetworkFallback } from "~/lib/action-client";
import type { MealDateBounds } from "~/lib/meal-time";
import { updateMeal } from "./actions";

const updateMealSafely = withNetworkFallback(updateMeal);

/** The pencil on a logged meal: fix its name, numbers, portion or time. */
export function EditMealButton({
  meal,
  date,
  time,
  bounds,
}: {
  meal: {
    id: string;
    dishName: string;
    servingSummary: string | null;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    sugar: number;
  };
  /** When it was eaten, in the user's zone (`YYYY-MM-DD`, `HH:mm`). */
  date: string;
  time: string;
  bounds: MealDateBounds;
}) {
  return (
    <NutritionEditorDialog
      title="Edit meal"
      description="Fix the name, portion or numbers, or move it to the day and time you actually ate it."
      triggerLabel={`Edit ${meal.dishName}`}
      values={{
        name: meal.dishName,
        servingSummary: meal.servingSummary,
        calories: meal.calories,
        protein: meal.protein,
        carbs: meal.carbs,
        fat: meal.fat,
        fiber: meal.fiber,
        sugar: meal.sugar,
      }}
      when={{ date, time, bounds }}
      onSave={({ eatenAt, ...values }) =>
        updateMealSafely({
          id: meal.id,
          ...values,
          eatenAt: eatenAt ?? "",
        })
      }
    />
  );
}
