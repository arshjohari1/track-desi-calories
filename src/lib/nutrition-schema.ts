import { z } from "zod";
import { MAX_MACRO_GRAMS, MAX_MEAL_CALORIES } from "~/lib/meal-limits";

/**
 * The fields a person can edit on a logged meal or a saved Kitchen dish: its
 * name, the portion text, and the numbers. Shared so both editors validate the
 * same way.
 */
export const editableNutritionSchema = z.object({
  name: z.string().trim().min(1).max(200),
  servingSummary: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .transform((value) => (value ? value : null)),
  calories: z.number().min(0).max(MAX_MEAL_CALORIES),
  protein: z.number().min(0).max(MAX_MACRO_GRAMS),
  carbs: z.number().min(0).max(MAX_MACRO_GRAMS),
  fat: z.number().min(0).max(MAX_MACRO_GRAMS),
  fiber: z.number().min(0).max(MAX_MACRO_GRAMS),
  sugar: z.number().min(0).max(MAX_MACRO_GRAMS),
});

export type EditableNutrition = z.input<typeof editableNutritionSchema>;
