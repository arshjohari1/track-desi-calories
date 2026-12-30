/**
 * Limits for a custom daily calorie goal. Shared by the settings form and the
 * server action. The recommendation itself never goes below 1,200 kcal; a
 * custom goal may, with a warning, since some people follow a plan from a
 * doctor or dietitian.
 */
export const CUSTOM_GOAL_MIN = 800;
export const CUSTOM_GOAL_MAX = 10_000;
export const LOW_GOAL_WARNING_BELOW = 1_200;

export type CalorieGoal = {
  /** The goal the app uses (custom or recommended), or null if never set. */
  target: number | null;
  /** True when the user typed the goal; profile changes then leave it alone. */
  custom: boolean;
};
