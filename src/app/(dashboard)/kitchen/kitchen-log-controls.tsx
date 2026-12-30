"use client";

import { useState } from "react";
import { PortionPicker } from "~/components/meals/portion-picker";
import { formatPortion, scaleNutrition } from "~/lib/portion";
import { LogDishButton } from "./log-dish-button";

/**
 * A Kitchen card's logging controls: a portion multiplier (so "I had two of
 * those" or "only half today" doesn't need a new scan) above the log button.
 */
export function KitchenLogControls({
  dishId,
  servingSummary,
  calories,
}: {
  dishId: string;
  servingSummary: string | null;
  calories: number;
}) {
  const [portion, setPortion] = useState(1);
  const scaledCalories = scaleNutrition(
    { calories, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0 },
    portion,
  ).calories;

  return (
    <div className="flex flex-col gap-2.5">
      <PortionPicker
        value={portion}
        onChange={setPortion}
        label="Portion"
        compact
      />
      {portion !== 1 && (
        <p className="text-xs text-muted-foreground">
          {formatPortion(portion)}× ={" "}
          <span className="font-semibold text-foreground">
            {scaledCalories.toLocaleString()} kcal
          </span>
        </p>
      )}
      <LogDishButton
        dishId={dishId}
        servingSummary={servingSummary}
        portion={portion}
      />
    </div>
  );
}
