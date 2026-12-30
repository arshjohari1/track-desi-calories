-- Show a pending plan switch (e.g. yearly -> monthly at the end of the paid
-- year) in the app's billing tab.
--
-- The Stripe Billing Portal schedules a downgrade with a subscription schedule
-- instead of changing the subscription immediately. The webhook reads that
-- schedule and records the upcoming plan and when it starts; both are cleared
-- when the switch happens or is withdrawn. Like the other billing columns, they
-- are written only by the service_role and pinned against user writes.

alter table public.profiles
  add column if not exists scheduled_plan text
    check (scheduled_plan in ('monthly', 'annual')),
  add column if not exists scheduled_change_at timestamptz;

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
    new.scheduled_plan := null;
    new.scheduled_change_at := null;
  else
    new.is_premium := old.is_premium;
    new.stripe_customer_id := old.stripe_customer_id;
    new.stripe_subscription_id := old.stripe_subscription_id;
    new.subscription_status := old.subscription_status;
    new.current_period_end := old.current_period_end;
    new.plan := old.plan;
    new.grace_until := old.grace_until;
    new.scheduled_plan := old.scheduled_plan;
    new.scheduled_change_at := old.scheduled_change_at;
  end if;

  return new;
end;
$$;
