"use client";

import { useEffect } from "react";
import { countsVisits, ownerOptedOut, sendVisit, visitUrl } from "~/lib/visits";

/** Once per page load, however often someone navigates back to the landing page. */
let handled = false;

/** Counts one landing-page visit. Shows nothing. See `~/lib/visits`. */
export function VisitCounter() {
  useEffect(() => {
    if (handled || !countsVisits(location.hostname)) return;

    const count = () => {
      if (handled) return;
      handled = true;
      if (ownerOptedOut(location.hash)) return;
      void sendVisit(
        visitUrl({
          referrer: document.referrer,
          search: location.search,
          screenWidth: screen.width,
          automated: navigator.webdriver,
        }),
      );
    };

    // A page the browser loads ahead of time isn't a visit until it is shown.
    if (document.visibilityState === "visible") {
      count();
      return;
    }
    document.addEventListener("visibilitychange", count, { once: true });
    return () => document.removeEventListener("visibilitychange", count);
  }, []);

  return null;
}
