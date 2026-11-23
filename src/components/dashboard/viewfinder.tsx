import type { ComponentType } from "react";
import { cn } from "~/lib/utils";

/** Class list for an upload drop zone that hosts a `Viewfinder`. */
export function dropZoneClass(dragActive: boolean) {
  return cn(
    "group relative flex w-full flex-col items-center justify-center gap-5 overflow-hidden rounded-3xl border-2 border-dashed bg-card px-6 py-16 text-center transition-all duration-500",
    dragActive
      ? "scale-[1.01] border-orange-600 bg-orange-600/5"
      : "border-border hover:border-orange-600/60",
  );
}

const CORNERS = [
  "top-0 left-0 border-t-2 border-l-2 rounded-tl-2xl",
  "top-0 right-0 border-t-2 border-r-2 rounded-tr-2xl",
  "bottom-0 left-0 border-b-2 border-l-2 rounded-bl-2xl",
  "right-0 bottom-0 border-r-2 border-b-2 rounded-br-2xl",
];

/**
 * The drop-zone graphic for photo and label uploads: a camera viewfinder with
 * corner brackets and a sweeping scan line, plus a saffron bloom behind it that
 * wakes on hover or while a file is dragged over. Decorative only.
 */
export function Viewfinder({
  icon: Icon,
  active,
}: {
  icon: ComponentType<{ className?: string }>;
  active: boolean;
}) {
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--glow),transparent_65%)] transition-opacity duration-700",
          active ? "opacity-100" : "opacity-0 group-hover:opacity-100",
        )}
      />
      <span
        aria-hidden="true"
        className="relative flex size-24 items-center justify-center"
      >
        <span className="absolute inset-0 rounded-[1.75rem] border border-orange-600/15 bg-orange-600/[0.06] transition-transform duration-700 group-hover:scale-110" />
        {CORNERS.map((c) => (
          <span
            key={c}
            className={cn(
              "absolute size-6 border-orange-500 transition-transform duration-700 group-hover:scale-90",
              c,
            )}
          />
        ))}
        <span className="animate-scan-line absolute inset-x-3 h-px bg-gradient-to-r from-transparent via-orange-500 to-transparent shadow-[0_0_12px_var(--brand)]" />
        <Icon className="relative size-9 text-orange-600 dark:text-orange-400" />
      </span>
    </>
  );
}
