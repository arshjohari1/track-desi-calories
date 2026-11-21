import Image from "next/image";
import { ContactMenu } from "~/components/contact-menu";
import { MealJourney } from "~/components/landing/meal-journey";
import { MealSteps } from "~/components/landing/meal-steps";
import { PricingSection } from "~/components/pricing-section";

export default function Home() {
  return (
    <div className="bg-background text-foreground [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-4 [&_a:focus-visible]:outline-foreground [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-4 [&_button:focus-visible]:outline-foreground [&_summary:focus-visible]:outline-2 [&_summary:focus-visible]:outline-offset-4 [&_summary:focus-visible]:outline-foreground">
      <a
        href="#landing-content"
        className="sr-only z-60 rounded-lg bg-background px-5 py-3 font-semibold focus:fixed focus:top-3 focus:left-4 focus:not-sr-only"
      >
        Skip to main content
      </a>
      <main id="landing-content" tabIndex={-1}>
        <section
          aria-labelledby="hero-title"
          className="overflow-hidden border-b border-border bg-orange-50/60 px-5 py-14 sm:px-8 sm:py-20 lg:py-24 dark:bg-orange-950/15"
        >
          <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2 lg:gap-14">
            <div>
              <p className="mb-6 flex items-center gap-3 text-xs font-semibold tracking-[0.14em] text-orange-800 uppercase dark:text-orange-300">
                <span aria-hidden="true" className="h-px w-8 bg-current" />
                Made for South Asian home cooking
              </p>
              <h1
                id="hero-title"
                className="max-w-xl text-5xl leading-[1.06] font-semibold tracking-[-0.055em] sm:text-6xl xl:text-7xl"
              >
                Your food.
                <br />
                <span className="font-serif font-normal italic tracking-[-0.045em] text-orange-800 dark:text-orange-300">
                  Your way
                </span>
                <br />
                of cooking.
              </h1>
              <p className="mt-7 max-w-md text-lg leading-relaxed text-foreground/80">
                From dal tadka to aloo paratha, track the meals you actually
                eat. Start with a photo, add how it was cooked, then review and
                log your nutrition estimate.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <a
                  href="/signup"
                  className="inline-flex min-h-12 items-center justify-center gap-5 rounded-full bg-orange-700 px-6 py-3 text-sm font-semibold text-white hover:bg-orange-800"
                >
                  Get started <span aria-hidden="true">↗</span>
                </a>
                <a
                  href="#how-it-works"
                  className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full border border-foreground/25 bg-background px-6 py-3 text-sm font-semibold hover:bg-muted"
                >
                  See how it works <span aria-hidden="true">↓</span>
                </a>
              </div>
              <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted-foreground">
                Thoughtful estimates, not measured nutrition. Your portion and
                cooking details help put the photo in context.
              </p>
            </div>
            <MealJourney />
          </div>
        </section>
        <MealSteps />
        <section
          id="features"
          aria-labelledby="context-title"
          className="scroll-mt-24 border-y border-border bg-muted/40 px-5 py-16 sm:px-8 sm:py-24"
        >
          <div className="mx-auto max-w-6xl">
            <div className="grid gap-6 md:grid-cols-2 md:gap-16">
              <p className="text-xs font-semibold tracking-[0.14em] text-orange-800 uppercase dark:text-orange-300">
                The details make a difference
              </p>
              <div>
                <h2
                  id="context-title"
                  className="text-3xl leading-tight font-semibold tracking-tight sm:text-4xl"
                >
                  There’s more to your meal
                  <br className="hidden sm:block" /> than its name.
                </h2>
                <p className="mt-5 max-w-lg leading-relaxed text-muted-foreground">
                  Two plates of rajma chawal can have different portions,
                  cooking fat and gravy. The app asks about those details before
                  estimating calories and macros.
                </p>
              </div>
            </div>
            <div className="mt-10 grid gap-8 border-t border-border pt-8 sm:mt-14 md:grid-cols-3 md:gap-10">
              {[
                [
                  "01 / Cooking",
                  "A little ghee? A richer gravy?",
                  "Questions adapt to the dish, covering details such as oil, ghee, cream or frying. Answer with what you know.",
                ],
                [
                  "02 / Portion",
                  "Your plate, your serving.",
                  "Describe the amount you ate. The estimate is for that portion, rather than a generic serving or a fixed 100 grams.",
                ],
                [
                  "03 / Everyday use",
                  "Keep your familiar meals close.",
                  "Save a dish to your Kitchen to log it again. If the portion or recipe changes, scan it afresh and review a new estimate.",
                ],
              ].map(([label, title, description]) => (
                <div key={label}>
                  <p className="font-mono text-xs text-muted-foreground">
                    {label}
                  </p>
                  <h3 className="mt-4 text-lg font-semibold tracking-tight">
                    {title}
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-muted-foreground">
                    {description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section
          aria-labelledby="estimate-title"
          className="px-5 py-16 sm:px-8 sm:py-24"
        >
          <div className="mx-auto grid max-w-6xl items-start gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <div>
              <p className="text-xs font-semibold tracking-[0.14em] text-orange-800 uppercase dark:text-orange-300">
                An estimate you can question
              </p>
              <h2
                id="estimate-title"
                className="mt-5 text-3xl leading-tight font-semibold tracking-tight sm:text-4xl"
              >
                See the numbers.
                <br />
                <span className="font-serif font-normal italic">
                  Read the assumptions.
                </span>
              </h2>
              <p className="mt-5 leading-relaxed text-muted-foreground">
                Review calories, protein, carbs, fat, fiber and sugar, alongside
                the serving description and the assumptions behind the result.
                If a detail looks wrong, adjust your answers before logging.
              </p>
              <div className="mt-7 border-l-2 border-orange-700 pl-5 dark:border-orange-300">
                <h3 className="font-semibold">
                  A photo can’t tell the whole story.
                </h3>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">
                  Hidden ingredients, cooking fat and portion size can be
                  uncertain. AI can misidentify food or make incorrect
                  assumptions, even after follow-up questions. A confidence
                  badge is the model’s assessment, not a guarantee of accuracy.
                </p>
              </div>
            </div>
            <figure className="min-w-0">
              <div className="overflow-hidden rounded-2xl border border-border bg-card p-2 shadow-sm sm:p-3">
                <Image
                  src="/screens/macros.png"
                  alt="Example app result for rajma chawal showing a 550 kcal estimate, a serving description, nutrition breakdown and a What we assumed section."
                  width={1132}
                  height={763}
                  sizes="(max-width: 1023px) calc(100vw - 64px), 600px"
                  className="h-auto w-full rounded-lg"
                />
              </div>
              <figcaption className="mt-4 text-sm leading-relaxed text-muted-foreground">
                A real app result, shown as an example. These values apply to
                the answers used for this scan, not to every plate of rajma
                chawal. The app has not measured the meal’s nutrition.
              </figcaption>
              <details className="mt-5 rounded-xl border border-border bg-card">
                <summary className="min-h-12 cursor-pointer rounded-xl px-5 py-4 text-sm font-semibold hover:bg-muted">
                  What if I don’t know how it was cooked?
                </summary>
                <p className="px-5 pb-5 text-sm leading-7 text-muted-foreground">
                  Answer as best you can and check “What we assumed” in the
                  result. Unknown ingredients and portions leave uncertainty;
                  the number remains an estimate. You can adjust answers or
                  enter nutrition values manually when you have them.
                </p>
              </details>
            </figure>
          </div>
        </section>
        <PricingSection />
        <section
          aria-labelledby="start-title"
          className="border-t border-border bg-orange-50/60 px-5 py-16 text-center sm:px-8 sm:py-24 dark:bg-orange-950/15"
        >
          <div className="mx-auto max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.14em] text-orange-800 uppercase dark:text-orange-300">
              From your plate to your day
            </p>
            <h2
              id="start-title"
              className="mt-5 text-4xl leading-tight font-semibold tracking-tight sm:text-5xl"
            >
              Make room for
              <br />
              <span className="font-serif font-normal italic">
                the food you grew up with.
              </span>
            </h2>
            <p className="mx-auto mt-5 max-w-lg leading-relaxed text-muted-foreground">
              Track dal, roti and sabzi with nutrition estimates built around
              how South Asian food is actually cooked.
            </p>
            <a
              href="/signup"
              className="mt-8 inline-flex min-h-12 items-center justify-center gap-6 rounded-full bg-orange-700 px-8 py-4 font-semibold text-white hover:bg-orange-800"
            >
              Get started free <span aria-hidden="true">↗</span>
            </a>
          </div>
        </section>
      </main>
      <footer className="border-t border-border px-5 py-8 sm:px-8 [&_button]:min-h-11 [&_button]:min-w-11 [&_button]:px-3 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-center md:flex-row md:text-left">
          <p className="flex items-center gap-2 font-semibold tracking-tight">
            <span aria-hidden="true">🍛</span> TrackDesiCalories
          </p>
          <p className="text-sm text-muted-foreground">
            Everyday desi food. Thoughtful nutrition estimates.
          </p>
          <ContactMenu />
        </div>
      </footer>
    </div>
  );
}
