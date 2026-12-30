/**
 * Public facts about the service, shared by the footer contact menu and the
 * Terms, Privacy, and Refund pages so they never disagree.
 */
export const SITE_NAME = "TrackDesiCalories";
export const CONTACT_EMAIL = "arshjohari1@gmail.com";

/**
 * Legal page status. While `effectiveDate` or `governingState` is null, the
 * Terms, Privacy and Refund pages show a "Draft — not yet in effect" notice.
 * Fill both in (after the owner, a parent/guardian if needed, and ideally a
 * lawyer have reviewed the text) before the commercial launch.
 */
export const LEGAL = {
  /** e.g. "November 24, 2026" — the day these terms take effect. */
  effectiveDate: "November 24, 2026" as string | null,
  /** The Privacy Policy's own date; it changes without the Terms changing. */
  privacyEffectiveDate: "December 29, 2026" as string | null,
  /** US state whose law governs the Terms, e.g. "California". */
  governingState: "California" as string | null,
};

export const LEGAL_IS_DRAFT =
  LEGAL.effectiveDate === null || LEGAL.governingState === null;
