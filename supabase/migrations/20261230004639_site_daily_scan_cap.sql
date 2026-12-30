-- Cap free AI scans per day across the whole site.
--
-- The per-account limit doesn't stop someone from opening many accounts, and
-- every scan costs money. This counts free scans per UTC day in one row that
-- isn't tied to any user, so deleting an account never gives scans back.
-- Paid-up Premium scans are neither counted nor blocked.
--
-- Server-only: RLS is enabled with no user-facing policies, so the Data API
-- exposes nothing, and only service_role may call the functions.

create table if not exists public.free_scan_days (
  day date primary key,
  scans integer not null default 0 check (scans >= 0)
);

alter table public.free_scan_days enable row level security;
revoke all on public.free_scan_days from public, anon, authenticated;
grant select, insert, update on public.free_scan_days to service_role;

-- The day a scan was counted against, so a refund returns it to the right day.
-- Null means it wasn't counted (Premium, or recorded before this cap existed).
alter table public.scan_events
  add column if not exists free_scan_day date;

-- reserve_scan plus the site-wide cap, in one transaction. site_full is true
-- when the account still had scans left but the site did not.
create or replace function public.reserve_scan_with_site_cap(
  p_user_id uuid,
  p_type text,
  p_time_zone text,
  p_image_digest text,
  p_free_limit integer,
  p_fair_use_limit integer,
  p_site_limit integer
) returns table (event_id uuid, retry_after_seconds integer, site_full boolean)
language plpgsql
set search_path = ''
as $$
declare
  reserved_id uuid;
  wait_seconds integer;
  premium boolean;
  today date := (pg_catalog.clock_timestamp() at time zone 'UTC')::date;
begin
  select r.event_id, r.retry_after_seconds into reserved_id, wait_seconds
    from public.reserve_scan(
      p_user_id, p_type, p_time_zone, p_image_digest, false,
      p_free_limit, p_fair_use_limit
    ) r;
  if reserved_id is null then
    return query select null::uuid, wait_seconds, false;
    return;
  end if;

  -- Same rule as reserve_scan: a past_due subscriber scans on the free allowance.
  select p.is_premium and p.subscription_status is distinct from 'past_due'
    into premium
    from public.profiles p where p.id = p_user_id;
  if coalesce(premium, false) then
    return query select reserved_id, 0, false;
    return;
  end if;

  insert into public.free_scan_days (day) values (today) on conflict (day) do nothing;
  -- The row lock makes concurrent scans count one at a time.
  update public.free_scan_days d
    set scans = d.scans + 1
    where d.day = today and d.scans < p_site_limit;
  if not found then
    delete from public.scan_events s where s.id = reserved_id;
    return query select null::uuid, 0, true;
    return;
  end if;

  update public.scan_events s set free_scan_day = today where s.id = reserved_id;
  return query select reserved_id, 0, false;
end;
$$;
revoke all on function public.reserve_scan_with_site_cap(uuid, text, text, text, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.reserve_scan_with_site_cap(uuid, text, text, text, integer, integer, integer)
  to service_role;

-- Give back a scan whose AI call was never charged, on both counts. Deleting
-- the event is what claims the refund, so a repeat call changes nothing.
create or replace function public.refund_scan(p_event_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  counted_day date;
begin
  delete from public.scan_events s where s.id = p_event_id
    returning s.free_scan_day into counted_day;
  if counted_day is not null then
    update public.free_scan_days d
      set scans = greatest(d.scans - 1, 0)
      where d.day = counted_day;
  end if;
end;
$$;
revoke all on function public.refund_scan(uuid) from public, anon, authenticated;
grant execute on function public.refund_scan(uuid) to service_role;
