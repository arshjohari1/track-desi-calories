-- Serialize Premium checkout so a user can never hold two payable Checkout
-- sessions, and therefore can never complete two subscriptions.
--
-- The checkout route claims a short lease per user before it talks to Stripe.
-- Under that lease it closes any earlier open session, refuses if Stripe already
-- has a live subscription, then creates exactly one session and records it here.
-- A request whose lease was taken over cannot record its session, so the route
-- expires that session before its URL ever reaches a browser.
--
-- Server-only: the service_role reads and writes this table through the RPCs.
-- RLS is enabled with no user-facing policies, so the Data API exposes nothing.

create table if not exists public.billing_checkouts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  lease_token uuid,
  lease_until timestamptz,
  session_id text,
  plan text check (plan in ('monthly', 'annual')),
  updated_at timestamptz not null default now()
);

alter table public.billing_checkouts enable row level security;
revoke all on public.billing_checkouts from public, anon, authenticated;
grant select, insert, update on public.billing_checkouts to service_role;

-- Claim the user's checkout lease. Returns the previously recorded session so
-- the caller can reuse or expire it; returns no row while another request holds
-- an unexpired lease.
create or replace function public.claim_checkout_lease(
  p_user_id uuid,
  p_token uuid,
  p_seconds integer
) returns table (session_id text, plan text)
language sql
set search_path = ''
as $$
  insert into public.billing_checkouts as b (user_id, lease_token, lease_until, updated_at)
  values (
    p_user_id,
    p_token,
    pg_catalog.clock_timestamp() + pg_catalog.make_interval(secs => p_seconds),
    pg_catalog.clock_timestamp()
  )
  on conflict (user_id) do update
    set lease_token = excluded.lease_token,
        lease_until = excluded.lease_until,
        updated_at = excluded.updated_at
    where b.lease_until is null or b.lease_until < pg_catalog.clock_timestamp()
  returning b.session_id, b.plan;
$$;

-- Release the lease, recording the session the caller created (or keeping the
-- previous one when p_session_id is null). Succeeds only for the lease holder;
-- false means another request took over and the caller's session must not be used.
create or replace function public.finish_checkout_lease(
  p_user_id uuid,
  p_token uuid,
  p_session_id text,
  p_plan text
) returns boolean
language sql
set search_path = ''
as $$
  with released as (
    update public.billing_checkouts
    set session_id = coalesce(p_session_id, session_id),
        plan = case when p_session_id is null then plan else p_plan end,
        lease_token = null,
        lease_until = null,
        updated_at = pg_catalog.clock_timestamp()
    where user_id = p_user_id and lease_token = p_token
    returning 1
  )
  select exists (select 1 from released);
$$;

revoke all on function public.claim_checkout_lease(uuid, uuid, integer)
  from public, anon, authenticated;
revoke all on function public.finish_checkout_lease(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.claim_checkout_lease(uuid, uuid, integer) to service_role;
grant execute on function public.finish_checkout_lease(uuid, uuid, text, text) to service_role;
