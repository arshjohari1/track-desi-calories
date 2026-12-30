import Link from "next/link";
import { Logo } from "~/components/brand/logo";
import { ContactMenu } from "~/components/contact-menu";

/**
 * Footer for the marketing pages: policies and contact on one line, with an
 * oversized wordmark beneath that bleeds off the bottom edge.
 */
export function SiteFooter() {
  return (
    <footer className="relative overflow-hidden border-t border-border">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 pt-12 pb-8 text-center sm:px-6 md:flex-row md:text-left lg:px-12">
        <div className="flex flex-col items-center gap-2 md:items-start">
          <Logo />
          <p className="text-sm text-muted-foreground">
            Everyday desi food. Thoughtful nutrition estimates.
          </p>
        </div>
        <nav
          aria-label="Policies"
          className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground"
        >
          <Link
            href="/terms"
            className="transition-colors hover:text-foreground"
          >
            Terms
          </Link>
          <Link
            href="/privacy"
            className="transition-colors hover:text-foreground"
          >
            Privacy
          </Link>
          <Link
            href="/refunds"
            className="transition-colors hover:text-foreground"
          >
            Refunds
          </Link>
          <ContactMenu />
        </nav>
      </div>
      <p
        aria-hidden="true"
        className="pointer-events-none -mb-[0.22em] text-center text-[17vw] leading-none font-medium tracking-[-0.06em] whitespace-nowrap select-none"
      >
        <span className="bg-gradient-to-b from-foreground/[0.14] to-foreground/[0.02] bg-clip-text text-transparent">
          TrackDesi
        </span>
        <span className="font-display bg-gradient-to-b from-orange-500/40 to-orange-500/[0.04] bg-clip-text text-transparent">
          Calories
        </span>
      </p>
    </footer>
  );
}
