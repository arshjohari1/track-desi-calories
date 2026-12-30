import "server-only";

import { env } from "~/env";

/**
 * Which sign-in methods the Supabase project has switched on, read from its
 * public Auth settings. The Google button is shown only when Google is enabled:
 * otherwise clicking it sends the browser to Supabase's raw JSON error
 * ("Unsupported provider: provider is not enabled"). That's always the case on
 * a local Supabase stack, which has no Google client credentials.
 *
 * Cached for five minutes. If the settings can't be read, Google is assumed on
 * so a brief Supabase hiccup never hides it in production.
 */
export async function fetchAuthProviders(): Promise<{ google: boolean }> {
  try {
    const response = await fetch(
      `${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`,
      {
        headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(3000),
      },
    );
    if (!response.ok) return { google: true };
    const settings = (await response.json()) as {
      external?: { google?: boolean };
    };
    return { google: settings.external?.google !== false };
  } catch {
    return { google: true };
  }
}
