import Image from "next/image";
import type { ReactNode } from "react";

/** Shared input style for the auth forms. */
export const AUTH_INPUT =
  "h-12 w-full rounded-xl border border-input bg-card px-4 text-sm shadow-sm transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 hover:border-foreground/25 focus:border-orange-500 focus:ring-4 focus:ring-orange-500/15 focus:outline-none";

/** Shared submit style for the auth forms. */
export const AUTH_SUBMIT =
  "btn-brand h-12 w-full rounded-full px-4 text-sm font-semibold disabled:cursor-wait disabled:opacity-70";

/** Error and notice banners for the auth forms. Text comes from fixed
 * lookups in `~/lib/auth-messages`, never straight from the URL. */
export function AuthAlerts({
  error,
  notice,
}: {
  error: string | null;
  notice: string | null;
}) {
  return (
    <>
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-border bg-muted px-4 py-3 text-sm"
        >
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-800 dark:bg-red-950 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </>
  );
}

/**
 * Split-screen frame for /login and /signup: the form on the left, and on large
 * screens a brand stage on the right — a real result screen tipped in 3D with
 * a few glass readouts, over a saffron bloom.
 */
export function AuthShell({
  eyebrow,
  title,
  accent,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  accent: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <main className="grid min-h-[calc(100svh-4.5rem)] grid-cols-1 lg:grid-cols-2">
      <div className="flex items-center justify-center px-4 py-12 sm:px-6">
        <div className="stagger-in w-full max-w-sm space-y-6">
          <div className="space-y-3">
            <p className="eyebrow">{eyebrow}</p>
            <h1 className="text-4xl leading-[1.02] font-medium tracking-[-0.035em] sm:text-5xl">
              {title}{" "}
              <span className="font-display text-orange-600 dark:text-orange-400">
                {accent}
              </span>
            </h1>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>

      <div className="relative hidden overflow-hidden p-3 lg:block">
        <div className="relative isolate flex h-full flex-col justify-between overflow-hidden rounded-[2rem] bg-[oklch(0.17_0.012_55)] p-10 text-[oklch(0.955_0.012_85)]">
          <div
            aria-hidden="true"
            className="absolute -top-1/4 -right-1/4 -z-10 size-[44rem] rounded-full bg-[radial-gradient(circle,oklch(0.74_0.17_55/0.35),transparent_62%)]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,oklch(1_0_0/0.04)_1px,transparent_1px),linear-gradient(to_bottom,oklch(1_0_0/0.04)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,black_10%,transparent_75%)]"
          />
          <p className="eyebrow !text-[oklch(0.72_0.018_75)]">
            Real desi food · honest numbers
          </p>

          <div className="relative mx-auto w-full max-w-lg [perspective:1400px]">
            <div className="animate-float overflow-hidden rounded-2xl border border-white/10 bg-[oklch(0.155_0.009_55)] p-1 shadow-2xl [transform:rotateX(14deg)_rotateY(-14deg)_rotateZ(2deg)]">
              <Image
                src="/screens/v2/macros.png"
                alt="A finished TrackDesiCalories scan: rajma chawal at 550 kcal with its macros and assumptions"
                width={1888}
                height={1372}
                className="h-auto w-full rounded-xl"
              />
            </div>
            <div className="animate-float absolute -bottom-6 -left-6 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 backdrop-blur-xl [animation-delay:-3s]">
              <p className="eyebrow !text-[0.6rem] !text-white/60">Protein</p>
              <p className="text-xl font-semibold">22 g</p>
            </div>
            <div className="animate-float absolute -top-6 -right-4 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 backdrop-blur-xl [animation-delay:-1.5s]">
              <p className="eyebrow !text-[0.6rem] !text-white/60">
                Confidence
              </p>
              <p className="text-xl font-semibold">High</p>
            </div>
          </div>

          <blockquote className="max-w-md">
            <p className="text-3xl leading-tight font-medium tracking-tight">
              A database knows{" "}
              <span className="font-display text-[oklch(0.79_0.16_60)]">
                &lsquo;rajma chawal&rsquo;.
              </span>{" "}
              We ask how{" "}
              <span className="font-display text-[oklch(0.79_0.16_60)]">
                yours
              </span>{" "}
              was cooked.
            </p>
          </blockquote>
        </div>
      </div>
    </main>
  );
}
