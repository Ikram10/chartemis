-- 0001: sign-in allowlist.
--
-- Chartemis is Google sign-in + allowlist (docs/master-plan.md §1).
--
-- Exception to "every table has user_id": the allowlist is read before a user exists,
-- so it is keyed by email. RLS is on; a signed-in user can read only their own row;
-- nobody can write through the API (rows are managed in the SQL editor).

create table public.allowlist (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);

comment on table public.allowlist is 'Emails allowed to sign in. Managed by hand in the SQL editor.';

alter table public.allowlist enable row level security;

-- Table privileges. This project has "Automatically expose new tables" off, so nothing is
-- granted by default: grant only what is needed.
--   authenticated: read (RLS below narrows it to the user's own row)
--   anon:          nothing
--   writes:        nobody through the API; rows are added in the SQL editor
revoke all on table public.allowlist from anon, authenticated;
grant select on table public.allowlist to authenticated;

create policy "Users can read their own allowlist row"
  on public.allowlist
  for select
  to authenticated
  using (email = lower((select auth.jwt() ->> 'email')));

-- Sign-up gate, run by Supabase Auth before a user row is created
-- (Authentication > Hooks > Before User Created). Without it, any Google account could
-- create a user and write its own rows once tables use `user_id = auth.uid()`.
create function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  signup_email text := lower(event -> 'user' ->> 'email');
begin
  if signup_email is not null
     and exists (select 1 from public.allowlist a where a.email = signup_email) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error',
    jsonb_build_object('http_code', 403, 'message', 'This account does not have access to Chartemis.')
  );
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_before_user_created(jsonb) from authenticated, anon, public;
