import Link from "next/link";
import { CONTACT_EMAIL, LEGAL, LEGAL_IS_DRAFT } from "~/lib/site";

/** Shared shell for the Terms, Privacy, and Refund pages. */
export function LegalPage({
  title,
  summary,
  effectiveDate = LEGAL.effectiveDate,
  children,
}: {
  title: string;
  summary: string;
  effectiveDate?: string | null;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      {LEGAL_IS_DRAFT && (
        <p
          role="note"
          className="mb-8 rounded-xl border border-border bg-muted/50 p-4 text-sm leading-relaxed"
        >
          <span className="font-semibold">Draft — not yet in effect.</span> This
          policy is being finalized before paid plans launch.
        </p>
      )}
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        {title}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {effectiveDate
          ? `Effective ${effectiveDate}`
          : "Effective date to be announced"}
      </p>
      <p className="mt-6 text-base leading-relaxed text-pretty text-muted-foreground">
        {summary}
      </p>
      <div className="mt-10 space-y-10 text-sm leading-relaxed sm:text-base [&_a]:font-medium [&_a]:underline [&_a]:underline-offset-4 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-tight [&_li]:mt-2 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
      <nav
        aria-label="Policies"
        className="mt-14 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-6 text-sm"
      >
        <Link href="/terms" className="hover:underline">
          Terms of Service
        </Link>
        <Link href="/privacy" className="hover:underline">
          Privacy Policy
        </Link>
        <Link href="/refunds" className="hover:underline">
          Refund &amp; Cancellation Policy
        </Link>
        <a href={`mailto:${CONTACT_EMAIL}`} className="hover:underline">
          Contact
        </a>
      </nav>
    </main>
  );
}

export function ContactLine() {
  return (
    <p>
      Questions? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
    </p>
  );
}
