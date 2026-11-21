/** Static illustration; the visible labels carry the complete sequence. */
export function MealJourney() {
  return (
    <figure className="relative mx-auto w-full max-w-lg">
      <div className="rounded-[2rem] border border-orange-800/20 bg-background p-5 shadow-sm sm:p-7 dark:border-orange-300/25">
        <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
          <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
            A meal, with context
          </p>
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-orange-700 dark:bg-orange-300"
          />
        </div>
        <div className="relative mt-5 rounded-2xl bg-orange-50 p-4 dark:bg-orange-950/25">
          <div
            aria-hidden="true"
            className="absolute inset-4 rounded-xl border border-dashed border-orange-800/30 dark:border-orange-300/30"
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 400 250"
            className="relative mx-auto h-auto w-full max-w-96"
            fill="none"
          >
            <ellipse
              cx="200"
              cy="131"
              rx="155"
              ry="105"
              className="fill-background stroke-foreground/25"
              strokeWidth="2"
            />
            <ellipse
              cx="200"
              cy="126"
              rx="144"
              ry="94"
              className="fill-muted/50 stroke-foreground/15"
            />
            <path
              d="M90 123c-7-29 15-62 48-64 33-2 61 20 61 48 0 30-39 56-68 54-23-2-38-17-41-38Z"
              className="fill-background stroke-foreground/25"
            />
            {Array.from({ length: 30 }, (_, i) => {
              const x = 110 + (i % 6) * 12 + (Math.floor(i / 6) % 2) * 4;
              const y = 82 + Math.floor(i / 6) * 13;
              return (
                <path
                  key={`rice-${x}-${y}`}
                  d={`M${x} ${y}l5 3`}
                  className="stroke-foreground/25"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              );
            })}
            <ellipse
              cx="253"
              cy="101"
              rx="54"
              ry="43"
              className="fill-orange-100 stroke-orange-800/50 dark:fill-orange-950 dark:stroke-orange-300/50"
              strokeWidth="2"
            />
            <ellipse
              cx="253"
              cy="101"
              rx="45"
              ry="34"
              className="fill-orange-700/15 dark:fill-orange-300/15"
            />
            {[
              [229, 87],
              [250, 82],
              [270, 91],
              [236, 108],
              [257, 105],
              [276, 113],
              [250, 123],
            ].map(([x, y]) => (
              <ellipse
                key={`bean-${x}-${y}`}
                cx={x}
                cy={y}
                rx="8"
                ry="5"
                transform={`rotate(-25 ${x} ${y})`}
                className="fill-orange-800/80 dark:fill-orange-300/80"
              />
            ))}
            <path
              d="M228 79l9 6m24 30 10-5m-25-16 7 4"
              className="stroke-foreground/60"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M182 158c4-28 53-40 87-14 19 15 17 41-7 53-39 21-85-4-80-39Z"
              className="fill-orange-100 stroke-orange-800/50 dark:fill-orange-950 dark:stroke-orange-300/50"
              strokeWidth="2"
            />
            <path
              d="m206 163 8-3m26-7 7 3m-18 21 8 3m-32 0 5 2m45-10 5-4"
              className="stroke-orange-800/50 dark:stroke-orange-300/50"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M96 170c-13-8-20 10-6 19m10-18c13-7 22 6 10 17"
              className="stroke-orange-700 dark:stroke-orange-300"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
          <div className="relative flex items-center justify-between gap-3 text-sm">
            <span className="font-semibold">01 / Photograph</span>
            <span className="text-foreground/75">Your plate</span>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="mx-auto h-5 w-px bg-orange-800/40 dark:bg-orange-300/40"
        />
        <div className="rounded-xl border border-border bg-muted/40 p-4">
          <p className="text-sm font-semibold">02 / Add your context</p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs text-foreground/80">
            {["Portion", "Oil or ghee", "Cooking method"].map((label) => (
              <span
                key={label}
                className="rounded-full border border-border bg-background px-3 py-1.5"
              >
                {label}
              </span>
            ))}
          </div>
        </div>
        <div
          aria-hidden="true"
          className="mx-auto h-5 w-px bg-orange-800/40 dark:bg-orange-300/40"
        />
        <div className="grid grid-cols-2 divide-x divide-border rounded-xl border border-border">
          <div className="p-4">
            <p className="text-sm font-semibold">03 / Review</p>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Estimate +<br />
              assumptions
            </p>
          </div>
          <div className="p-4">
            <p className="text-sm font-semibold">04 / Log</p>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Add the meal
              <br />
              to your day
            </p>
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-center font-mono text-xs leading-relaxed text-muted-foreground">
        Illustrated meal · not an analyzed result
      </figcaption>
    </figure>
  );
}
