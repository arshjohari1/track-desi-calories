"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { cn } from "~/lib/utils";

/**
 * One-tap light/dark switch for the site header. The full Light / Dark /
 * System control stays in Settings; this is the quick flip.
 *
 * The sun and moon cross-rotate, and the icon only appears after mount because
 * the resolved theme is unknown on the server.
 */
export function ThemeSwitch({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      className={cn(
        "relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border text-foreground transition-colors hover:bg-muted",
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={cn(
          "absolute size-[18px] transition-all duration-700 ease-[var(--ease-out-expo)]",
          dark ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100",
          !mounted && "opacity-0",
        )}
      >
        <circle cx="12" cy="12" r="4.2" fill="currentColor" />
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
        </g>
      </svg>
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={cn(
          "absolute size-[18px] transition-all duration-700 ease-[var(--ease-out-expo)]",
          dark ? "rotate-0 scale-100" : "-rotate-90 scale-0 opacity-0",
        )}
      >
        <path
          d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"
          fill="currentColor"
        />
      </svg>
    </button>
  );
}
