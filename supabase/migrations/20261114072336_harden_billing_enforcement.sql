-- Reserve scan quota and Kitchen slots in Postgres, using server-only writes.
create table public.scan_quota_timezones (
  user_id uuid primary key references auth.users (id) on delete cascade,
  time_zone text not null
);
alter table public.scan_quota_timezones enable row level security;
revoke all on public.scan_quota_timezones from public, anon, authenticated;
grant select on public.scan_quota_timezones to authenticated;
grant select, insert on public.scan_quota_timezones to service_role;
create policy "Users can view their own scan timezone"
  on public.scan_quota_timezones for select to authenticated
  using ((select auth.uid()) = user_id);

alter table public.scan_events
  add column image_digest text,
  add column analysis_ready boolean not null default false,
  add column estimate_attempts integer not null default 0,
  add column estimate_started_at timestamptz;

drop policy "Users can insert their own scan events" on public.scan_events;
revoke insert, update, delete on public.scan_events from public, anon, authenticated;
grant select, insert, update, delete on public.scan_events to service_role;

create function public.reserve_scan(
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

  select p.is_premium into premium from public.profiles p where p.id = p_user_id;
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
revoke all on function public.reserve_scan(uuid, text, text, text, boolean, integer, integer)
  from public, anon, authenticated;
grant execute on function public.reserve_scan(uuid, text, text, text, boolean, integer, integer)
  to service_role;

-- Keep a scan reusable for adjusting answers, with a finite number of AI calls
-- and one estimate in flight at a time. The attempt number identifies the lease.
create function public.begin_scan_estimate(p_user_id uuid, p_scan_id uuid, p_image_digest text)
returns integer
language sql
set search_path = ''
as $$
  update public.scan_events
  set estimate_attempts = estimate_attempts + 1,
      estimate_started_at = statement_timestamp()
  where id = p_scan_id
    and user_id = p_user_id
    and type = 'meal'
    and analysis_ready
    and image_digest = p_image_digest
    and created_at > statement_timestamp() - interval '2 hours'
    and estimate_attempts < 4
    and (estimate_started_at is null or estimate_started_at < statement_timestamp() - interval '75 seconds')
  returning estimate_attempts;
$$;
revoke all on function public.begin_scan_estimate(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.begin_scan_estimate(uuid, uuid, text) to service_role;

drop policy "Users can insert their own kitchen dishes" on public.kitchen_dishes;
revoke insert on public.kitchen_dishes from public, anon, authenticated;
grant select, insert on public.kitchen_dishes to service_role;

create function public.save_kitchen_dish(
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
    and not exists (select 1 from public.profiles p where p.id = p_user_id and p.is_premium)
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
revoke all on function public.save_kitchen_dish(uuid, jsonb, boolean, integer)
  from public, anon, authenticated;
grant execute on function public.save_kitchen_dish(uuid, jsonb, boolean, integer) to service_role;

create index meals_user_eaten_id_idx on public.meals (user_id, eaten_at desc, id desc);

-- Compare-and-swap for subscription reconciliation when events arrive together.
alter table public.profiles
  add column billing_revision integer not null default 0,
  add column cancel_at_period_end boolean not null default false;
create function public.guard_billing_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.billing_revision := 0;
      new.cancel_at_period_end := false;
    else
      new.billing_revision := old.billing_revision;
      new.cancel_at_period_end := old.cancel_at_period_end;
    end if;
  end if;
  return new;
end;
$$;
create trigger profiles_guard_billing_revision before insert or update on public.profiles
  for each row execute function public.guard_billing_revision();
