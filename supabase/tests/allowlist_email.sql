-- Checks for migrations 0002 and 0003. A single SELECT that changes nothing: one row per check, and
-- `passed` must be true on every row. Run against the linked project:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/allowlist_email.sql
-- It cannot use --read-only: that mode connects as supabase_read_only_user, which (correctly)
-- may not call the functions under test.
-- Keep the cases in step with apps/web/src/lib/auth/email.test.ts.

select check_name, passed
from (values
  -- normalise_email
  ('googlemail is gmail, lower case', public.normalise_email('Name@GoogleMail.com') = 'name@gmail.com'),
  ('trimmed and lower case', public.normalise_email('  NAME@Gmail.com ') = 'name@gmail.com'),
  ('other domains unchanged', public.normalise_email('name@example.com') = 'name@example.com'),
  ('only the exact domain', public.normalise_email('name@mail.googlemail.com') = 'name@mail.googlemail.com'),
  ('local part untouched', public.normalise_email('googlemail.com@example.com') = 'googlemail.com@example.com'),
  ('dots are kept', public.normalise_email('first.last@gmail.com') = 'first.last@gmail.com'),
  ('null stays null', public.normalise_email(null) is null),
  ('two @ signs are not rewritten',
    public.normalise_email('a@googlemail.com@other.example') = 'a@googlemail.com@other.example'),
  ('empty name is not rewritten', public.normalise_email('@googlemail.com') = '@googlemail.com'),
  ('tabs and line breaks are trimmed', public.normalise_email(E'\tname@googlemail.com\n') = 'name@gmail.com'),
  ('non-breaking space is trimmed', public.normalise_email('name@gmail.com' || chr(160)) = 'name@gmail.com'),
  ('no @ is unchanged', public.normalise_email('Not-An-Email') = 'not-an-email'),
  ('empty stays empty', public.normalise_email('') = ''),

  -- sign-up hook: refuses unknown and missing emails
  ('unknown email refused',
    (public.hook_before_user_created('{"user":{"email":"not-on-the-list@example.invalid"}}'::jsonb)
      -> 'error' ->> 'http_code') = '403'),
  ('empty email refused',
    (public.hook_before_user_created('{"user":{"email":""}}'::jsonb) -> 'error' ->> 'http_code') = '403'),
  ('two-@ email refused',
    (public.hook_before_user_created(
      jsonb_build_object('user', jsonb_build_object('email',
        (select min(a.email) from public.allowlist a) || '@other.example'))) -> 'error' ->> 'http_code') = '403'),
  ('every allowlist row is one well-formed address', not exists (
    select 1 from public.allowlist a where a.email !~ '^[^@[:space:]]+@[^@[:space:]]+$'
  )),
  ('email shape constraint exists', exists (
    select 1 from pg_constraint where conname = 'allowlist_email_shape' and conrelid = 'public.allowlist'::regclass
  )),
  ('missing email refused',
    (public.hook_before_user_created('{"user":{}}'::jsonb) -> 'error' ->> 'http_code') = '403'),

  -- sign-up hook: every allowlisted mailbox is accepted in either spelling and any case
  ('allowlisted mailbox accepted in every spelling', not exists (
    select 1
    from public.allowlist a
    cross join lateral (values
      (a.email),
      (upper(a.email)),
      (replace(a.email, '@gmail.com', '@googlemail.com')),
      (replace(a.email, '@googlemail.com', '@gmail.com'))
    ) as spelling(email)
    where public.hook_before_user_created(jsonb_build_object('user', jsonb_build_object('email', spelling.email)))
          <> '{}'::jsonb
  )),

  -- privileges
  ('policy role can normalise', has_function_privilege('authenticated', 'public.normalise_email(text)', 'execute')),
  ('anon cannot normalise', not has_function_privilege('anon', 'public.normalise_email(text)', 'execute')),
  ('auth service can run hook',
    has_function_privilege('supabase_auth_admin', 'public.hook_before_user_created(jsonb)', 'execute')),
  ('users cannot run hook',
    not has_function_privilege('authenticated', 'public.hook_before_user_created(jsonb)', 'execute')),
  ('anon cannot run hook', not has_function_privilege('anon', 'public.hook_before_user_created(jsonb)', 'execute')),
  ('hook runs with owner rights', (
    select prosecdef from pg_proc where oid = 'public.hook_before_user_created(jsonb)'::regprocedure
  )),
  ('users can read (RLS narrows)', has_table_privilege('authenticated', 'public.allowlist', 'select')),
  ('users cannot insert', not has_table_privilege('authenticated', 'public.allowlist', 'insert')),
  ('users cannot update', not has_table_privilege('authenticated', 'public.allowlist', 'update')),
  ('users cannot delete', not has_table_privilege('authenticated', 'public.allowlist', 'delete')),
  ('anon cannot read', not has_table_privilege('anon', 'public.allowlist', 'select')),
  ('RLS is on', (select relrowsecurity from pg_class where oid = 'public.allowlist'::regclass)),
  ('exactly one policy on allowlist', (
    select count(*) = 1 from pg_policies where schemaname = 'public' and tablename = 'allowlist'
  ))
) as checks(check_name, passed)
order by passed, check_name;
