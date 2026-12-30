import { Comparison } from "~/components/comparison";
import { InteractiveLanding } from "~/components/interactive-landing";
import { DishMarquee } from "~/components/landing/dish-marquee";
import { GheeCompare } from "~/components/landing/ghee-compare";
import { Hero } from "~/components/landing/hero";
import { IntroCurtain } from "~/components/landing/intro-curtain";
import { ProductReveal } from "~/components/landing/product-reveal";
import { VisitCounter } from "~/components/landing/visit-counter";
import { Magnet } from "~/components/motion/magnet";
import { SplitText } from "~/components/motion/split-text";
import { PricingSection } from "~/components/pricing-section";
import { SiteFooter } from "~/components/site-footer";
import { PillLink } from "~/components/ui/pill-link";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ account?: string }>;
}) {
  const accountDeleted = (await searchParams).account === "deleted";
  return (
    <div className="relative min-h-screen overflow-x-clip">
      <VisitCounter />
      <IntroCurtain />
      {accountDeleted && (
        <p
          role="status"
          className="border-b border-border bg-card px-4 py-3 text-center text-sm"
        >
          Your account and data have been deleted. Thanks for using
          TrackDesiCalories.
        </p>
      )}

      <Hero />
      <ProductReveal />
      <DishMarquee />
      <InteractiveLanding />
      <GheeCompare />
      <Comparison />
      <PricingSection />

      {/* Closing call to action */}
      <section className="relative isolate overflow-hidden px-4 py-28 text-center sm:px-6 sm:py-40">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_50%_60%_at_50%_100%,var(--glow),transparent)]"
        />
        <div
          aria-hidden="true"
          className="animate-spin-slow absolute top-1/2 left-1/2 -z-10 size-[44rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-foreground/[0.07]"
        />
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-8">
          <p className="eyebrow">Your plate, your numbers</p>
          <SplitText
            as="h2"
            className="text-5xl leading-[0.98] font-medium tracking-[-0.045em] sm:text-7xl lg:text-8xl"
          >
            Ready to track{" "}
            <span className="font-display text-orange-600 dark:text-orange-400">
              your desi meals?
            </span>
          </SplitText>
          <p className="max-w-xl text-base text-muted-foreground sm:text-lg">
            Track dal, roti, and sabzi with nutrition estimates built around how
            South Asian food is actually cooked.
          </p>
          <Magnet strength={0.3}>
            <PillLink href="/signup" size="lg">
              Get started free
            </PillLink>
          </Magnet>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
