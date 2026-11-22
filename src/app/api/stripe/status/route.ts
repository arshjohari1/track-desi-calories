import { NextResponse } from "next/server";
import { fetchSubscription } from "~/lib/billing/subscription";
import { getStripe } from "~/lib/stripe";
import { createClient } from "~/lib/supabase/server";

export const runtime = "nodejs";

/** Read-only confirmation: a return URL can never grant access. */
export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json(
      { error: "Please sign in again." },
      { status: 401 },
    );
  const headers = { "Cache-Control": "private, no-store" };
  const sessionId = new URL(req.url).searchParams.get("session_id");
  if (!sessionId || !/^cs_(test_|live_)?[A-Za-z0-9]+$/.test(sessionId)) {
    return NextResponse.json(
      { error: "This checkout link is invalid." },
      { status: 400, headers },
    );
  }
  const stripe = getStripe();
  if (!stripe)
    return NextResponse.json(
      { error: "Billing is temporarily unavailable." },
      { status: 503, headers },
    );
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (
      session.client_reference_id !== user.id ||
      session.mode !== "subscription"
    ) {
      return NextResponse.json(
        { error: "This checkout does not belong to your account." },
        { status: 404, headers },
      );
    }
    const subscription = await fetchSubscription(supabase, user.id);
    const paid =
      session.status === "complete" && session.payment_status !== "unpaid";
    const state =
      paid && subscription.isPremium && !subscription.isChallengeEdition
        ? "active"
        : session.status === "expired"
          ? "expired"
          : paid
            ? "syncing"
            : "pending";
    return NextResponse.json({ state }, { headers });
  } catch {
    return NextResponse.json(
      { error: "We couldn't confirm this checkout. Please try again." },
      { status: 503, headers },
    );
  }
}
