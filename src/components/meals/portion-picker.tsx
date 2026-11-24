"use client";

import { useId, useState } from "react";
import {
  formatPortion,
  isValidPortion,
  MAX_PORTION,
  MIN_PORTION,
  PORTION_PRESETS,
} from "~/lib/portion";
import { cn } from "~/lib/utils";

/**
 * "How much of it did you eat?" as a multiplier of the estimated portion:
 * chips for ½×, 1×, 1½×, 2× and a custom field for anything else. Invalid
 * custom input keeps the last good value, so the numbers never go blank.
 */
export function PortionPicker({
  value,
  onChange,
  label = "Portion",
  compact = false,
}: {
  value: number;
  onChange: (value: number) => void;
  label?: string;
  compact?: boolean;
}) {
  const id = useId();
  const isPreset = (PORTION_PRESETS as readonly number[]).includes(value);
  const [customOpen, setCustomOpen] = useState(!isPreset);
  const [custom, setCustom] = useState(isPreset ? "" : String(value));
  const customNum = Number.parseFloat(custom);
  const customInvalid = custom !== "" && !isValidPortion(customNum);

  const chip = (active: boolean) =>
    cn(
      "rounded-full border font-semibold tabular-nums transition-colors",
      compact
        ? "min-h-9 px-2.5 text-xs sm:min-h-0 sm:py-1"
        : "px-3 py-1.5 text-sm",
      active
        ? "border-orange-600 bg-orange-600/10 text-foreground"
        : "border-border text-muted-foreground hover:bg-muted",
    );

  return (
    <fieldset className="flex flex-col gap-2">
      <legend
        className={cn(
          "mb-1.5 font-medium",
          compact ? "text-xs text-muted-foreground" : "text-sm",
        )}
      >
        {label}
      </legend>
      <div className="flex flex-wrap items-center gap-1.5">
        {PORTION_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            aria-pressed={!customOpen && value === preset}
            onClick={() => {
              setCustomOpen(false);
              setCustom("");
              onChange(preset);
            }}
            className={chip(!customOpen && value === preset)}
          >
            {formatPortion(preset)}×
          </button>
        ))}
        <button
          type="button"
          aria-pressed={customOpen}
          onClick={() => setCustomOpen(true)}
          className={chip(customOpen)}
        >
          Other
        </button>
        {customOpen && (
          <span className="relative">
            <label htmlFor={`${id}-custom`} className="sr-only">
              Custom portion multiplier
            </label>
            <input
              id={`${id}-custom`}
              type="number"
              inputMode="decimal"
              min={MIN_PORTION}
              max={MAX_PORTION}
              step={0.1}
              value={custom}
              placeholder="e.g. 0.75"
              // biome-ignore lint/a11y/noAutofocus: appears only because the user just asked to type a value
              autoFocus
              onChange={(e) => {
                setCustom(e.target.value);
                const n = Number.parseFloat(e.target.value);
                if (isValidPortion(n)) onChange(n);
              }}
              aria-invalid={customInvalid}
              className={cn(
                "w-24 rounded-lg border bg-background py-1.5 pr-6 pl-2.5 text-sm tabular-nums focus:outline-none focus:ring-2",
                customInvalid
                  ? "border-red-500 focus:ring-red-500"
                  : "border-input focus:ring-orange-500",
              )}
            />
            <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-muted-foreground">
              ×
            </span>
          </span>
        )}
      </div>
      {customInvalid && (
        <p className="text-xs text-red-600 dark:text-red-400">
          Enter a number from {MIN_PORTION} to {MAX_PORTION}.
        </p>
      )}
    </fieldset>
  );
}
