import { FREE_DAILY_SCANS } from "~/lib/billing/constants";
import { ManageBillingButton } from "./upgrade-button";

/** Shown on every signed-in page while a failed renewal is being retried. */
export function GraceBanner({
  graceUntil,
  timeZone,
}: {
  graceUntil: string;
  timeZone: string;
}) {
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "long",
    day: "numeric",
  }).format(new Date(graceUntil));
  return (
    <section
      aria-label="Payment problem"
      className="border-b border-border bg-card px-4 py-3 lg:px-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-3xl text-sm leading-relaxed">
          <span className="font-semibold">
            Your Premium renewal didn’t go through.
          </span>{" "}
          <span className="text-muted-foreground">
            Update your payment method by {date} to keep Premium. Scans are
            limited to {FREE_DAILY_SCANS} a day until then.
          </span>
        </p>
        <ManageBillingButton className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60">
          Update payment
        </ManageBillingButton>
      </div>
    </section>
  );
}
