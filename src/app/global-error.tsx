"use client";

import { useEffect } from "react";
import "./globals.css";

/**
 * Last-resort error boundary for a crash in the root layout itself, where
 * `app/error.tsx` can't help (it renders inside that layout). It replaces the
 * whole document, so it brings its own <html>/<body> and styles, and uses a
 * plain <a> for a full reload rather than client navigation through the
 * broken layout.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="bg-background font-sans text-foreground">
        <main className="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center">
          <h1 className="text-4xl font-medium tracking-[-0.035em] sm:text-5xl">
            Something went wrong
          </h1>
          <p className="max-w-sm text-sm text-muted-foreground">
            The app hit an unexpected error. Nothing you&apos;ve logged was
            lost. Try again, or reload the page.
          </p>
          {error.digest && (
            <p className="font-mono text-xs text-muted-foreground">
              Reference: {error.digest}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-700"
            >
              Try again
            </button>
            <a
              href="/"
              className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-muted"
            >
              Back home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
