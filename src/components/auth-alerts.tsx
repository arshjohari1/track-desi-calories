import Link from "next/link";
import { AlertCircleIcon, MailCheckIcon } from "~/components/dashboard/icons";
import {
  AUTH_ERROR_ACTIONS,
  AUTH_ERRORS,
  authNoticeMessage,
  toAuthErrorCode,
} from "~/lib/auth-messages";

/**
 * Error and notice banners for the sign-in, sign-up and password screens.
 * They take short codes (from a form result or the URL), never message text,
 * and look the text up in `~/lib/auth-messages`, so nothing typed into a URL
 * can appear here. Errors offer the obvious next step as a link, e.g. "Reset
 * your password" after a wrong password.
 */
export function AuthAlerts({
  error,
  notice,
}: {
  error?: string | null;
  notice?: string | null;
}) {
  const errorCode = toAuthErrorCode(error ?? undefined);
  const action = errorCode ? AUTH_ERROR_ACTIONS[errorCode] : undefined;
  const noticeText = authNoticeMessage(notice ?? undefined);

  return (
    <>
      {noticeText && (
        <div
          role="status"
          className="flex gap-3 rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm"
        >
          <MailCheckIcon className="mt-0.5 size-4 shrink-0 text-orange-600 dark:text-orange-400" />
          <p className="leading-relaxed">{noticeText}</p>
        </div>
      )}
      {errorCode && (
        <div
          role="alert"
          className="flex gap-3 rounded-xl border border-destructive/25 bg-destructive/[0.07] px-4 py-3 text-sm"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="flex flex-col gap-1">
            <p className="leading-relaxed font-medium">
              {AUTH_ERRORS[errorCode]}
            </p>
            {action && (
              <Link
                href={action.href}
                className="w-fit font-semibold text-orange-700 underline decoration-orange-500/60 underline-offset-4 hover:text-orange-600 dark:text-orange-400"
              >
                {action.label}
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  );
}
