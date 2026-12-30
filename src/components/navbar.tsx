import Link from "next/link";
import { signout } from "~/app/auth/actions";
import { Logo } from "~/components/brand/logo";
import {
  MarketingMenu,
  MarketingSectionLinks,
} from "~/components/marketing-menu";
import { RollingText } from "~/components/motion/rolling-text";
import { NavShell } from "~/components/nav-shell";
import { ThemeSwitch } from "~/components/theme-switch";
import { PillLink } from "~/components/ui/pill-link";
import { env } from "~/env";
import { createClient } from "~/lib/supabase/server";

export const NAV_LINK =
  "group/roll text-sm text-muted-foreground transition-colors hover:text-foreground";

export async function Navbar() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAdmin = user?.app_metadata?.role === "admin";
  const pricingLabel =
    env.CHALLENGE_EDITION === "true" ? "Free access" : "Pricing";

  return (
    <NavShell>
      {/* Flex below `md` so the wordmark can take the width it needs; the
          three-column grid returns at `md`, where it's needed to optically
          centre the section links. A fixed 3-col grid at phone widths gave the
          logo a third of ~320px and pushed the auth buttons off-screen. */}
      <div className="flex h-18 items-center justify-between gap-2 px-4 md:grid md:grid-cols-[1fr_auto_1fr] md:px-6 lg:px-12">
        <Link href="/" aria-label="TrackDesiCalories, home" className="min-w-0">
          <Logo />
        </Link>

        {/* Nav links — centred in a soft capsule */}
        <div className="glass hidden items-center justify-center gap-7 rounded-full px-6 py-2.5 md:flex">
          <MarketingSectionLinks />
          <Link href="/pricing" className={NAV_LINK}>
            <RollingText>{pricingLabel}</RollingText>
          </Link>
        </div>

        {/* Right — auth buttons on md+, drawer below */}
        <div className="hidden items-center justify-end gap-3 md:flex">
          <ThemeSwitch />
          {user ? (
            <>
              {isAdmin && (
                <Link href="/admin" className={NAV_LINK}>
                  <RollingText>Admin</RollingText>
                </Link>
              )}
              <form action={signout}>
                <button type="submit" className={`${NAV_LINK} px-2`}>
                  <RollingText>Sign out</RollingText>
                </button>
              </form>
              <PillLink href="/dashboard">Dashboard</PillLink>
            </>
          ) : (
            <>
              <Link href="/login" className={`${NAV_LINK} px-2`}>
                <RollingText>Log in</RollingText>
              </Link>
              <PillLink href="/signup">Get started</PillLink>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeSwitch />
          <MarketingMenu
            isSignedIn={Boolean(user)}
            isAdmin={isAdmin}
            isChallengeEdition={env.CHALLENGE_EDITION === "true"}
          />
        </div>
      </div>
    </NavShell>
  );
}
