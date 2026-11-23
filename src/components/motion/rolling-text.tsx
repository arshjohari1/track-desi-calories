import { cn } from "~/lib/utils";

/**
 * Hover "roll": the label slides up and an identical copy rolls in from below,
 * letter by letter — the nav treatment from Long Shadow. Pure CSS, so it works
 * in server components and costs nothing at rest.
 *
 * The visible letters are aria-hidden; the real label is read once from the
 * visually hidden copy.
 */
export function RollingText({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  const chars = [...children];
  const row = (extra: string) => (
    <span aria-hidden="true" className={cn("flex", extra)}>
      {chars.map((c, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: static label letters
          key={i}
          className="inline-block transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover/roll:-translate-y-full group-focus-visible/roll:-translate-y-full"
          style={{ transitionDelay: `${i * 18}ms` }}
        >
          {c === " " ? " " : c}
        </span>
      ))}
    </span>
  );

  return (
    <span className={cn("relative inline-flex overflow-hidden", className)}>
      {row("")}
      <span className="absolute inset-x-0 top-full flex">{row("")}</span>
      <span className="sr-only">{children}</span>
    </span>
  );
}
