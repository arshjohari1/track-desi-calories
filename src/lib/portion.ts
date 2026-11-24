/**
 * Portion multipliers: "I ate half of that" or "two of those". Shared by the
 * scan result screen, the Kitchen re-log controls and the server actions that
 * scale stored macros, so every surface rounds the same way.
 */

export const MIN_PORTION = 0.1;
export const MAX_PORTION = 10;

/** The quick-pick chips. Anything else goes in the custom field. */
export const PORTION_PRESETS = [0.5, 1, 1.5, 2] as const;

export type Nutrition = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
};

export function isValidPortion(value: number): boolean {
  return Number.isFinite(value) && value >= MIN_PORTION && value <= MAX_PORTION;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Multiply every value; calories to whole kcal, grams to 0.1 g. */
export function scaleNutrition<T extends Nutrition>(
  values: T,
  factor: number,
): T {
  return {
    ...values,
    calories: Math.round(values.calories * factor),
    protein: round1(values.protein * factor),
    carbs: round1(values.carbs * factor),
    fat: round1(values.fat * factor),
    fiber: round1(values.fiber * factor),
    sugar: round1(values.sugar * factor),
  };
}

const FRACTIONS: Record<string, string> = {
  "0.25": "¼",
  "0.5": "½",
  "0.75": "¾",
};

/** 0.5 → "½", 1.5 → "1½", 2 → "2", 1.3 → "1.3". */
export function formatPortion(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const whole = Math.floor(rounded);
  const fraction = FRACTIONS[String(Math.round((rounded - whole) * 100) / 100)];
  if (fraction) return whole === 0 ? fraction : `${whole}${fraction}`;
  return String(Math.round(rounded * 10) / 10);
}

/**
 * The serving text for a scaled portion, e.g. "1½ × 1 medium bowl". Unscaled
 * portions keep their original text.
 */
export function describePortion(
  servingSummary: string | null,
  factor: number,
): string | null {
  if (factor === 1) return servingSummary;
  return `${formatPortion(factor)} × ${servingSummary?.trim() || "1 serving"}`.slice(
    0,
    500,
  );
}
