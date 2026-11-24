-- Let a user set their own daily calorie goal instead of the recommended one.
--
-- daily_calorie_target keeps holding the goal the app uses either way. This
-- flag records that the user typed it themselves, so saving profile changes
-- (weight, activity...) no longer overwrites it with the recalculated
-- recommendation. Turning the flag off goes back to the recommendation.
--
-- It's the user's own preference, so the existing "Users can update their own
-- profile" RLS policy covers it; no billing guard applies. No new policies or
-- indexes are needed: the column is only read and written by the row owner
-- through the primary key.

alter table public.profiles
  add column if not exists calorie_goal_custom boolean not null default false;
