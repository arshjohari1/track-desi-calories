-- Cap photos stored in database rows at 100 KB (base64 data URL length).
--
-- Meal and Kitchen photos are 320px browser-made thumbnails (~15-30 KB; even
-- worst-case images stay near 80 KB), so the app never reaches this limit. The
-- Data API, however, accepts any text from a signed-in user, so without a cap
-- one account could write multi-megabyte "photos" and fill the shared database.
-- The app enforces the same number in src/lib/image-limits.ts.
--
-- A trigger is used instead of a CHECK constraint so that only a photo being
-- written or changed is checked. Older rows saved before thumbnails existed
-- (~250 KB) stay valid, and unrelated updates to them (a Kitchen times_logged
-- bump, an edit) keep working. The app drops oversized photos when copying one
-- (re-logging a dish, saving a meal to the Kitchen).
--
-- ROLLOUT: apply in the contract phase, after the commercial build is live.
-- The Challenge build copies a dish's photo verbatim on re-log, so an old
-- oversized Kitchen photo would make that re-log fail if this ran earlier.

create or replace function public.limit_stored_image_size()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  image text;
  previous text;
begin
  if tg_table_name = 'meals' then
    image := new.image_url;
    previous := case when tg_op = 'UPDATE' then old.image_url end;
  else
    image := new.thumb_url;
    previous := case when tg_op = 'UPDATE' then old.thumb_url end;
  end if;

  if image is not null
    and image is distinct from previous
    and pg_catalog.octet_length(image) > 100000
  then
    raise exception 'Stored photos are limited to 100 KB.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists meals_limit_image_size on public.meals;
create trigger meals_limit_image_size
  before insert or update of image_url on public.meals
  for each row execute function public.limit_stored_image_size();

drop trigger if exists kitchen_dishes_limit_image_size on public.kitchen_dishes;
create trigger kitchen_dishes_limit_image_size
  before insert or update of thumb_url on public.kitchen_dishes
  for each row execute function public.limit_stored_image_size();
