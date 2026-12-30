# Commercial launch review and rollout checklist

Reviewed 2026-11-21 on `codex/commercial-billing-local` at `11cba38`. Nothing was pushed or deployed, and no production configuration was touched. All probes ran against the isolated `tdc-commercial-local` Supabase stack and Stripe **test mode**, and cleaned up after themselves.

## 1. Verification reproduced

| Check | Result |
| --- | --- |
| `pnpm lint` | pass (119 files) |
| `pnpm typecheck` | pass |
| `pnpm test:release` | 20/20 pass |
| `pnpm test:billing` | 8/8 tier checks pass |
| `pnpm test:stripe` | 8/8 lifecycle checks pass (monthly + annual, renewal, failed renewal and recovery, cancellation) |
| `pnpm build:commercial` | pass |

Environment: the isolated stack (ports 55321/55322/55324), `stripe listen`, and `next dev` on `127.0.0.1:3100` were already running, so nothing was restarted. `.codex/commercial/supabase/migrations` matches `supabase/migrations`. The commercial env is `CHALLENGE_EDITION=false` with `sk_test_` credentials.

## 2. Checkout and subscription edge cases

These were confirmed with a test-mode probe that called the real `checkout` route and the running webhook:

| Scenario | Observed |
| --- | --- |
| Double click, same plan, same 5-minute bucket | One session is reused. ✅ |
| Monthly tab plus annual tab | **Two distinct open sessions, each payable for 24 hours.** |
| First purchase (no Stripe customer yet) | The session uses `customer_email`, so each completed tab creates **its own customer**. |
| Two active subscriptions on one customer | Both stay `active` and both are billed. The profile tracks only one, and nothing detects or alerts on it. |
| Two customers for one user (first purchase in two tabs) | Both are active. The profile pins the first customer, so **the Billing Portal can't reach the second subscription, and the user can't cancel it themselves.** |
| Retry after the 5-minute bucket rolls | A new session is created. The old one stays open for 24 hours. |
| Delayed webhook | `/api/stripe/status` is read-only. After about 50 seconds the page says "don't pay again", but the profile is still Free, so `/pricing` and `/api/stripe/checkout` **will start another checkout**. |
| Switching plans (monthly ↔ annual) | **Not possible.** The test portal config has `subscription_update` disabled, and checkout returns `already_premium`. Users have to cancel and wait. |
| Stale or foreign `session_id` on the return page | Handled correctly: a foreign session gets 404, and an expired one shows the expired message. ✅ |

### Implemented: duplicate subscriptions are prevented, not refunded (2026-11-22, local, uncommitted)

The owner chose prevention over refunds. The approach rests on one observation: a subscription can only come from a *payable Checkout session*, because Managed Payments doesn't support creating subscriptions any other way. If a user never holds two payable sessions, and never gets a new one while Stripe shows a live subscription, a second subscription can't be created.

- **Per-user lease** (`supabase/migrations/20261122043312_serialize_checkout.sql`): `claim_checkout_lease` and `finish_checkout_lease` run on a service-role-only table, so one checkout request per user runs at a time. Other tabs get `409 checkout_in_progress`.
- **One Stripe customer per user** (`src/lib/billing/checkout.ts`): it is created idempotently and linked on the profile before the first session. `customer_email` is never used.
- **Every other open session is expired first.** A same-plan session is reused. If expiring a session fails, Stripe is re-read to confirm it isn't still open.
- **Stripe is asked directly.** If the customer has a subscription that is `active`, `trialing`, `past_due`, `unpaid`, `incomplete` or `paused`, checkout is refused, even when the webhook hasn't arrived yet.
- **Sessions expire after 31 minutes.** A stale tab can't be paid later.
- **A request that lost its lease** expires its own session before the URL reaches a browser.
- **Webhook alarm:** if more than one billable subscription ever exists, it logs `DUPLICATE_SUBSCRIPTIONS`. That can only happen through a manual Dashboard or API action, and it is resolved by hand.

Verified with 3 new unit tests and a real test-mode rehearsal. In that rehearsal, 4 concurrent tabs produced 200/409/409/409 with exactly 1 open session; a plan switch expired the old session; and a delayed webhook got `400 already_premium`. Managed Payments accepts the pre-created `customer`.

**Assumption to confirm during staging:** when an expire request and a payment hit the same session at the same instant, Stripe allows only one of them to succeed. The code is written for that: a failed expire re-reads the session, and the subscription check runs *after* sessions are closed. The duplicate alarm is the tripwire if this assumption is ever wrong.

**Return page (implemented):** when a paid session belongs to the signed-in user, `/api/stripe/status` now runs the same reconciliation as the webhook, so Premium shows up right away. It reads Stripe's subscription state directly; the URL alone still grants nothing.

### Other billing findings

- **Fixed: price-ID coupling.** `planFromSubscription` now identifies Premium by product (`STRIPE_PREMIUM_PRODUCT`) and the plan by billing interval. A replaced or grandfathered price still maps correctly, and its cancellation is never ignored. The configured price IDs remain as a fallback.
- **Implemented: 7-day grace period** (migration `20261122050217_payment_grace_period.sql`, `src/lib/billing/reconcile.ts`). After a failed renewal (`past_due`), Premium's non-AI features (history, Trends, export, unlimited Kitchen) stay on until the renewal invoice date + 7 days (`grace_until`). AI scans drop to the Free allowance for the whole `past_due` period. Grace ends on schedule at read time even if no webhook arrives. Users see a banner on every page and an "Update payment" path. **Stripe's retry window must match:** retry for up to 7 days, then cancel the subscription (step 6 in §6).
- **Implemented: scheduled switches show in the app** (migration `20261123073735_scheduled_plan_change.sql`). Reconciliation reads the subscription's schedule and records `scheduled_plan` and `scheduled_change_at`. The billing tab says "Switching to monthly · $10/month on <date>". The webhook also handles `subscription_schedule.*` events. Verified in test mode: the switch is recorded, then cleared when undone.
- **Implemented: Delete my account** (Settings → Account; `src/lib/account-deletion.ts`). The user types DELETE. Billing stops first (deleting the Stripe customer cancels subscriptions immediately, with no refund, as the owner chose), then the auth user is deleted, which cascades to all data. If billing can't be stopped, nothing is deleted. Webhooks for a deleted account are now logged and accepted (200) instead of retried. Verified locally and in Stripe test mode.
- **Redesigned: Premium fair-use pause.** It was a red error box with "fair-use threshold" wording. It's now a neutral card with the exact ready time, a live countdown that clears itself, and Kitchen/manual alternatives. The 429 response now carries `code: "fair_use_cooldown"` and `retryAfterSeconds`.
- **Implemented: plan switching** through the Billing Portal (`scripts/stripe-portal-config.mjs`, run with `pnpm commercial:portal`, test mode only).
  - Monthly → annual switches now and charges the difference. On day one this was $70 − $10 credit = **$60**, verified with a real test-mode Managed Payments checkout.
  - Annual → monthly is scheduled for the end of the paid year, with no refund and nothing charged. Verified, and the customer kept exactly one subscription.
  - Quantity is locked to 1.
  - Live mode is configured by hand (§6).
- **P1: user deletion.** There's no in-app account deletion. Deleting an auth user who has a live subscription leaves billing running, and the webhook returns 500 ("profile is missing"), so Stripe retries for days. Runbook: cancel in Stripe first. Code: log and return 200 when the profile is gone.
- **P2:** the quota timezone is pinned forever at the first scan, so a user who moves keeps the old reset time. The 5-minute idempotency bucket can split a double click that straddles a boundary, which the session reuse in fix 2 covers.

## 3. Tier enforcement across access paths

| Path | Status |
| --- | --- |
| App pages: dashboard, logs, day picker, Kitchen "save from meal" | History bounded server-side ✅ |
| Trends, CSV export | Premium-gated server-side ✅ |
| Scans | `reserve_scan` is service-role only, under an advisory lock. Direct `scan_events` insert is denied, and direct `reserve_scan` with `p_challenge=true` is denied ✅ |
| Kitchen saves | `save_kitchen_dish` is service-role only. Direct insert is revoked ✅ |
| Self-upgrade via `profiles` update | Pinned by the trigger ✅ |
| **Direct Data API `GET /rest/v1/meals`** (public anon key plus the user's own JWT) | ❌ **A Free user reads their full history.** Verified with a 90-day-old meal. The `meals` SELECT policy has no time bound. |
| Direct `meals` insert with an arbitrary `eaten_at` | Allowed. This is harmless, because manual entry is free. |

**Decision needed on history.** This is the user's own data, and only a technical user would do it, so it's defensible to document "history limits are a UI and convenience limit" and move on. If you want it enforced, add an RLS bound such as `eaten_at >= now() - interval '15 days' or public.has_full_history(auth.uid())`. Use a one-day buffer, and let the app keep the exact local-day bound. **`has_full_history` must also return true while the database serves the Challenge edition.** `CHALLENGE_EDITION` lives only in Vercel env, so the database would need its own flag (for example a one-row `app_settings` table). Otherwise judges would lose history the moment the migration lands. Also consider whether Free users should still get a data export for portability.

### Database storage and photo size (implemented 2026-11-22, local, uncommitted)

The history limit only controls what a Free user *sees*. Every meal stays stored either way, so enforcing that limit wouldn't change storage. **Decision: keep the history limit in the app only.**

Database growth comes from photos stored inside rows: about 25 KB per photo meal or Kitchen re-log, versus about 1 KB for a manual meal. An active user logging 3 photo meals a day adds roughly 27 MB a year. A probe showed that a Free user writing directly to the Data API could store 1 MB and 5 MB "photos" (no limit existed), and the `logMeal` action accepted up to 12 MB.

What's implemented now:
- **A 100 KB cap per stored photo**, set in `src/lib/image-limits.ts` and enforced by the database through migration `20261122045249_limit_stored_image_size.sql`. Measured with the app's own resize pipeline, a 12 MP photo stores as 17 KB, and pure random noise (the worst case) as 79 KB, so users never hit the cap or see a "file too big" error.
- **The browser steps down** (lower quality, then smaller size) if a thumbnail is ever over the cap. If it can't produce one at all, the meal is logged without a photo instead of failing.
- **The server stores only photos that fit.** When re-logging a dish or saving a meal to the Kitchen, an old oversized photo is dropped rather than copied. `logMeal` and `saveDishToKitchen` accept at most 1 MB, and the Server Action body limit drops from 13 MB to 2 MB.
- **The database trigger checks only a photo that is being written or changed.** Older rows from before thumbnails existed (about 250 KB) remain editable.

Later, as usage grows, move photos to Supabase Storage (cheaper per GB). Re-logs should then reference the dish's photo instead of copying it. Optionally, decide on a photo-retention policy for Free users.

## 4. Live Stripe readiness

Read-only checks on the account behind the test key:

- `charges_enabled=false`, `details_submitted=false`, `payouts_enabled=false`. **The account isn't activated.**
- No webhook endpoints exist (correct for the local rehearsal).
- The default portal config allows cancel at period end, with plan switching **off**.
- Monthly is $10 and annual is $70 (USD), on one product with tax code `txcd_10103000` and `tax_behavior` unspecified.

What remains, all done by you in Stripe's own Dashboard (never share bank details in chat):

- [ ] **Activate the account:** business details, representative, and 2FA. Stripe requires the account representative to be of legal age. If that isn't you, a parent or guardian has to open and represent the account.
- [ ] **Payout bank account:** link it in Stripe's Dashboard (Settings → Payouts).
- [ ] **Turn on Managed Payments** and confirm eligibility. It requires a direct (non-Connect) account in a supported country, digital and fully automated products, and a product tax code marked *"Eligible for Managed Payments"*. It doesn't support creating subscriptions outside Checkout or Payment Links, and it doesn't support custom checkout domains.
- [ ] **Understand the Managed Payments obligations:** receipts and invoices come from Link, and the statement descriptor reads `LINK.COM*`. Stripe handles disputes (with a fee). Stripe may refund if you don't answer a customer query within 48 hours, so you need a monitored support inbox.
- [ ] **Live products and prices:** recreate them in live mode (sandbox objects don't carry over). Use $10/month and $70/year in USD, the same tax code, and a `lookup_key` on each price.
- [ ] **Live Billing Portal config:** cancel at period end, business name and links, and a decision on plan switching (with proration behavior), tested with Managed Payments first.
- [ ] **Live webhook endpoint:** HTTPS `https://<prod-host>/api/stripe/webhook`, subscribed to exactly `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid` and `invoice.payment_failed`. Use its own signing secret.
- [ ] **Keys:** prefer a restricted live key (`rk_live_`) scoped to Checkout, Customers, Subscriptions, Billing Portal, Invoices, Prices, and Refunds if fix 4 refunds. Store it only in Vercel Production env at cutover.
- [x] **Legal pages approved by the owner (2026-11-22):** `/terms`, `/privacy` and `/refunds`, linked from the landing footer, the purchase button and sign-up. Effective November 24, 2026, under California law (set in `src/lib/site.ts`). If launch slips well past that date, update `effectiveDate`. This is not legal advice.
- [ ] Subscribe to Stripe API announcements. The pinned SDK API version must be `2025-03-31.basil` or later for Managed Payments; the current SDK v22 satisfies this.

## 5. Rollout checklist (preserves judging access)

**Ground rule:** `trackdesicalories.com` keeps serving the Challenge build with `CHALLENGE_EDITION=true`, and its database keeps the schema that build expects, until judging has closed.

**Judging timeline:** judging is expected to close on **2026-11-23**, but no official date has been announced. The **earliest** possible cutover is **2026-11-24**, and it is a floor, not a schedule: Phase 3 starts only after the owner confirms in writing that judging has actually ended. If the deadline slips, the floor moves with it. Phases 0–2 never touch production, so they can go ahead in the meantime. Nothing is pushed to GitHub without the owner's explicit approval, including branches that aren't connected to deployments.

> ⚠️ **Rollout blocker.** The deployed Challenge code (`origin/codex/challenge-submission` / `origin/main` @ `2483194`) inserts `kitchen_dishes` with the user's client. Migration `20261114072336_harden_billing_enforcement.sql` revokes that insert. **Applying it to the production database while the Challenge build is live breaks "Save to Kitchen" for judges.** Scan recording would also fail silently, though the old code tolerates that. The new code in turn needs the migration (`reserve_scan`), so a code-only deploy fails scans with 503. The two must ship together, or the migration has to be split.

### Phase 0: now (local only)
- [ ] Decide on and implement the P0 fixes in §2 and the history decision in §3. Then rerun all six checks, the duplicate probe, and the browser checkout tests.
- [x] Duplicate-subscription prevention (§2). Its migration `20261122043312_serialize_checkout.sql` only adds a new table and RPCs, so it belongs in **expand**.
- [x] Stored-photo size cap (§2). Migration `20261122045249_limit_stored_image_size.sql` belongs in **contract**: the Challenge build copies a dish's photo as-is on re-log, so an old oversized Kitchen photo would make that re-log fail if the cap went in earlier.
- [ ] Split the hardening migration into **expand** (new tables, columns, RPCs, index, `billing_revision`) and **contract** (`revoke insert` on `scan_events` and `kitchen_dishes`, drop the old insert policies). Expand is safe under the Challenge build. Contract is applied only after the commercial code is live.
- [ ] Add a `docs/` runbook covering user deletion (cancel in Stripe first) and duplicate-subscription handling.

### Phase 1: staging rehearsal (needs your go-ahead)
- [ ] Create a **separate** Supabase staging project and a **separate** Vercel project or preview environment. Never use the production project.
- [ ] Use Stripe test mode with a staging webhook endpoint. Note that `test:stripe` refuses to run while any hosted test endpoint is enabled, so disable it during local rehearsals.
- [ ] Use a real AI Gateway development key with a spend cap, so the scan flows are exercised end to end.
- [ ] Run the full browser matrix on the real host: monthly and annual purchase, decline, two tabs, a stale session, delayed webhook (pause the endpoint), portal cancel, renewal via test clock, and mobile layouts.

### Phase 2: Stripe live preparation (in Stripe's Dashboard, no app traffic)
- [ ] Complete everything in §4. Keep the live webhook endpoint **disabled** until cutover.

### Phase 3: cutover (no earlier than 2026-11-24, and only after you confirm in writing that judging has closed)
1. [ ] Back up the production database (Supabase PITR or a dump), and record the current Vercel production deployment ID for rollback.
2. [ ] Run `supabase db push --dry-run` against production. Review it, then apply the **expand** migration only. The Challenge build keeps working.
3. [ ] Deploy the commercial build as a Vercel **preview** against production, with `CHALLENGE_EDITION` still `true`, and smoke-test it.
4. [ ] Set the Production env: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL`, `STRIPE_PREMIUM_PRODUCT` and `CHALLENGE_EDITION=false`. Enable the live webhook endpoint, and set the portal's Terms/Privacy links (they only exist once this build is live).
5. [ ] Promote the deployment. Smoke-test with a real low-risk purchase: buy monthly with your own card, check that Premium unlocks, check the portal, cancel, and refund yourself.
6. [ ] Apply the **contract** migrations: the hardening revokes and `20261122045249_limit_stored_image_size.sql`.
7. [ ] Monitor for 72 hours: webhook delivery failures in the Stripe Dashboard, `[stripe/webhook]` errors in Vercel logs, any customer with more than one active subscription, and 503s from `/api/scan/*`.

**Rollback:** promote the recorded Challenge deployment and disable the live webhook. The expand migration is compatible with it. If the contract migration was already applied, restore the user insert grants and policies with a roll-forward migration; don't revert it.

**Existing users at cutover:** everyone becomes Free. Users lose visible history older than 14 days (the data is kept). Users with more than 3 Kitchen dishes keep them and can re-log them, but can't add more. Consider announcing this, or offering a launch grace period or discount code. `allow_promotion_codes` is already enabled.

**Migration phases for the new migrations:** `20261122043312_serialize_checkout.sql`, `20261122050217_payment_grace_period.sql` and `20261123073735_scheduled_plan_change.sql` go in **expand**, after the hardening migration's expand part, because the grace migration replaces its RPCs. `20261122045249_limit_stored_image_size.sql` goes in **contract**.

## 6. Live Stripe setup: the owner's steps

Do these yourself in Stripe's own Dashboard (dashboard.stripe.com). Never paste keys, secrets, bank details or ID numbers into chat. Menu names may differ slightly; use the Dashboard search if a menu has moved. Steps 1–10 can be done before cutover; nothing reaches the app until Phase 3.

1. **Who owns the account.** Stripe requires the account representative to be of legal age. If that isn't you, a parent or guardian opens and represents the account (as an individual / sole proprietor unless you form a business). Set up a support email you'll actually monitor; Managed Payments may refund on its own if a customer question goes unanswered for 48 hours.
2. **Secure the login.** Turn on two-step authentication for every Stripe login.
3. **Activate payments.** Leave test mode and complete account activation: business type, the representative's details and identity verification (done on Stripe's forms), product description ("calorie-tracking app subscription"), website `https://www.trackdesicalories.com`, and customer-support email. If Stripe asks for terms, privacy or refund pages before cutover, say they launch with paid plans, or finish activation right after cutover.
4. **Payout bank account.** In payout settings, add the bank account through Stripe's own form (or its bank-login linking). Confirm the payout schedule.
5. **Turn on Managed Payments.** Find "Managed Payments" in Settings (or search for it), complete the eligibility questions, and accept its terms. It requires a direct (non-Connect) account in a supported country and a fully automated digital product.
6. **Payment-failure retries (must match the app's 7-day grace).** Under Billing → Revenue recovery → Retries, use Smart Retries with a maximum of **1 week**. When all retries fail, choose **cancel the subscription**. Turn on failed-payment emails to customers if offered.
7. **Live product and prices.** In the Product catalog, create "TrackDesiCalories Premium" with the same description and tax code as test mode (`txcd_10103000`). Confirm it is labeled eligible for Managed Payments. Add two recurring USD prices: **$10/month** and **$70/year**. Write down the product ID (`prod_…`) and both price IDs (`price_…`); these aren't secrets.
8. **Customer portal (live).** Under Billing → Customer portal:
   - Allow updating payment methods and viewing invoice history.
   - Cancellations: **at the end of the billing period**.
   - Subscriptions: allow customers to **switch plans** between the monthly and yearly price of the Premium product, with **quantity changes off**.
   - Proration: prorate and **invoice immediately** (so monthly → yearly charges the difference now).
   - Downgrades: **wait until the end of the billing period** for a lower price or shorter interval (yearly → monthly).
   - Business info: headline, plus Terms and Privacy links, `https://www.trackdesicalories.com/terms` and `/privacy`. Add the links after cutover, because those pages don't exist on the Challenge build.
9. **Webhook endpoint (create it disabled).** In Developers → Webhooks, add `https://www.trackdesicalories.com/api/stripe/webhook` with exactly these events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `subscription_schedule.created`, `subscription_schedule.updated`, `subscription_schedule.released`, `subscription_schedule.canceled`, `subscription_schedule.completed`. **Disable it until cutover.** Keep its signing secret in your password manager.
10. **Live API key.** In Developers → API keys, create a **restricted key** (`rk_live_…`) with:
    - Write: Customers, Checkout Sessions, Customer portal
    - Read: Subscriptions, Subscription schedules, Invoices, Prices, Products

    Keep it in your password manager. If the key is ever rejected for a missing permission, the error names it; add only that one.
11. **At cutover only (Phase 3), in Vercel → Production env:** set `STRIPE_SECRET_KEY` (the restricted key), `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL`, `STRIPE_PREMIUM_PRODUCT` and `CHALLENGE_EDITION=false`. Then enable the webhook endpoint and add the portal's Terms/Privacy links.
12. **First real purchase.** Buy monthly with your own card. Check that Premium appears right away, the portal opens, and a switch to yearly previews the right amount. Cancel, then refund yourself from the Dashboard.
