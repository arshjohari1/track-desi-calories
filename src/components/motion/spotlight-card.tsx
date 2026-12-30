"use client";

import { type HTMLAttributes, type PointerEvent, useRef } from "react";
import { cn } from "~/lib/utils";

/**
 * A card that catches a soft saffron light under the pointer, with a matching
 * glow along its border. Adapted from React Bits' SpotlightCard, reduced to CSS
 * custom properties: the pointer handler writes two variables and the browser
 * does the rest, so there's no animation loop to run or tear down.
 *
 * Optional `tilt` adds a gentle 3D lean toward the pointer.
 */
export function SpotlightCard({
  className,
  children,
  tilt = false,
  onPointerMove,
  onPointerLeave,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { tilt?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (el) {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      el.style.setProperty("--mx", `${x}px`);
      el.style.setProperty("--my", `${y}px`);
      if (tilt && e.pointerType === "mouse") {
        const rx = (y / r.height - 0.5) * -6;
        const ry = (x / r.width - 0.5) * 8;
        el.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateZ(0)`;
      }
    }
    onPointerMove?.(e);
  };

  const handleLeave = (e: PointerEvent<HTMLDivElement>) => {
    if (ref.current && tilt) ref.current.style.transform = "";
    onPointerLeave?.(e);
  };

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={cn(
        "group/spot surface relative isolate overflow-hidden rounded-3xl transition-[transform,border-color] duration-500 ease-[var(--ease-out-expo)]",
        className,
      )}
      {...rest}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-0 transition-opacity duration-500 group-hover/spot:opacity-100"
        style={{
          background:
            "radial-gradient(420px circle at var(--mx, 50%) var(--my, 50%), color-mix(in oklch, var(--brand) 16%, transparent), transparent 60%)",
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] p-px opacity-0 transition-opacity duration-500 group-hover/spot:opacity-100"
        style={{
          background:
            "radial-gradient(260px circle at var(--mx, 50%) var(--my, 50%), color-mix(in oklch, var(--brand) 70%, transparent), transparent 70%)",
          WebkitMask:
            "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
        }}
      />
      {children}
    </div>
  );
}
