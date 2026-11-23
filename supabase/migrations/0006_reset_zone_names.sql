-- 0006: a daily reset zone must be a real Area/Location name, or UTC.
--
-- pg_timezone_names also lists names the app's Intl time zones refuse, such as posix/Europe/Prague,
-- right/Europe/Prague and Factory (rules audit, 23 Nov 2026, checked on staging). A saved name like
-- that would break the account's trading-day maths. Keep this pattern in step with
-- isValidTimeZone in packages/core/src/accounts/limits.ts.

create or replace function public.check_reset_zone()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.daily_reset_tz is not null
     and (
       new.daily_reset_tz !~ '^(UTC|(Africa|America|Antarctica|Asia|Atlantic|Australia|Europe|Indian|Pacific)/[A-Za-z0-9_+-]+(/[A-Za-z0-9_+-]+)*)$'
       or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.daily_reset_tz)
     ) then
    raise exception 'Unknown time zone' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_reset_zone() from public, anon, authenticated;
