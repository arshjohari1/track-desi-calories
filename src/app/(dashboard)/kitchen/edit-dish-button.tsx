"use client";

import { NutritionEditorDialog } from "~/components/meals/nutrition-editor-dialog";
import { withNetworkFallback } from "~/lib/action-client";
import { updateKitchenDish } from "./actions";

const updateKitchenDishSafely = withNetworkFallback(updateKitchenDish);

/** The pencil on a Kitchen card: rename the dish or correct its numbers. */
export function EditDishButton({
  dish,
}: {
  dish: {
    id: string;
    name: string;
    servingSummary: string | null;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    sugar: number;
  };
}) {
  return (
    <NutritionEditorDialog
      title="Edit dish"
      description="Rename it or correct the portion and numbers. Meals you've already logged keep their values; only future logs change."
      triggerLabel={`Edit ${dish.name}`}
      values={{
        name: dish.name,
        servingSummary: dish.servingSummary,
        calories: dish.calories,
        protein: dish.protein,
        carbs: dish.carbs,
        fat: dish.fat,
        fiber: dish.fiber,
        sugar: dish.sugar,
      }}
      onSave={(values) => updateKitchenDishSafely({ id: dish.id, ...values })}
    />
  );
}
