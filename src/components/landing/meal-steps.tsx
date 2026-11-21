const steps = [
  {
    title: "Photograph your meal",
    body: "Take or upload a clear photo of your plate. The app suggests a dish match and picks follow-up questions for it.",
    note: "Start with what’s on your plate.",
  },
  {
    title: "Fill in the cooking details",
    body: "Answer a few questions about the portion, cooking fat and preparation. The questions vary with the dish.",
    note: "Add what the photo can’t show.",
  },
  {
    title: "Review the estimate",
    body: "Read the serving, calories, macros and assumptions. Something look off? Adjust your answers and estimate again.",
    note: "Check before you save.",
  },
  {
    title: "Log it to your day",
    body: "Choose to log the meal when you’re ready. Save familiar dishes to your Kitchen for quicker logging next time.",
    note: "Build a picture of your eating habits.",
  },
];

export function MealSteps() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="steps-title"
      className="scroll-mt-24 px-5 py-16 sm:px-8 sm:py-24"
    >
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end md:gap-12">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-orange-800 uppercase dark:text-orange-300">
              How it works
            </p>
            <h2
              id="steps-title"
              className="mt-5 text-3xl leading-tight font-semibold tracking-tight sm:text-4xl"
            >
              A photo starts the story.
              <br />
              <span className="font-serif font-normal italic">
                You fill in the details.
              </span>
            </h2>
          </div>
          <p className="max-w-sm text-base leading-relaxed text-muted-foreground">
            No need to find a database entry that almost matches your dinner.
            Add the context of your own kitchen.
          </p>
        </div>
        <ol className="mt-10 grid gap-8 sm:mt-14 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {steps.map((step, index) => (
            <li
              key={step.title}
              className="relative border-t border-foreground/25 pt-6"
            >
              <span
                aria-hidden="true"
                className="font-mono text-sm text-orange-800 dark:text-orange-300"
              >
                0{index + 1}
                <span className="ml-3 text-foreground/30">—</span>
              </span>
              <h3 className="mt-5 text-lg font-semibold tracking-tight">
                {step.title}
              </h3>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                {step.body}
              </p>
              <p className="mt-4 text-xs leading-6 font-medium text-orange-800 dark:text-orange-300">
                {step.note}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
