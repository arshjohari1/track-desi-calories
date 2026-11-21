-- Fresh projects revoke implicit Data API grants. Billing reservations and
-- Stripe reconciliation need these explicit server-role privileges. Existing
-- authenticated policies and billing-column guards remain in force.
alter table public.profiles enable row level security;
alter table public.meals enable row level security;
grant select, update on public.profiles to service_role;
grant select on public.meals to service_role;
