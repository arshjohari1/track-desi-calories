import "server-only";

import Stripe from "stripe";
import { getStripe } from "~/lib/stripe";
import { createAdminClient } from "~/lib/supabase/admin";

/** What the user must type to confirm. Checked on the server too. */
export const DELETE_CONFIRMATION = "DELETE";

export type DeletionResult = { ok: true } | { ok: false; error: string };

/**
 * Permanently delete a user's account.
 *
 * Billing stops first: deleting the Stripe customer immediately cancels every
 * subscription on it (no refund for remaining time, per the Refund policy), so
 * nobody keeps paying for an account that no longer exists. Stripe keeps its
 * own payment records. Then the auth user is deleted, which cascades to the
 * profile, meals, Kitchen dishes, scan records and checkout state.
 *
 * If billing can't be stopped, nothing is deleted.
 */
export async function deleteUserAccount(
  userId: string,
): Promise<DeletionResult> {
  const admin = createAdminClient();
  const { data: profile, error: readError } = await admin
    .from("profiles")
    .select("stripe_customer_id")
    .eq("id", userId)
    .maybeSingle();
  if (readError) {
    console.error("[account/delete] read profile", readError);
    return { ok: false, error: "We couldn't delete your account. Try again." };
  }

  const customerId: string | null = profile?.stripe_customer_id ?? null;
  if (customerId) {
    const stripe = getStripe();
    if (!stripe) {
      return {
        ok: false,
        error:
          "We couldn't reach billing to cancel your subscription. Try again later.",
      };
    }
    try {
      await stripe.customers.del(customerId);
    } catch (error) {
      const alreadyGone =
        error instanceof Stripe.errors.StripeInvalidRequestError &&
        error.code === "resource_missing";
      if (!alreadyGone) {
        console.error("[account/delete] stripe", error);
        return {
          ok: false,
          error:
            "We couldn't cancel your subscription, so nothing was deleted. Try again.",
        };
      }
    }
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) {
    console.error("[account/delete] auth user", deleteError);
    return { ok: false, error: "We couldn't delete your account. Try again." };
  }
  return { ok: true };
}
