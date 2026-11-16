-- 0003: tighten the email comparison from 0002 so the database is never looser than the app
-- (apps/web/src/lib/auth/email.ts). Found by the rules audit on 16 Nov 2026.
--
--   1. googlemail.com is rewritten only for an address with exactly one "@".
--      Before, 'a@googlemail.com@other.example' normalised to 'a@gmail.com'.
--   2. Tabs, line breaks and non-breaking spaces are trimmed as well as plain spaces.
--   3. An allowlist row must look like one address: something@something, no spaces.
--   4. The sign-up hook refuses an empty email outright.

create or replace function public.normalise_email(email text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select case
    when e ~ '^[^@]+@googlemail\.com$' then split_part(e, '@', 1) || '@gmail.com'
    else e
  end
  from (select lower(btrim(email, E' \t\n\r\f\v' || chr(160))) as e) as cleaned
$$;

alter table public.allowlist
  add constraint allowlist_email_shape check (email ~ '^[^@[:space:]]+@[^@[:space:]]+$');

create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  signup_email text := public.normalise_email(event -> 'user' ->> 'email');
begin
  if signup_email is not null
     and signup_email <> ''
     and exists (
       select 1 from public.allowlist a where public.normalise_email(a.email) = signup_email
     ) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error',
    jsonb_build_object('http_code', 403, 'message', 'This account does not have access to Chartemis.')
  );
end;
$$;
