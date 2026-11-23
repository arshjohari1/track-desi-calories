import { cn } from "~/lib/utils";

/**
 * The mark: a thali seen from above — the plate rim, a saffron katori and a
 * steam curl — replacing the 🍛 emoji, which rendered differently on every OS.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn("size-7 shrink-0", className)}
    >
      <defs>
        <linearGradient id="tdc-saffron" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--turmeric)" />
          <stop offset="0.55" stopColor="var(--brand)" />
          <stop offset="1" stopColor="var(--chili)" />
        </linearGradient>
      </defs>
      <circle
        cx="16"
        cy="16"
        r="14"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.9"
        strokeWidth="1.8"
      />
      <circle
        cx="16"
        cy="16"
        r="10.2"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="1"
      />
      <circle cx="19.5" cy="13" r="5.2" fill="url(#tdc-saffron)" />
      <circle
        cx="11.2"
        cy="19.6"
        r="2.6"
        fill="currentColor"
        fillOpacity="0.85"
      />
      <path
        d="M12.5 11.5c-1.2-1.1-.1-2.2-1.2-3.4"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.6"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Mark + wordmark: sans "TrackDesi" with a serif-italic "Calories". */
export function Logo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-2.5 text-foreground",
        className,
      )}
    >
      <LogoMark />
      <span
        className={cn(
          "truncate text-[1.05rem] font-semibold tracking-tight",
          compact && "sr-only",
        )}
      >
        TrackDesi
        <span className="font-display pl-px text-[1.2rem] font-normal text-orange-600 dark:text-orange-400">
          Calories
        </span>
      </span>
    </span>
  );
}
