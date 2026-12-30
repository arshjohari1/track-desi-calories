import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    AI_GATEWAY_API_KEY: z.string().min(1),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
    // "true" = free launch: billing is off, every feature is open, and AI scans
    // are capped at FREE_DAILY_SCANS. Set false to turn on Free/Premium plans.
    // (Named for the Congressional App Challenge build it was added for.)
    CHALLENGE_EDITION: z.enum(["true", "false"]).default("true"),
    // Stripe billing. All optional so the app runs before billing is wired up —
    // the checkout/webhook routes report "not configured" until these are set.
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    STRIPE_PRICE_MONTHLY: z.string().optional(),
    STRIPE_PRICE_ANNUAL: z.string().optional(),
    // The Premium product. Plans are matched by product + billing interval, so
    // replaced or grandfathered prices keep working. Price ids are a fallback.
    STRIPE_PREMIUM_PRODUCT: z.string().optional(),
    // The public origin, e.g. https://trackdesicalories.com, for absolute URLs
    // in link previews and the sitemap. On Vercel it falls back to the
    // production domain Vercel provides automatically.
    SITE_URL: z.string().url().optional(),
    VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
  },
  client: {
    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  },
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    AI_GATEWAY_API_KEY: process.env.AI_GATEWAY_API_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    CHALLENGE_EDITION: process.env.CHALLENGE_EDITION,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    STRIPE_PRICE_MONTHLY: process.env.STRIPE_PRICE_MONTHLY,
    STRIPE_PRICE_ANNUAL: process.env.STRIPE_PRICE_ANNUAL,
    STRIPE_PREMIUM_PRODUCT: process.env.STRIPE_PREMIUM_PRODUCT,
    SITE_URL: process.env.SITE_URL,
    VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  },
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
