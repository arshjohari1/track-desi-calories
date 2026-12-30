import "server-only";

import { env } from "~/env";

/**
 * The site's public origin, for absolute URLs in link-preview metadata and the
 * sitemap: `SITE_URL` if set, else the production domain Vercel provides, else
 * the local dev server.
 */
export function siteUrl(): URL {
  if (env.SITE_URL) return new URL(env.SITE_URL);
  if (env.VERCEL_PROJECT_PRODUCTION_URL) {
    return new URL(`https://${env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  return new URL("http://localhost:3000");
}
