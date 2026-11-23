"use client";

import { type ReactNode, useEffect, useState } from "react";
import { cn } from "~/lib/utils";

/**
 * Sticky header wrapper: transparent over the top of the page, frosted once you
 * scroll, and tucked away while scrolling down (back on the first scroll up) —
 * Long Shadow's "header-away".
 *
 * Overlays opened from inside the header are portalled to <body>, so the
 * transform and backdrop-filter here can't become their containing block.
 */
export function NavShell({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  const [away, setAway] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 8);
      if (Math.abs(y - last) > 6) {
        setAway(y > last && y > 160);
        last = y;
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav
      className={cn(
        "sticky top-0 z-50 border-b transition-[transform,background-color,border-color,backdrop-filter] duration-500 ease-[var(--ease-out-expo)]",
        scrolled
          ? "border-border/70 bg-background/70 backdrop-blur-xl backdrop-saturate-150"
          : "border-transparent bg-transparent",
        away && "-translate-y-full",
      )}
    >
      {children}
    </nav>
  );
}
