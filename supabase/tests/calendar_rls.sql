-- Checks for migration 0023 (the shared economic calendar). One DO block: it creates a throwaway
-- user, runs every check, then ALWAYS raises an exception, so Postgres rolls everything back.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/calendar_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.

do $test$
declare
  u uuid := gen_random_uuid();
  soon text := to_char((now() + interval '3 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  later text := to_char((now() + interval '10 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  past text := to_char((now() - interval '2 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  ev jsonb;
  n integer;
  ok boolean;
  msg text;
begin
  insert into auth.users (id, email) values (u, 'calendar-check-' || u || '@example.invalid');

  -- Catalog: RLS on, one select policy, no user writes, anon and the writer can't touch the table.
  if not (select c.relrowsecurity from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
          where ns.nspname = 'public' and c.relname = 'economic_events') then
    raise exception 'FAILED: economic_events is missing or has RLS off';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'economic_events' and (cmd <> 'SELECT' or roles <> '{authenticated}')) then
    raise exception 'FAILED: economic_events has a policy other than select for signed-in users';
  end if;
  if has_table_privilege('authenticated', 'public.economic_events', 'insert') or has_table_privilege('authenticated', 'public.economic_events', 'update')
    or has_table_privilege('authenticated', 'public.economic_events', 'delete') or has_table_privilege('anon', 'public.economic_events', 'select')
    or has_table_privilege('calendar_writer', 'public.economic_events', 'select') or has_table_privilege('calendar_writer', 'public.economic_events', 'insert')
    or has_table_privilege('calendar_writer', 'public.economic_events', 'delete') then
    raise exception 'FAILED: economic_events can be written by users, or touched by anon or the writer';
  end if;
  if has_function_privilege('authenticated', 'public.replace_economic_events(text, jsonb)', 'execute')
    or has_function_privilege('anon', 'public.replace_economic_events(text, jsonb)', 'execute')
    or not has_function_privilege('calendar_writer', 'public.replace_economic_events(text, jsonb)', 'execute') then
    raise exception 'FAILED: replace_economic_events is open to users or closed to the writer';
  end if;
  if (select rolcanlogin from pg_roles where rolname = 'calendar_writer') is null then
    raise exception 'FAILED: calendar_writer role is missing';
  end if;

  -- The writer replaces one source's future events.
  perform set_config('role', 'calendar_writer', true);
  ev := jsonb_build_array(
    jsonb_build_object('source_id', 'cpi', 'title', 'Consumer Price Index', 'currency', 'USD', 'at', soon, 'time_basis', 'published'),
    jsonb_build_object('source_id', 'nfp', 'title', 'Non-farm payrolls (Employment Situation)', 'currency', 'USD', 'at', later, 'time_basis', 'published'),
    jsonb_build_object('source_id', 'old', 'title', 'Past release', 'currency', 'USD', 'at', past, 'time_basis', 'published'),
    jsonb_build_object('source_id', 'cpi', 'title', 'Consumer Price Index', 'currency', 'USD', 'at', soon, 'time_basis', 'published'));
  n := public.replace_economic_events('bls', ev);
  if n <> 2 then raise exception 'FAILED: expected 2 future BLS events, got %', n; end if;
  n := public.replace_economic_events('ecb', jsonb_build_array(
    jsonb_build_object('source_id', 'ecb-decision', 'title', 'ECB interest rate decision', 'currency', 'EUR', 'at', soon, 'time_basis', 'usual')));
  if n <> 1 then raise exception 'FAILED: expected 1 ECB event, got %', n; end if;

  -- A second run with a moved release: the old future row goes, the past row and other sources stay.
  n := public.replace_economic_events('bls', jsonb_build_array(
    jsonb_build_object('source_id', 'cpi', 'title', 'Consumer Price Index', 'currency', 'USD', 'at', later, 'time_basis', 'published')));
  if n <> 1 then raise exception 'FAILED: expected the BLS future list replaced by 1 event, got %', n; end if;

  -- Refusals: an empty list, an unknown source, a bad shape, a bad currency.
  ok := false;
  begin perform public.replace_economic_events('bls', '[]'::jsonb);
  exception when others then get stacked diagnostics msg = message_text; ok := msg like 'No events:%'; end;
  if not ok then raise exception 'FAILED: an empty fetch was not refused'; end if;
  ok := false;
  begin perform public.replace_economic_events('eurostat', ev);
  exception when others then get stacked diagnostics msg = message_text; ok := msg = 'Unknown calendar source.'; end;
  if not ok then raise exception 'FAILED: an unknown source was not refused'; end if;
  ok := false;
  begin perform public.replace_economic_events('bls', jsonb_build_array(jsonb_build_object('source_id', 'x', 'title', 'X', 'currency', 'USD', 'at', 'tomorrow', 'time_basis', 'published')));
  exception when others then get stacked diagnostics msg = message_text; ok := msg like 'Each event needs%'; end;
  if not ok then raise exception 'FAILED: a non-ISO time was not refused'; end if;
  ok := false;
  begin perform public.replace_economic_events('bls', jsonb_build_array(jsonb_build_object('source_id', 'x', 'title', 'X', 'currency', 'usd', 'at', soon, 'time_basis', 'published')));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a lower-case currency was not refused'; end if;
  ok := false;
  begin select count(*) into n from public.economic_events;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: the writer could read the table directly'; end if;

  -- A signed-in user reads everything and writes nothing.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select count(*) into n from public.economic_events where source in ('bls', 'ecb') and source_id in ('cpi', 'old', 'ecb-decision');
  if n <> 3 then raise exception 'FAILED: a signed-in user should read 3 rows (BLS cpi, the past row, ECB), got %', n; end if;
  if exists (select 1 from public.economic_events where source = 'bls' and source_id = 'nfp') then
    raise exception 'FAILED: a future row dropped from the source survived the replace';
  end if;
  ok := false;
  begin insert into public.economic_events (source, source_id, title, currency, at, time_basis) values ('bls', 'x', 'X', 'USD', now(), 'published');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a signed-in user could insert an event'; end if;
  ok := false;
  begin perform public.replace_economic_events('bls', ev);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a signed-in user could replace events'; end if;

  -- Anon reads nothing.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '', true);
  ok := false;
  begin select count(*) into n from public.economic_events;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could read the calendar'; end if;

  perform set_config('role', 'postgres', true);
  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
