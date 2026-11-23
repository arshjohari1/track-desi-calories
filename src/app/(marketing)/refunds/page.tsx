import type { Metadata } from "next";
import { ContactLine, LegalPage } from "~/components/legal-page";
import { FREE_HISTORY_DAYS, PAYMENT_GRACE_DAYS } from "~/lib/billing/constants";
import { SITE_NAME } from "~/lib/site";

export const metadata: Metadata = {
  title: `Refund & Cancellation Policy · ${SITE_NAME}`,
  description: `How cancelling, switching plans, and refunds work for ${SITE_NAME} Premium.`,
};

export default function RefundsPage() {
  return (
    <LegalPage
      title="Refund & Cancellation Policy"
      summary="You can cancel Premium anytime and keep it until the end of the period you've paid for. Here's exactly how cancelling, switching plans, and refunds work."
    >
      <section>
        <h2>Cancelling</h2>
        <ul>
          <li>Cancel anytime in Settings → Billing → Manage subscription.</li>
          <li>
            Premium stays active until the end of your current monthly or yearly
            period. You won’t be charged again.
          </li>
          <li>
            We don’t give partial refunds for unused time in a period you’ve
            already paid for, except where the law requires it.
          </li>
          <li>
            Deleting your account cancels Premium immediately, and remaining
            paid time isn’t refunded. To keep Premium until the end of your
            period, cancel first and delete your account later.
          </li>
          <li>
            After Premium ends, your account moves to Free. Your meals and saved
            dishes are kept; Free shows your most recent {FREE_HISTORY_DAYS}{" "}
            days.
          </li>
        </ul>
      </section>

      <section>
        <h2>Switching plans</h2>
        <ul>
          <li>
            <strong>Monthly to yearly:</strong> takes effect right away. You pay
            the yearly price minus a credit for the unused part of your current
            month, and your new year starts that day.
          </li>
          <li>
            <strong>Yearly to monthly:</strong> no refund for the rest of your
            year. You keep yearly Premium until it ends, and monthly billing
            starts after that.
          </li>
        </ul>
      </section>

      <section>
        <h2>If a payment fails</h2>
        <p>
          If a renewal payment fails, we’ll retry it. For {PAYMENT_GRACE_DAYS}{" "}
          days you keep your full history, Trends, export, and Kitchen, while AI
          scans are limited to the Free allowance. Update your payment method in
          Settings → Billing to restore everything. If the payment still doesn’t
          go through, your subscription ends and your account moves to Free.
        </p>
      </section>

      <section>
        <h2>Billing mistakes</h2>
        <p>
          If you were charged in error — for example, charged after you
          cancelled, or charged twice — email us and we’ll look into it and
          refund any mistaken charge.
        </p>
        <p>
          Premium is sold through Link, Stripe’s payment service, so you can
          also contact Link support about a charge. Link may issue refunds under
          its own policies.
        </p>
      </section>

      <section>
        <h2>Contact</h2>
        <ContactLine />
      </section>
    </LegalPage>
  );
}
