/**
 * The largest values one logged meal or saved dish may hold. They only guard
 * against typos and garbage (no real meal comes close), and are shared by the
 * server validation and the entry forms so the forms can say what's wrong
 * before submitting instead of failing with a vague error.
 */
export const MAX_MEAL_CALORIES = 20_000;
export const MAX_MACRO_GRAMS = 5_000;

const MACRO_LABELS: Record<string, string> = {
  protein: "Protein",
  carbs: "Carbs",
  fat: "Fat",
  fiber: "Fiber",
  sugar: "Sugar",
};

/**
 * A user-facing message for the first field that failed validation, or null
 * when the failure isn't about one of the user-editable numbers or the name.
 */
export function mealFieldError(field: PropertyKey | undefined): string | null {
  if (field === "calories") {
    return `Calories must be between 0 and ${MAX_MEAL_CALORIES.toLocaleString("en-US")} kcal.`;
  }
  if (typeof field === "string" && field in MACRO_LABELS) {
    return `${MACRO_LABELS[field]} must be between 0 and ${MAX_MACRO_GRAMS.toLocaleString("en-US")} g.`;
  }
  if (field === "dishName" || field === "name") {
    return "Give this a name of up to 200 characters.";
  }
  return null;
}

/** Whether a set of values fits within the per-meal limits. */
export function withinMealLimits(values: {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
}): boolean {
  const { calories, ...macros } = values;
  return (
    calories <= MAX_MEAL_CALORIES &&
    Object.values(macros).every((grams) => grams <= MAX_MACRO_GRAMS)
  );
}
