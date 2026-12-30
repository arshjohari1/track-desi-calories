import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Stable React keys for a list of strings that may repeat (AI-written
 * assumptions and notes can). The nth copy of a value gets `value#n`, so keys
 * stay unique without falling back to array indexes.
 */
export function withOccurrenceKeys<T>(
  items: T[],
  toText: (item: T) => string,
): Array<{ key: string; item: T }> {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const text = toText(item);
    const n = seen.get(text) ?? 0;
    seen.set(text, n + 1);
    return { key: `${text}#${n}`, item };
  });
}
