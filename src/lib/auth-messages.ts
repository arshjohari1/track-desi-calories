/**
 * The only text the sign-in, sign-up, and password pages will show from their
 * URL. Redirects carry a short code (`?error=invalid_credentials`), never the
 * message itself, so a crafted link can't make the page display arbitrary
 * text such as a fake "your account is locked, call this number" notice.
 */

export const AUTH_ERRORS = {
  invalid_credentials: "That email and password don't match an account.",
  email_not_confirmed:
    "Confirm your email first. Check your inbox for the link we sent.",
  user_exists: "An account with that email already exists.",
  weak_password: "That password is too weak. Try a longer one.",
  same_password: "Choose a password that's different from your current one.",
  password_mismatch: "Those passwords don't match. Try again.",
  invalid_email: "Enter a valid email address.",
  rate_limited: "Too many attempts. Wait a minute, then try again.",
  signup_disabled: "New sign-ups are paused right now. Please try later.",
  callback_failed:
    "That sign-in link didn't work. It may have expired, so please try again.",
  link_expired:
    "Your password reset link has expired. Request a new one below.",
  unavailable:
    "We can't reach the sign-in service right now. Please try again in a moment.",
  unknown: "Something went wrong. Please try again.",
} as const;

export type AuthErrorCode = keyof typeof AUTH_ERRORS;

/** The next step to offer alongside an error, as a link. */
export const AUTH_ERROR_ACTIONS: Partial<
  Record<AuthErrorCode, { label: string; href: string }>
> = {
  invalid_credentials: {
    label: "Reset your password",
    href: "/forgot-password",
  },
  user_exists: { label: "Sign in instead", href: "/login" },
  link_expired: { label: "Request a new link", href: "/forgot-password" },
};

/** A code from the URL or a form result, narrowed to a known one. */
export function toAuthErrorCode(
  code: string | undefined,
): AuthErrorCode | null {
  if (!code) return null;
  return Object.hasOwn(AUTH_ERRORS, code) ? (code as AuthErrorCode) : "unknown";
}

export const AUTH_NOTICES = {
  check_email: "Check your email to confirm your account, then sign in.",
  reset_sent:
    "If an account exists for that email, we've sent a link to reset your password.",
  password_updated: "Your password has been updated.",
} as const;

export type AuthNoticeCode = keyof typeof AUTH_NOTICES;

/** Map a Supabase Auth error onto one of our codes. */
export function authErrorCode(error: {
  code?: string;
  status?: number;
  name?: string;
}): AuthErrorCode {
  // Supabase Auth didn't answer at all (down, unreachable, gateway error).
  // Saying so beats a generic "something went wrong" that reads like a bug.
  if (
    error.name === "AuthRetryableFetchError" ||
    error.status === 0 ||
    error.status === 502 ||
    error.status === 503 ||
    error.status === 504
  ) {
    return "unavailable";
  }
  switch (error.code) {
    case "invalid_credentials":
      return "invalid_credentials";
    case "email_not_confirmed":
      return "email_not_confirmed";
    case "user_already_exists":
    case "email_exists":
      return "user_exists";
    case "weak_password":
      return "weak_password";
    case "same_password":
      return "same_password";
    case "email_address_invalid":
    case "validation_failed":
      return "invalid_email";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "rate_limited";
    case "signup_disabled":
    case "email_provider_disabled":
      return "signup_disabled";
  }
  return error.status === 429 ? "rate_limited" : "unknown";
}

/** The message for a code read from the URL; unknown codes get the generic one. */
export function authErrorMessage(code: string | undefined): string | null {
  if (!code) return null;
  return Object.hasOwn(AUTH_ERRORS, code)
    ? AUTH_ERRORS[code as AuthErrorCode]
    : AUTH_ERRORS.unknown;
}

/** The notice for a code read from the URL; unknown codes show nothing. */
export function authNoticeMessage(code: string | undefined): string | null {
  if (!code || !Object.hasOwn(AUTH_NOTICES, code)) return null;
  return AUTH_NOTICES[code as AuthNoticeCode];
}
