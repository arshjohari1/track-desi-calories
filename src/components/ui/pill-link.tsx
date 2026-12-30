import Link from "next/link";
import type { ComponentProps } from "react";
import { RollingText } from "~/components/motion/rolling-text";
import { cn } from "~/lib/utils";

const ARROW = (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="size-3.5">
    <path
      d="M7 17 17 7M9 7h8v8"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Long Shadow's pill: on hover a fill wipes up from the bottom, the label rolls
 * and the arrow flies out to the corner as a fresh one slides in. Pure CSS.
 *
 * Variants: `brand` (saffron), `light` (ivory on dark stages) and `ghost`
 * (outlined).
 */
export function PillLink({
  href,
  children,
  variant = "brand",
  size = "md",
  className,
  ...rest
}: Omit<ComponentProps<typeof Link>, "children"> & {
  children: string;
  variant?: "brand" | "light" | "ghost";
  size?: "md" | "lg";
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group/roll relative isolate inline-flex items-center justify-center gap-3 overflow-hidden rounded-full font-semibold whitespace-nowrap transition-[transform,box-shadow,color] duration-500 ease-[var(--ease-out-expo)] active:scale-[0.97]",
        size === "md" ? "h-11 pr-1.5 pl-5 text-sm" : "h-14 pr-2 pl-7 text-base",
        variant === "brand" && "btn-brand",
        variant === "light" &&
          "bg-foreground text-background hover:text-white dark:hover:text-white",
        variant === "ghost" &&
          "border border-foreground/15 text-foreground hover:border-transparent hover:text-white",
        className,
      )}
      {...rest}
    >
      {variant !== "brand" && (
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 translate-y-full rounded-full bg-orange-600 transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover/roll:translate-y-0"
        />
      )}
      <RollingText>{children}</RollingText>
      <span
        aria-hidden="true"
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full",
          size === "md" ? "size-8" : "size-10",
          variant === "brand"
            ? "bg-white/20"
            : variant === "light"
              ? "bg-background/15"
              : "bg-foreground/10 group-hover/roll:bg-white/20",
        )}
      >
        <span className="transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover/roll:translate-x-[150%] group-hover/roll:-translate-y-[150%]">
          {ARROW}
        </span>
        <span className="absolute -translate-x-[150%] translate-y-[150%] transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover/roll:translate-x-0 group-hover/roll:translate-y-0">
          {ARROW}
        </span>
      </span>
    </Link>
  );
}
