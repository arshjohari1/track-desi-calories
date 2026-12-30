"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { signout } from "~/app/auth/actions";
import { RollingText } from "~/components/motion/rolling-text";
import { getLenis } from "~/components/motion/smooth-scroll";
import { cn } from "~/lib/utils";

const LINK =
  "group/roll text-sm text-muted-foreground transition-colors hover:text-foreground";

/**
 * The #how-it-works / #features anchors only exist on the landing page — on
 * /login and /signup they'd scroll nowhere. The marketing layout renders one
 * Navbar for all three routes and server components can't read the pathname, so
 * the check lives here on the client instead of being threaded through as a prop.
 */
function useOnLandingPage() {
  return usePathname() === "/";
}

/** Section anchors for the desktop navbar. */
export function MarketingSectionLinks() {
  if (!useOnLandingPage()) return null;

  return (
    <>
      <a href="#how-it-works" className={LINK}>
        <RollingText>How it Works</RollingText>
      </a>
      <a href="#features" className={LINK}>
        <RollingText>Features</RollingText>
      </a>
    </>
  );
}

type Item = { href: string; label: string; anchor?: boolean };

/**
 * Mobile menu for the marketing navbar, shown below `md`: a full-screen sheet
 * with large numbered links that rise in one after another, after Long
 * Shadow's menu.
 *
 * It carries the section anchors plus the auth actions, which don't fit
 * alongside the wordmark at narrow widths. `isSignedIn` / `isAdmin` are
 * resolved by the server component that renders this, so the menu never has to
 * fetch anything itself.
 */
export function MarketingMenu({
  isSignedIn,
  isAdmin,
  isChallengeEdition,
}: {
  isSignedIn: boolean;
  isAdmin: boolean;
  isChallengeEdition: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const panelId = useId();
  const showSectionLinks = useOnLandingPage();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    getLenis()?.stop();
    // Mount first, then flip to the "shown" state so the CSS transitions run.
    const t = window.setTimeout(() => setShown(true), 10);
    return () => {
      window.clearTimeout(t);
      setShown(false);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
      getLenis()?.start();
    };
  }, [open]);

  const items: Item[] = [
    ...(showSectionLinks
      ? [
          { href: "#how-it-works", label: "How it Works", anchor: true },
          { href: "#features", label: "Features", anchor: true },
        ]
      : [{ href: "/", label: "Home" }]),
    { href: "/pricing", label: isChallengeEdition ? "Free access" : "Pricing" },
    ...(isSignedIn
      ? [
          { href: "/dashboard", label: "Dashboard" },
          ...(isAdmin ? [{ href: "/admin", label: "Admin" }] : []),
        ]
      : [{ href: "/login", label: "Log in" }]),
  ];

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        aria-expanded={open}
        aria-controls={panelId}
        className="flex size-10 items-center justify-center rounded-full bg-foreground text-background transition-transform active:scale-95"
      >
        <span className="flex gap-1" aria-hidden="true">
          <span className="size-1.5 rounded-full bg-current" />
          <span className="size-1.5 rounded-full bg-current" />
        </span>
      </button>

      {/* Portalled to <body>: the header's backdrop-filter and transform would
          otherwise become the containing block for these fixed elements and
          collapse the sheet to the header's height. */}
      {open &&
        createPortal(
          <div
            id={panelId}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className={cn(
              "fixed inset-0 z-[70] flex flex-col bg-background transition-[clip-path] duration-700 ease-[var(--ease-in-out-quart)]",
              shown
                ? "[clip-path:circle(150%_at_calc(100%-2.25rem)_2.25rem)]"
                : "[clip-path:circle(0%_at_calc(100%-2.25rem)_2.25rem)]",
            )}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-40 -bottom-40 size-[30rem] rounded-full bg-[radial-gradient(circle,var(--glow),transparent_65%)]"
            />
            <div className="flex h-18 shrink-0 items-center justify-between px-4">
              <span className="eyebrow">Menu</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="flex size-10 items-center justify-center rounded-full bg-foreground text-background transition-transform duration-500 hover:rotate-90"
              >
                <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
                  <path
                    d="M6 6l12 12M18 6 6 18"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <nav className="flex flex-1 flex-col justify-center gap-1 overflow-y-auto px-6">
              <ol className="flex flex-col">
                {items.map((item, i) => {
                  const cls =
                    "group flex items-baseline gap-4 border-b border-border py-4";
                  const body = (
                    <>
                      <sup className="font-mono text-xs text-muted-foreground">
                        0{i + 1}
                      </sup>
                      <span className="overflow-hidden">
                        <span
                          className="inline-block text-4xl font-medium tracking-tight transition-[transform,opacity] duration-700 ease-[var(--ease-out-expo)] group-hover:text-orange-600"
                          style={{
                            transform: shown ? "none" : "translateY(110%)",
                            opacity: shown ? 1 : 0,
                            transitionDelay: `${0.18 + i * 0.06}s`,
                          }}
                        >
                          {item.label}
                        </span>
                      </span>
                    </>
                  );
                  return (
                    <li key={item.href}>
                      {item.anchor ? (
                        // Genuine fragment links — they scroll to a real
                        // section and work with JS off. The handler only
                        // dismisses the overlay covering the section.
                        <a
                          href={item.href}
                          onClick={() => setOpen(false)}
                          className={cls}
                        >
                          {body}
                        </a>
                      ) : (
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          className={cls}
                        >
                          {body}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>

            <div
              className="shrink-0 p-6 transition-[opacity,transform] duration-700"
              style={{
                opacity: shown ? 1 : 0,
                transform: shown ? "none" : "translateY(20px)",
                transitionDelay: "0.4s",
              }}
            >
              {isSignedIn ? (
                <form action={signout}>
                  <button
                    type="submit"
                    className="h-12 w-full rounded-full border border-border text-sm font-semibold transition-colors hover:bg-muted"
                  >
                    Sign out
                  </button>
                </form>
              ) : (
                <Link
                  href="/signup"
                  onClick={() => setOpen(false)}
                  className="btn-brand flex h-12 items-center justify-center rounded-full text-sm font-semibold"
                >
                  Get started
                </Link>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
