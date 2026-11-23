import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage } from "~/components/legal-page";
import {
  FREE_DAILY_SCANS,
  FREE_HISTORY_DAYS,
  FREE_KITCHEN_DISHES,
  PAYMENT_GRACE_DAYS,
  PLANS,
  PREMIUM_FAIR_USE_SCANS_PER_MONTH,
} from "~/lib/billing/constants";
import { LEGAL, SITE_NAME } from "~/lib/site";

export const metadata: Metadata = {
  title: `Terms of Service · ${SITE_NAME}`,
  description: `The terms for using ${SITE_NAME}.`,
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      summary={`These terms explain how ${SITE_NAME} works, what you can expect from us, and what we expect from you. By creating an account or using the app, you agree to them.`}
    >
      <section>
        <h2>1. What TrackDesiCalories is</h2>
        <p>
          TrackDesiCalories helps you log meals — especially South Asian home
          cooking — and estimate their calories and macronutrients. You can scan
          a meal photo or a nutrition label, enter a meal by hand, and save
          dishes to your Kitchen to log again later.
        </p>
      </section>

      <section>
        <h2>2. Estimates, not medical advice</h2>
        <p>
          Nutrition values are estimates. Photo and label scans are produced by
          an AI model and can be wrong, especially for portion sizes and home
          recipes. TrackDesiCalories is not a medical device and does not give
          medical, dietary, or health advice. Talk to a doctor or registered
          dietitian before making health decisions, and don’t rely on the app if
          you have a medical condition that depends on exact nutrition figures
          or a history of disordered eating.
        </p>
      </section>

      <section>
        <h2>3. Your account</h2>
        <ul>
          <li>You must be at least 18 years old to use TrackDesiCalories.</li>
          <li>
            You can sign up with an email address and password or with Google.
            Keep your sign-in details private; you’re responsible for activity
            on your account.
          </li>
          <li>
            Give accurate profile information. Your calorie target is calculated
            from it.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. Acceptable use</h2>
        <p>Please don’t:</p>
        <ul>
          <li>
            get around plan limits, including by accessing our database or APIs
            other than through the app;
          </li>
          <li>
            overload, scrape, probe, or interfere with the service or other
            users’ accounts;
          </li>
          <li>
            upload images you don’t have the right to use, or anything unlawful
            or unrelated to food and nutrition.
          </li>
        </ul>
        <p>We may limit, suspend, or close accounts that break these rules.</p>
      </section>

      <section>
        <h2>5. Plans</h2>
        <p>
          <strong>Free</strong> includes {FREE_DAILY_SCANS} AI scans per day
          (meal photos and nutrition labels share this allowance), up to{" "}
          {FREE_KITCHEN_DISHES} saved Kitchen dishes, and the last{" "}
          {FREE_HISTORY_DAYS} days of history, including today. Manual entry and
          Kitchen re-logs are always free and don’t use scans.
        </p>
        <p>
          <strong>Premium</strong> costs {PLANS.monthly.priceLabel}
          {PLANS.monthly.period} or {PLANS.annual.priceLabel}
          {PLANS.annual.period}, plus any applicable tax. It includes AI scans
          with no daily cap, unlimited Kitchen dishes, your full history,
          Trends, and CSV export. To keep the service sustainable, after{" "}
          {PREMIUM_FAIR_USE_SCANS_PER_MONTH} scans in a rolling 30-day window,
          Premium scans are spaced 15 minutes apart. This is a cooldown, not a
          hard cap.
        </p>
        <p>
          If we change prices or plan limits, we’ll tell you in advance. A price
          change applies from your next renewal after the notice.
        </p>
      </section>

      <section>
        <h2>6. Payments, renewal, and cancellation</h2>
        <ul>
          <li>
            Premium purchases are sold and processed by Link, Stripe’s payment
            service, which acts as the reseller. Link’s terms also apply to your
            payment, and your statement shows a charge from Link. We never see
            or store your full card number.
          </li>
          <li>
            Premium renews automatically at the end of each monthly or yearly
            period until you cancel.
          </li>
          <li>
            You can cancel anytime in Settings → Billing. You keep Premium until
            the end of the period you’ve paid for, and then your account moves
            to Free.
          </li>
          <li>
            Switching from monthly to yearly takes effect right away: you pay
            the yearly price minus a credit for the unused part of your month.
            Switching from yearly to monthly takes effect when your paid year
            ends; there’s no refund for the remaining yearly time.
          </li>
          <li>
            If a renewal payment fails, you keep Premium’s history, Trends,
            export, and Kitchen features for {PAYMENT_GRACE_DAYS} days while the
            payment is retried. During that time AI scans are limited to the
            Free allowance. If payment doesn’t go through, your subscription
            ends and your account moves to Free.
          </li>
        </ul>
        <p>
          Refunds are covered in our{" "}
          <Link href="/refunds">Refund &amp; Cancellation Policy</Link>.
        </p>
      </section>

      <section>
        <h2>7. Your data</h2>
        <p>
          You own the meals, photos, and other information you add. You give us
          permission to store and process it only to run TrackDesiCalories for
          you, including sending meal photos and labels to our AI provider for
          analysis. If you move from Premium to Free, your meals and saved
          dishes are kept; Free shows your most recent {FREE_HISTORY_DAYS} days.
          Our <Link href="/privacy">Privacy Policy</Link> explains what we
          collect and how to have it deleted.
        </p>
      </section>

      <section>
        <h2>8. Changes and availability</h2>
        <p>
          We work to keep TrackDesiCalories available and accurate, but we can’t
          promise it will always be uninterrupted or error-free. We may update
          features. If we make material changes to these terms, we’ll update the
          effective date and let you know in the app or by email.
        </p>
      </section>

      <section>
        <h2>9. Disclaimers and limitation of liability</h2>
        <p>
          TrackDesiCalories is provided “as is.” To the fullest extent the law
          allows, we disclaim implied warranties, and we aren’t liable for
          indirect or consequential losses. Our total liability for any claim
          about the service is limited to the amount you paid us in the 12
          months before the claim. Some places don’t allow these limits, so they
          may not apply to you.
        </p>
      </section>

      <section>
        <h2>10. Ending your account</h2>
        <p>
          You can delete your account anytime in Settings → Account. This
          permanently deletes your data and immediately cancels any Premium
          subscription, with no refund for remaining time. We may end accounts
          that break these terms.
        </p>
      </section>

      <section>
        <h2>11. Governing law</h2>
        <p>
          {LEGAL.governingState
            ? `These terms are governed by the laws of the State of ${LEGAL.governingState} and applicable United States law.`
            : "These terms are governed by United States law and the laws of the state named here once this policy takes effect."}
        </p>
      </section>

      <section>
        <h2>12. Contact</h2>
        <ContactLine />
      </section>
    </LegalPage>
  );
}
