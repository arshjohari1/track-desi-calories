/**
 * Calories implied by a food's macros, using the standard Atwater factors:
 * protein and digestible carbohydrate ≈ 4 kcal/g, fat ≈ 9 kcal/g, and dietary
 * fiber ≈ 2 kcal/g. Nutrition labels count fiber inside total carbohydrate,
 * so it's taken out of the carb figure before carbs get their 4 kcal/g.
 * Sugar is already part of carbs and adds nothing on its own.
 */
export function caloriesFromMacros({
  protein,
  carbs,
  fat,
  fiber,
}: {
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}): number {
  const fiberInCarbs = Math.min(Math.max(fiber, 0), Math.max(carbs, 0));
  const digestibleCarbs = Math.max(carbs, 0) - fiberInCarbs;
  return Math.round(
    4 * Math.max(protein, 0) +
      4 * digestibleCarbs +
      2 * fiberInCarbs +
      9 * Math.max(fat, 0),
  );
}

/**
 * Whether typed calories are far enough from what the macros add up to that
 * one of the numbers is probably a typo. Labels round each figure and some
 * foods (alcohol, sugar alcohols) don't follow the factors exactly, so only a
 * large gap counts: over 30% and over 60 kcal.
 */
export function caloriesLookOff(calories: number, fromMacros: number): boolean {
  if (calories <= 0 || fromMacros <= 0) return false;
  const gap = Math.abs(calories - fromMacros);
  return gap > 60 && gap / fromMacros > 0.3;
}
