import { GoogleSignInButton } from "~/components/google-sign-in-button";
import { fetchAuthProviders } from "~/lib/auth-providers";

/**
 * The "or" divider and "Continue with Google", shown only when the Supabase
 * project has Google sign-in switched on. On a local Supabase stack it's off,
 * and the button would otherwise lead to a raw JSON error page.
 */
export async function GoogleSection() {
  const { google } = await fetchAuthProviders();
  if (!google) return null;

  return (
    <>
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="eyebrow bg-background px-3">or</span>
        </div>
      </div>

      <GoogleSignInButton />
    </>
  );
}
