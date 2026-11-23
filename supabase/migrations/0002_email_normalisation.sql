-- 0002: compare allowlist emails as mailboxes, not as raw text.
--
-- Google reports some accounts as name@googlemail.com and others as name@gmail.com; both are
-- the same mailbox. Emails are also compared in lower case with surrounding spaces removed.
-- The same rule lives in apps/web/src/lib/auth/email.ts and must stay in step with it.

create function public.normalise_email(email text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select case
    when split_part(e, '@', 2) = 'googlemail.com' then split_part(e, '@', 1) || '@gmail.com'
    else e
  end
  from (select lower(btrim(email)) as e) as cleaned
$$;

comment on function public.normalise_email(text) is
  'Lower case, trimmed, googlemail.com treated as gmail.com. Used by the allowlist policy and sign-up hook.';

-- The RLS policy runs as the signed-in user, so `authenticated` must be able to call it.
revoke execute on function public.normalise_email(text) from public, anon;
grant execute on function public.normalise_email(text) to authenticated;

-- A signed-in user still sees only their own row; "own" now means "same mailbox".
drop policy "Users can read their own allowlist row" on public.allowlist;

create policy "Users can read their own allowlist row"
  on public.allowlist
  for select
  to authenticated
  using (public.normalise_email(email) = public.normalise_email((select auth.jwt() ->> 'email')));

-- Sign-up gate with the same comparison. Same name, arguments and grants as in 0001.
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
