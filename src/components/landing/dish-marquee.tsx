import { ScrollVelocity } from "~/components/motion/scroll-velocity";

const ROW_A = [
  "Dal tadka",
  "Rajma chawal",
  "Aloo paratha",
  "Chole bhature",
  "Hyderabadi biryani",
  "Palak paneer",
  "Masala dosa",
];
const ROW_B = [
  "Kadhi pakora",
  "Baingan bharta",
  "Butter chicken",
  "Poha",
  "Sambar rice",
  "Nihari",
  "Gajar halwa",
];

function Row({ items, serif }: { items: string[]; serif: boolean }) {
  return (
    <>
      {items.map((dish) => (
        <span key={dish} className="flex items-center">
          <span
            className={
              serif
                ? "font-display px-6 text-5xl text-foreground sm:text-7xl"
                : "px-6 text-5xl font-medium tracking-tight text-foreground/25 sm:text-7xl"
            }
          >
            {dish}
          </span>
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-6 shrink-0 text-orange-500 sm:size-8"
          >
            <path
              fill="currentColor"
              d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"
            />
          </svg>
        </span>
      ))}
    </>
  );
}

/**
 * Two counter-scrolling rows of dish names whose speed follows the scroll —
 * a quick visual answer to "what does it know about?".
 */
export function DishMarquee() {
  return (
    <section
      aria-label="Dishes it understands"
      className="relative flex flex-col gap-3 overflow-hidden border-y border-border py-10 sm:py-14"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-background to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-background to-transparent"
      />
      <ScrollVelocity baseVelocity={36}>
        <Row items={ROW_A} serif />
      </ScrollVelocity>
      <ScrollVelocity baseVelocity={36} reverse>
        <Row items={ROW_B} serif={false} />
      </ScrollVelocity>
    </section>
  );
}
