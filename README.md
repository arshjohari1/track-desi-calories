# Track Desi Calories

A nutrition tracker for adults who eat South Asian home-cooked meals. Meal photos are followed by questions about portions, cooking fats, and ingredients before AI estimates calories and macros. These are estimates, not measured nutrition values.

## Features

- Photo identification, tailored cooking questions, and macro estimates
- Nutrition-label reading with serving scaling; manual meal entry
- Saved Kitchen dishes and quick re-logging
- Daily calorie target, nutrient totals, date navigation, and meal history
- 30-day trends and CSV export
- Email/password and Google sign-in, private per-user data, and light/dark themes

## Stack and source

Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, Supabase Auth/Postgres, Vercel AI Gateway with Gemini, and optional Stripe billing. pnpm manages dependencies; Biome checks formatting and lint.

- `src/app/`: pages, server actions, and API routes
- `src/lib/ai/`: prompts, output schemas, and scan request validation
- `src/lib/billing/`: access entitlement and scan metering
- `src/lib/supabase/`: browser, server, and privileged server clients
- `src/lib/visits.ts`: cookie-free landing-page visit counts (GoatCounter; live site only)
- `supabase/migrations/`: schema, grants, and row-level security
- `public/screens/`: app screenshots for the landing page

## Local development

**The live site runs the free launch described below. Commercial development and
review stay local until billing is ready to deploy.**

### Isolated commercial development

Use this workflow to work on billing and Free/Premium limits. Keep Docker running
in the system tray; its Desktop window can be closed. These commands create a
separate local Supabase project (`tdc-commercial-local`, ports 55320–55329), apply
the repository migrations there, and leave any existing Supabase instance alone.

```sh
pnpm commercial:setup
pnpm commercial:seed  # optional disposable Free and Premium demo accounts
pnpm dev:commercial
```

Open `http://127.0.0.1:3100`. The launcher sets `CHALLENGE_EDITION=false`, forces
the local backend, rejects live Stripe keys, and uses a placeholder AI key so
billing review cannot consume paid AI credit. It reads only Stripe test keys and
price IDs from the existing `.env.local`; that file is never changed. Generated
local credentials and demo login details are ignored under `.codex/commercial/`.
The Next.js startup message still lists `.env.local`, but the launcher's process
environment takes precedence over its hosted connection values.

The seeded accounts use sample meals clearly labeled `Demo:`. Premium in this
fixture is a local entitlement for UI review, not a purchased Stripe subscription.
Google OAuth is not configured in this isolated backend; use email/password.

For hosted Checkout browser testing, run `pnpm commercial:listen` in a separate
terminal **before** starting `pnpm dev:commercial`. The listener writes its own
signing secret only to the ignored commercial environment file. Restart the
frontend if it was already running. It forwards only test-mode billing events
to localhost, refuses enabled registered webhook endpoints, and prints no signing
secret. Keep both terminals running while completing Stripe's sandbox form with
Stripe test cards and fictional billing details. Ctrl+C stops the listener.

```sh
pnpm test:billing       # real local DB; disposable users; no AI or Stripe charges
pnpm build:commercial  # local production build with the isolated environment
pnpm test:stripe        # running localhost server + Stripe test API required
```

The billing checks exercise concurrent scan and Kitchen limits, refund/estimate
handling, Premium cooldowns, protected billing columns, account isolation, manual
entry/re-logs after downgrade, history restrictions, Trends/CSV gates, and the
free launch scan cap.

`pnpm test:stripe` verifies the configured prices, creates and expires real
Managed Payments test Checkout sessions, opens Billing Portal sessions, and
uses test-clock subscriptions for both plans to test renewals, failed-payment
recovery, end-of-period cancellation, and duplicate/late webhook events. It
replays signed event envelopes containing real Stripe test resources through
the running localhost webhook. It refuses live keys and enabled registered
webhook endpoints, changes no Stripe account configuration, and cleans up its
test users and clock customers/subscriptions. It does not complete the hosted
Checkout form; that browser payment flow remains a separate review step.

The commercial return page confirms the checkout's account ownership and payment
state, then waits for webhook-backed Premium access. A success URL alone never
unlocks access or displays a paid-plan confirmation. Repeated checkout requests
for the same account/plan reuse a short-lived Stripe idempotency key.

Stop the frontend with Ctrl+C in its terminal, then run `pnpm commercial:stop`
to stop only this backend while preserving its data. Run `pnpm commercial:setup`
again to resume or apply new local migrations. Never use `--linked`, `--all`,
`--no-backup`, deployment commands, or a hosted database URL for this workflow.

### Development against the hosted project

Use Node.js 24 and the pnpm version in `package.json`.

```sh
pnpm install --frozen-lockfile
# Create .env.local with the variables below.
pnpm dev
```

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Hosted Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase anon key; data access is constrained by RLS |
| `AI_GATEWAY_API_KEY` | Server-only Vercel AI Gateway key with available credit |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key required for scan and Kitchen writes, Stripe webhooks, and the admin page |
| `CHALLENGE_EDITION` | Defaults to `true`, the free launch: billing off, every feature open, 2 AI scans a day. `false` turns on Free/Premium plans |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Optional Stripe billing configuration |
| `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL` | Optional recurring Stripe price IDs |

Never commit `.env.local`, expose the service-role key to the browser, or use `SKIP_ENV_VALIDATION` in production.

## Free launch (billing off)

`CHALLENGE_EDITION=true` (the default, named for the original Congressional App Challenge build) runs the app without paid plans. Signed-in users get unlimited saved dishes, full history, trends, and export, purchase prompts are hidden, and new checkout sessions are refused. AI scans are still limited to `FREE_DAILY_SCANS` a day per account, enforced in Postgres. All free accounts together also share `FREE_SITE_DAILY_SCANS` a day (UTC), which limits the AI bill if someone opens many accounts. A scan is refunded only if the AI call failed before it was charged. Authentication, onboarding, RLS, and admin authorization remain enforced. No subscription rows are modified to grant this access.

To turn on the Free and Premium plans later, set `CHALLENGE_EDITION=false` and redeploy; configure and test Stripe before accepting payments. Signed Stripe webhooks remain enabled; existing paid subscriptions are not canceled by the free launch.

### Billing rollout

Rehearse billing on localhost with the isolated commercial workflow above.
Hosted migrations, Preview deployments, and production rollout require explicit
deployment authorization; the following release checklist is for that later step.
Apply billing migrations to the authorized target and configure its service-role key before deploying.

Configure Managed Payments and an eligible product tax code on the Stripe Premium product. Create the $10 monthly and $70 annual USD prices, enable the Customer Portal, and set the Stripe variables above. Subscribe the HTTPS endpoint `/api/stripe/webhook` to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, and `invoice.payment_failed`. Use the signing secret from that endpoint. Enable Stripe Checkout's single-subscription redirect in the Stripe dashboard.

Before switching production, verify both prices, renewals, a failed-payment recovery, and cancellation through the end of the paid period. Verify the plan badge, the Free limits, and Premium history, Trends, and CSV export with both Free and Premium accounts.

## Release checks

```sh
pnpm lint
pnpm typecheck
pnpm test:release
pnpm build
pnpm check:services
```

The service check reads hosted table schemas and anonymous access only. It does not print credentials or modify records. Passing does not replace signed-in tests or establish that all migrations have been applied.

For an opt-in integration check against the configured database, run `node --env-file=.env.local scripts/check-live.mjs`. It creates two disposable test accounts, exercises the real server actions and account isolation, then removes those accounts and their test records. Add `--ai` to make three billable AI calls using an existing public app screenshot; these check connectivity and structured output, not nutrition accuracy.

## Deployment to Vercel

1. Import this repository as a Next.js project. Use Node 24, pnpm, `pnpm build`, and the default output directory. `vercel.json` disables automatic GitHub deployments; use an explicit deployment or intentionally change that setting.
2. Add required environment variables to Production. Set `CHALLENGE_EDITION=true` explicitly. Stripe variables are unnecessary for the free launch.
3. Verify remote migration status with the Supabase CLI. Preview unapplied changes with `supabase db push --dry-run` before applying them; never reset the hosted database. See `.claude/rules/supabase.md`.
4. Deploy, then set Supabase Auth's Site URL to the stable public HTTPS URL. Add that site's `/auth/callback` to allowed redirect URLs. Verify Google is enabled and its OAuth configuration points to the Supabase callback.
5. Verify email signup behavior. If confirmations are enabled, verify email delivery and the production confirmation destination. The app explains when confirmation is required.
6. Ensure deployment protection allows public access without a Vercel login. Check AI Gateway credit, successful scans, and function logs.
7. Test the public URL with a fresh account: onboarding, two scans, a refused third scan, label reading, manual entry, save/re-log/delete, history, trends, export, settings, signout, and persistence after refresh. Verify cross-account isolation and admin authorization.

## Submission materials

Use a public 1–3 minute video. Show a genuine meal scan and cooking questions, then results, dashboard, Kitchen, labels/manual entry, history, and trends. Explain the intended adult audience, tools, and your technical contribution. Clearly identify any sample history. Disclose AI development assistance accurately in the application, separately from the AI integrated into the app.
