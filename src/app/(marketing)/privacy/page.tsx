import type { Metadata } from "next";
import { ContactLine, LegalPage } from "~/components/legal-page";
import { LEGAL, SITE_NAME } from "~/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `What ${SITE_NAME} collects, why, and the choices you have.`,
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      effectiveDate={LEGAL.privacyEffectiveDate}
      summary={`${SITE_NAME} collects only what it needs to track your meals and run your account. We don't sell your data, show ads, or use advertising trackers. We count visits to our home page without cookies and without knowing who you are.`}
    >
      <section>
        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Account:</strong> your email address and sign-in details. If
            you sign in with Google, we receive your name and email from Google.
          </li>
          <li>
            <strong>Profile:</strong> your goal, sex, age, height, weight, and
            activity level, and the daily calorie target calculated from them.
          </li>
          <li>
            <strong>Meals and Kitchen:</strong> what you log — dish names,
            portions, nutrition estimates, times, your answers to follow-up
            questions, and a small thumbnail of each meal photo.
          </li>
          <li>
            <strong>Usage records:</strong> when you use an AI scan and which
            kind, so plan allowances work. For photo scans we keep a one-way
            fingerprint of the image, not the full image.
          </li>
          <li>
            <strong>Billing:</strong> your Stripe customer ID, plan, and
            subscription status. Card and payment details go directly to Stripe
            and Link; we never see your full card number.
          </li>
          <li>
            <strong>Home page visits:</strong> how many times our home page is
            opened, with the site or link that brought you, your browser,
            operating system, language, screen width, and approximate location.
            These are kept as totals, not linked to you or your account.
          </li>
          <li>
            <strong>Cookies:</strong> sign-in cookies that keep you logged in,
            and small preference cookies for your time zone and units. Your
            light/dark theme choice is saved in your browser. No advertising or
            analytics cookies.
          </li>
        </ul>
      </section>

      <section>
        <h2>How we use it</h2>
        <ul>
          <li>
            To estimate nutrition, log your meals, and show your history and
            trends.
          </li>
          <li>To run your account, apply plan limits, and handle billing.</li>
          <li>To keep the service secure and fix problems.</li>
          <li>To contact you about your account or important changes.</li>
        </ul>
      </section>

      <section>
        <h2>Services that process your data for us</h2>
        <ul>
          <li>
            <strong>Supabase</strong> — database and sign-in hosting.
          </li>
          <li>
            <strong>Vercel</strong> — app hosting and the AI Gateway that routes
            scan requests.
          </li>
          <li>
            <strong>Google</strong> — the Gemini AI model that analyzes meal
            photos and nutrition labels, and Google sign-in if you choose it.
            The photo you scan and your answers are sent for analysis; we store
            only the small thumbnail.
          </li>
          <li>
            <strong>Stripe and Link</strong> — payments, invoices, and
            subscription management for Premium.
          </li>
          <li>
            <strong>GoatCounter</strong> — counts home page visits. To avoid
            counting you twice, it keeps your IP address and browser details in
            memory for up to 8 hours and never stores the IP address.
          </li>
        </ul>
        <p>
          These providers handle data under their own terms and privacy
          policies. We don’t sell or rent your personal information.
        </p>
      </section>

      <section>
        <h2>How long we keep it</h2>
        <p>
          We keep your data while your account exists. If you move from Premium
          to Free, your data is kept, not deleted. When you delete your account
          in Settings → Account, we permanently delete your profile, meals,
          photos, Kitchen dishes, and usage records, and cancel any
          subscription. Stripe and Link keep payment records as the law
          requires.
        </p>
      </section>

      <section>
        <h2>Your choices</h2>
        <ul>
          <li>Edit your profile and delete meals or dishes in the app.</li>
          <li>
            Premium members can export their meals as CSV. Anyone can ask us for
            a copy of their data.
          </li>
          <li>
            Delete your account and all of its data in Settings → Account.
          </li>
          <li>Ask us to correct your data.</li>
        </ul>
        <p>Email us using the address below and we’ll respond promptly.</p>
      </section>

      <section>
        <h2>Security</h2>
        <p>
          Your data is protected with encrypted connections and access rules
          that let each account read only its own records. No system is
          perfectly secure, so please use a strong, unique password.
        </p>
      </section>

      <section>
        <h2>Age requirement</h2>
        <p>
          TrackDesiCalories is for adults 18 and older. We don’t knowingly
          collect information from anyone under 18; if you believe we have,
          contact us and we’ll delete it.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>
          If we change this policy in a meaningful way, we’ll update the
          effective date and let you know in the app or by email.
        </p>
      </section>

      <section>
        <h2>Contact</h2>
        <ContactLine />
      </section>
    </LegalPage>
  );
}
