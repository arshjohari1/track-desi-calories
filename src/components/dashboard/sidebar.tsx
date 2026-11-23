"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "~/components/brand/logo";
import { cn } from "~/lib/utils";
import { ShieldIcon } from "./icons";
import { NAV_ITEMS } from "./nav-items";

function NavLink({
  href,
  label,
  active,
  Icon,
}: {
  href: string;
  label: string;
  active: boolean;
  Icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-300",
        active
          ? "surface text-foreground"
          : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground",
      )}
    >
      {/* Saffron tab on the active item. */}
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-1/2 -left-3 h-5 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-orange-400 to-orange-600 transition-all duration-500 ease-[var(--ease-out-expo)]",
          active ? "opacity-100" : "h-0 opacity-0",
        )}
      />
      <span
        className={cn(
          "flex size-8 items-center justify-center rounded-lg transition-all duration-300",
          active
            ? "bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-md shadow-orange-600/25"
            : "text-muted-foreground group-hover:scale-110 group-hover:text-foreground",
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      {label}
    </Link>
  );
}

/**
 * `isAdmin` comes from the layout, which already resolves the user server-side.
 * It only decides whether the link is *shown* — /admin re-checks the role on the
 * server and redirects, so hiding this is convenience, not the access control.
 *
 * Hidden below `lg`, where DashboardMobileNav takes over with the same items.
 */
export function DashboardSidebar({
  isAdmin = false,
  isPremium = false,
}: {
  isAdmin?: boolean;
  isPremium?: boolean;
}) {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border/70 bg-card/40 backdrop-blur-xl lg:flex">
      <Link href="/" className="flex h-18 items-center px-6">
        <Logo />
      </Link>

      <p className="eyebrow px-6 pt-4 pb-2 !text-[0.62rem]">Menu</p>
      <nav className="flex flex-1 flex-col gap-1 px-3">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.label}
            href={item.href}
            label={item.label}
            Icon={item.icon}
            active={pathname === item.href}
          />
        ))}

        {isAdmin && (
          <>
            {/* Kept below a divider: it's an operator tool, not part of the
                everyday app nav. */}
            <span className="my-3 border-t border-border" />
            <NavLink
              href="/admin"
              label="Admin"
              Icon={ShieldIcon}
              active={pathname === "/admin"}
            />
          </>
        )}
      </nav>

      {!isPremium && (
        <div className="px-3 pb-3">
          <Link
            href="/pricing"
            className="group relative block overflow-hidden rounded-2xl bg-[oklch(0.17_0.012_55)] p-4 text-[oklch(0.955_0.012_85)] transition-transform duration-500 hover:-translate-y-0.5"
          >
            <span
              aria-hidden="true"
              className="absolute -top-10 -right-10 size-32 rounded-full bg-[radial-gradient(circle,oklch(0.74_0.17_55/0.55),transparent_65%)] transition-transform duration-700 group-hover:scale-125"
            />
            <p className="eyebrow !text-[0.6rem] !text-[oklch(0.79_0.16_60)]">
              Upgrade
            </p>
            <p className="font-display mt-1 text-2xl">Go Premium</p>
            <p className="mt-1 text-xs text-white/60">
              Unlimited scans, full history, trends &amp; export.
            </p>
          </Link>
        </div>
      )}

      <div className="border-t border-border/70 px-6 py-4">
        <p className="text-xs leading-relaxed text-muted-foreground">
          Nutrition estimates for South Asian home cooking.
        </p>
      </div>
    </aside>
  );
}
