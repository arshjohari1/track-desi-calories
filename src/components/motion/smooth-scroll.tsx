"use client";

import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { gsap, prefersReducedMotion, ScrollTrigger } from "./gsap";

let lenisInstance: Lenis | null = null;

/** The live Lenis instance, for components that need to pause or jump scroll. */
export function getLenis() {
  return lenisInstance;
}

/**
 * Buttery momentum scrolling for the marketing pages (Lenis), driven from
 * GSAP's ticker so ScrollTrigger animations and the scroll position advance in
 * the same frame — no jitter between the two.
 *
 * Only mounted in the marketing layout: the dashboard has its own scroll
 * containers and drawers, and inertia there would get in the way of data entry.
 * Skipped entirely when the OS asks for reduced motion.
 */
export function SmoothScroll() {
  const pathname = usePathname();

  useEffect(() => {
    if (prefersReducedMotion()) return;

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)),
      // Same-page `#anchor` links glide instead of jumping, clearing the
      // sticky navbar.
      anchors: { offset: -80 },
      autoRaf: false,
    });
    lenisInstance = lenis;

    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisInstance = null;
    };
  }, []);

  // New page, new layout: re-measure every trigger once the route has painted.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-run on route change only
  useEffect(() => {
    lenisInstance?.scrollTo(0, { immediate: true });
    const id = window.setTimeout(() => ScrollTrigger.refresh(), 120);
    return () => window.clearTimeout(id);
  }, [pathname]);

  return null;
}
