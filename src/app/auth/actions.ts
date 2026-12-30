"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { type AuthErrorCode, authErrorCode } from "~/lib/auth-messages";
import { createClient } from "~/lib/supabase/server";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * This app's origin, for links Supabase emails out (confirm sign-up, reset
 * password). Browsers send `Origin` on every Server Action POST, and Next
 * rejects actions whose Origin doesn't match the host, so it's trustworthy
 * here. Supabase also checks the result against its redirect allow-list.
 */
async function requestOrigin(): Promise<string | undefined> {
  const store = await headers();
  return store.get("origin") ?? undefined;
}

/** Where emailed links land: the callback exchanges the code for a session. */
async function callbackUrl(next?: string): Promise<string | undefined> {
  const origin = await requestOrigin();
  if (!origin) return undefined;
  const url = new URL("/auth/callback", origin);
  if (next) url.searchParams.set("next", next);
  return url.toString();
}

/**
 * What the sign-in and sign-up forms get back on failure: an error code (shown
 * via the fixed messages in auth-messages) and the email they typed, so the
 * form keeps it instead of making them retype it. Success redirects instead.
 */
export type AuthFormState = { error?: AuthErrorCode; email?: string };

export async function login(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const supabase = await createClient();
  const email = field(formData, "email").trim();
  const password = field(formData, "password");

  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) return { error: authErrorCode(error), email };

  redirect("/dashboard");
}

export async function signup(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const supabase = await createClient();
  const email = field(formData, "email").trim();
  const password = field(formData, "password");

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // Without this the confirmation link falls back to the bare Site URL,
    // where nothing exchanges its code, and the user lands signed out.
    options: { emailRedirectTo: await callbackUrl("/dashboard") },
  });

  if (error) return { error: authErrorCode(error), email };

  if (!data.session) {
    redirect("/login?message=check_email");
  }
  redirect("/dashboard");
}

/** Email a password-reset link. Always reports the same result, so the form
 * can't be used to discover which emails have accounts. */
export async function requestPasswordReset(formData: FormData) {
  const email = field(formData, "email").trim();
  if (!email) redirect("/forgot-password?error=invalid_email");

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: await callbackUrl("/reset-password"),
  });

  if (error) {
    const code = authErrorCode(error);
    // Only errors that say nothing about whether the account exists.
    if (
      code === "rate_limited" ||
      code === "invalid_email" ||
      code === "unavailable"
    ) {
      redirect(`/forgot-password?error=${code}`);
    }
    console.error("[auth/reset-request]", error);
  }
  redirect("/forgot-password?message=reset_sent");
}

/** Set a new password for the session the reset link signed in. */
export async function updatePassword(formData: FormData) {
  const password = field(formData, "password");
  const confirm = field(formData, "confirmPassword");
  if (password !== confirm) {
    redirect("/reset-password?error=password_mismatch");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/forgot-password?error=link_expired");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    redirect(`/reset-password?error=${authErrorCode(error)}`);
  }
  redirect("/reset-password?message=password_updated");
}

export async function signout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
