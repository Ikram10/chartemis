-- Checks for migration 0026 (which recaps you have opened). One DO block: it creates two throwaway
-- users, runs every check, then ALWAYS raises an exception, so Postgres rolls everything back.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/recaps_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/London')::date;
  -- The Monday of the week before last, and the 1st of last month: both due today.
  last_week date := (date_trunc('week', today::timestamp) - interval '14 days')::date;
  this_week date := date_trunc('week', today::timestamp)::date;
  last_month date := (date_trunc('month', today::timestamp) - interval '1 month')::date;
  this_month date := date_trunc('month', today::timestamp)::date;
  first_at timestamptz;
  n integer;
  ok boolean;
  tc record;
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');
  insert into public.trading_settings (user_id, time_zone) values (a, 'Europe/London');

  -- Catalog: RLS on, select only, the one RPC a definer for signed-in users only.
  if not (select c.relrowsecurity from pg_class c join pg_namespace ns on ns.oid = c.relnamespace where ns.nspname = 'public' and c.relname = 'recap_views') then
    raise exception 'FAILED: recap_views is missing or has RLS off';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'recap_views' and (cmd <> 'SELECT' or roles <> '{authenticated}')) then
    raise exception 'FAILED: recap_views has a write policy, or a policy for another role';
  end if;
  if has_table_privilege('authenticated', 'public.recap_views', 'insert') or has_table_privilege('authenticated', 'public.recap_views', 'update')
    or has_table_privilege('authenticated', 'public.recap_views', 'delete') or has_table_privilege('anon', 'public.recap_views', 'select') then
    raise exception 'FAILED: recap_views can be written by users, or read by anon';
  end if;
  if (select count(*) from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
      where ns.nspname = 'public' and pr.proname = 'mark_recap_viewed'
        and has_function_privilege('authenticated', pr.oid, 'execute') and not has_function_privilege('anon', pr.oid, 'execute')
        and pr.prosecdef and pr.proconfig @> array['search_path=""']) <> 1 then
    raise exception 'FAILED: mark_recap_viewed is not a definer function open to signed-in users only';
  end if;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- No direct writes.
  ok := false;
  begin
    insert into public.recap_views (user_id, kind, period_start) values (a, 'weekly', last_week);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a recap view was written directly'; end if;

  -- Marking a due recap; a second call keeps the first time and adds no row.
  perform public.mark_recap_viewed('weekly', last_week);
  perform public.mark_recap_viewed('monthly', last_month);
  select viewed_at into first_at from public.recap_views where user_id = a and kind = 'weekly' and period_start = last_week;
  if first_at is null then raise exception 'FAILED: a due weekly recap was not marked'; end if;
  perform public.mark_recap_viewed('weekly', last_week);
  select count(*) into n from public.recap_views where user_id = a;
  if n <> 2 or (select viewed_at from public.recap_views where user_id = a and kind = 'weekly' and period_start = last_week) is distinct from first_at then
    raise exception 'FAILED: marking again added a row or moved the viewed time (% rows)', n;
  end if;

  -- The boundary: the week that ended last Friday is due today (its Monday + 7), as is last month (due on the 1st).
  perform public.mark_recap_viewed('weekly', this_week - 7);
  perform public.mark_recap_viewed('monthly', last_month);
  if not exists (select 1 from public.recap_views where user_id = a and kind = 'weekly' and period_start = this_week - 7) then
    raise exception 'FAILED: the week due today was refused';
  end if;

  -- Refusals.
  for tc in
    select * from (values
      ('not a Monday', 'weekly', last_week + 1, 'A weekly recap starts on a Monday.'),
      ('not the 1st', 'monthly', last_month + 1, 'A monthly recap starts on the 1st.'),
      ('this week', 'weekly', this_week, 'This recap isn''t due yet.'),
      ('this month', 'monthly', this_month, 'This recap isn''t due yet.')
    ) v(label, kind, start, want)
  loop
    ok := false;
    begin
      perform public.mark_recap_viewed(tc.kind, tc.start);
    exception when check_violation then
      if sqlerrm = tc.want then ok := true; else raise exception 'FAILED: % gave "%"', tc.label, sqlerrm; end if;
    end;
    if not ok then raise exception 'FAILED: % was accepted', tc.label; end if;
  end loop;
  for tc in select * from (values ('daily', last_week::text), (null, last_week::text), ('weekly', null), ('weekly', '-infinity'), ('monthly', 'infinity'), ('weekly', '1999-12-27'), ('monthly', '1999-12-01')) v(kind, start) loop
    ok := false;
    begin
      perform public.mark_recap_viewed(tc.kind, tc.start::date);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: a bad payload (%, %) was accepted', tc.kind, tc.start; end if;
  end loop;

  -- The second user sees none of A's views, and marks their own (no settings yet: UTC).
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recap_views;
  if n <> 0 then raise exception 'FAILED: user B can see % of A''s recap views', n; end if;
  perform public.mark_recap_viewed('weekly', last_week);
  select count(*) into n from public.recap_views;
  if n <> 1 then raise exception 'FAILED: user B''s own view was not kept apart (% rows)', n; end if;

  -- Signed out: refused.
  perform set_config('request.jwt.claims', '', true);
  ok := false;
  begin
    perform public.mark_recap_viewed('weekly', last_week);
  exception when others then ok := true; end;
  if not ok then raise exception 'FAILED: a signed-out call marked a recap'; end if;

  -- Anon reads nothing.
  perform set_config('role', 'anon', true);
  ok := false;
  begin
    select count(*) into n from public.recap_views;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could read recap views'; end if;

  -- Removing a user takes their views with them.
  perform set_config('role', 'postgres', true);
  delete from auth.users where id in (a, b);
  if exists (select 1 from public.recap_views where user_id in (a, b)) then
    raise exception 'FAILED: a recap view survived its user';
  end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
