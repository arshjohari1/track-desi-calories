-- Grace period after a failed renewal.
--
-- While Stripe retries a failed renewal (subscription status `past_due`), the
-- subscriber keeps Premium's non-AI features — full history, Trends, CSV export
-- and unlimited Kitchen — until grace_until (renewal invoice + 7 days, written
-- by the Stripe webhook). AI scans, which cost money per call, fall back to the
-- free daily allowance for the whole past_due period. When the retries run out
-- Stripe cancels the subscription and the account becomes Free.

alter table public.profiles
  add column if not exists grace_until timestamptz;

-- Billing columns, now including grace_until, stay writable only by trusted
-- server roles (the webhook uses service_role). Same function as before, with
-- grace_until added to both branches.
create or replace function public.guard_profiles_billing()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.is_premium := false;
    new.stripe_customer_id := null;
    new.stripe_subscription_id := null;
    new.subscription_status := null;
    new.current_period_end := null;
    new.plan := null;
    new.grace_until := null;
  else
    new.is_premium := old.is_premium;
    new.stripe_customer_id := old.stripe_customer_id;
    new.stripe_subscription_id := old.stripe_subscription_id;
    new.subscription_status := old.subscription_status;
    new.current_period_end := old.current_period_end;
    new.plan := old.plan;
    new.grace_until := old.grace_until;
  end if;

  return new;
end;
$$;

-- Scans: unlimited (with the fair-use cooldown) only for a paid-up subscription.
-- A past_due subscriber gets the free daily allowance. Otherwise unchanged from
-- 20261114072336_harden_billing_enforcement.sql.
create or replace function public.reserve_scan(
  p_user_id uuid,
  p_type text,
  p_time_zone text,
  p_image_digest text,
  p_challenge boolean,
  p_free_limit integer,
  p_fair_use_limit integer
) returns table (event_id uuid, retry_after_seconds integer)
language plpgsql
set search_path = ''
as $$
declare
  scan_time timestamptz;
  quota_zone text;
  day_start timestamptz;
  day_end timestamptz;
  used integer;
  last_scan timestamptz;
  premium boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 1));
  scan_time := pg_catalog.clock_timestamp();

  select p.is_premium and p.subscription_status is distinct from 'past_due'
    into premium
    from public.profiles p where p.id = p_user_id;
  if not p_challenge and not coalesce(premium, false) then
    insert into public.scan_quota_timezones (user_id, time_zone)
      values (p_user_id, p_time_zone) on conflict (user_id) do nothing;
    select q.time_zone into quota_zone from public.scan_quota_timezones q where q.user_id = p_user_id;

    day_start := date_trunc('day', scan_time at time zone quota_zone) at time zone quota_zone;
    day_end := (date_trunc('day', scan_time at time zone quota_zone) + interval '1 day') at time zone quota_zone;
    select count(*) into used from public.scan_events s
      where s.user_id = p_user_id and s.created_at >= day_start and s.created_at < day_end;
    if used >= p_free_limit then
      return query select null::uuid, 0;
      return;
    end if;
  elsif not p_challenge then
    select count(*), max(s.created_at) into used, last_scan from public.scan_events s
      where s.user_id = p_user_id and s.created_at >= scan_time - interval '720 hours';
    if used >= p_fair_use_limit and last_scan > scan_time - interval '15 minutes' then
      return query select null::uuid,
        ceil(extract(epoch from last_scan + interval '15 minutes' - scan_time))::integer;
      return;
    end if;
  end if;

  return query insert into public.scan_events (user_id, type, created_at, image_digest)
    values (p_user_id, p_type, scan_time, p_image_digest)
    returning id, 0;
end;
$$;

-- Kitchen: unlimited for Premium, including a past_due subscriber still inside
-- the grace period. Otherwise unchanged.
create or replace function public.save_kitchen_dish(
  p_user_id uuid, p_dish jsonb, p_challenge boolean, p_free_limit integer
) returns boolean
language plpgsql
set search_path = ''
as $$
declare
  dish public.kitchen_dishes;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 2));
  if not p_challenge
    and not exists (
      select 1 from public.profiles p
      where p.id = p_user_id
        and p.is_premium
        and (p.subscription_status is distinct from 'past_due'
             or p.grace_until > pg_catalog.now())
    )
    and (select count(*) from public.kitchen_dishes k where k.user_id = p_user_id) >= p_free_limit
  then
    return false;
  end if;

  dish := jsonb_populate_record(null::public.kitchen_dishes, p_dish);
  insert into public.kitchen_dishes (
    user_id, name, source, cuisine, is_south_asian, thumb_url, serving_summary,
    calories, protein, carbs, fat, fiber, sugar, confidence, prep_answers, assumptions, tip
  ) values (
    p_user_id, dish.name, dish.source, dish.cuisine, dish.is_south_asian, dish.thumb_url,
    dish.serving_summary, dish.calories, dish.protein, dish.carbs, dish.fat, dish.fiber,
    dish.sugar, dish.confidence, dish.prep_answers, dish.assumptions, dish.tip
  );
  return true;
end;
$$;
