-- Per-day meal counts and calorie totals for the dashboard's day picker.
--
-- The picker used to download the newest 500 meal rows and group them in the
-- app, so heavy loggers silently lost older days from the list (about three
-- months at five meals a day). Grouping here returns one small row per logged
-- day however long the history is.
--
-- Days are calendar days in the caller's IANA time zone (the app validates the
-- zone before calling). SECURITY INVOKER plus the auth.uid() filter means it
-- only ever reads the caller's own meals, and meals' RLS still applies.
-- `p_since` keeps the free plan's history window.

create or replace function public.meal_day_summaries(
  p_time_zone text,
  p_since timestamptz default null
)
returns table (day date, meal_count integer, total_calories numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (m.eaten_at at time zone p_time_zone)::date as day,
    count(*)::integer as meal_count,
    coalesce(sum(m.calories), 0) as total_calories
  from public.meals as m
  where m.user_id = (select auth.uid())
    and (p_since is null or m.eaten_at >= p_since)
  group by 1
  order by 1 desc;
$$;

-- Only signed-in users call it. meals_user_eaten_at_idx (user_id, eaten_at
-- desc) already serves the filter, so no new index is needed.
revoke all on function public.meal_day_summaries(text, timestamptz)
  from public, anon;
grant execute on function public.meal_day_summaries(text, timestamptz)
  to authenticated;
