/**
 * Landing-page visit counts, kept in GoatCounter (https://www.goatcounter.com).
 * It sets no cookies and stores no IP address. A "visit" is the first time a
 * browser opens the page within 8 hours; reloads don't add to it. The Privacy
 * Policy describes this, so keep the two in step.
 *
 * We call GoatCounter's /count address directly instead of loading its script,
 * so everything that is sent is visible in `visitUrl`.
 */
const GOATCOUNTER_CODE = "arshjohari";

/**
 * The GoatCounter account is shared with another project, so the landing page
 * is counted under its own name rather than "/". Changing it restarts the count.
 */
export const LANDING_PATH = "/trackdesicalories.com";

/** Only the live site counts: never local dev, previews, or someone's fork. */
const COUNTED_HOSTS = [
  "www.trackdesicalories.com",
  "trackdesicalories.com",
  "track-desi-calories.vercel.app",
];

/** Tags on links we share (e.g. ?ref=reddit). Any other query value is dropped. */
const CAMPAIGN_KEYS = [
  "utm_campaign",
  "campaign",
  "utm_source",
  "source",
  "ref",
  "src",
];

/** The owner's opt-out, with GoatCounter's own names for the hash and the key. */
const TOGGLE_HASH = "#toggle-goatcounter";
const SKIP_KEY = "skipgc";

/** GoatCounter's code for a browser driven by a script. Recorded as a bot. */
const AUTOMATED_BROWSER = "153";

/**
 * Connections to GoatCounter are sometimes dropped, so a failed one is tried
 * again after these waits. A repeat can't count twice: it is the same visit.
 */
const RETRY_WAITS_MS = [250, 500, 1000, 2000, 4000, 8000];

export function countsVisits(hostname: string): boolean {
  return COUNTED_HOSTS.includes(hostname);
}

/** The site that linked here, without its query string; "" for our own pages. */
function externalReferrer(referrer: string): string {
  try {
    const url = new URL(referrer);
    return countsVisits(url.hostname) ? "" : url.origin + url.pathname;
  } catch {
    return "";
  }
}

export function visitUrl(visit: {
  referrer: string;
  search: string;
  screenWidth: number;
  automated: boolean;
}): string {
  const sent = new URLSearchParams(visit.search);
  const campaign = new URLSearchParams();
  for (const key of CAMPAIGN_KEYS) {
    const value = sent.get(key);
    if (value) campaign.set(key, value.slice(0, 100));
  }

  const url = new URL(`https://${GOATCOUNTER_CODE}.goatcounter.com/count`);
  url.searchParams.set("p", LANDING_PATH);
  url.searchParams.set("t", "TrackDesiCalories landing page");
  url.searchParams.set("s", String(visit.screenWidth));
  url.searchParams.set("b", visit.automated ? AUTOMATED_BROWSER : "0");
  const referrer = externalReferrer(visit.referrer);
  if (referrer) url.searchParams.set("r", referrer);
  if (campaign.size > 0) url.searchParams.set("q", `?${campaign}`);
  return url.href;
}

/** True once GoatCounter was reached. Never throws: counting can't break the page. */
export async function sendVisit(
  url: string,
  wait = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<boolean> {
  for (const pause of [0, ...RETRY_WAITS_MS]) {
    if (pause > 0) await wait(pause);
    try {
      await fetch(url, {
        mode: "no-cors",
        credentials: "omit",
        cache: "no-store",
        keepalive: true,
      });
      return true;
    } catch {
      // Dropped connection, offline, or an ad blocker.
    }
  }
  return false;
}

/**
 * Whether the owner told this browser not to count itself. Opening the landing
 * page with #toggle-goatcounter switches that on, and again switches it off.
 */
export function ownerOptedOut(hash: string): boolean {
  try {
    const skipping = localStorage.getItem(SKIP_KEY) === "t";
    if (hash !== TOGGLE_HASH) return skipping;
    if (skipping) localStorage.removeItem(SKIP_KEY);
    else localStorage.setItem(SKIP_KEY, "t");
    alert(
      skipping
        ? "Visits from this browser are counted again."
        : "Visits from this browser are no longer counted.",
    );
    return !skipping;
  } catch {
    return false; // Storage is blocked.
  }
}
