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
  if not exists (select 1 from pg_roles where rolname = 'calendar_writer' and not rolsuper and not rolcreaterole and not rolcreatedb
      and not rolbypassrls and not rolreplication and not rolinherit and rolconnlimit between 1 and 3
      and rolconfig @> array['statement_timeout=30s', 'idle_in_transaction_session_timeout=30s', 'lock_timeout=10s']) then
    raise exception 'FAILED: calendar_writer is missing, has extra powers, or lacks its limits';
  end if;
  if exists (select 1 from pg_auth_members m join pg_roles r on r.oid = m.member where r.rolname = 'calendar_writer') then
    raise exception 'FAILED: calendar_writer is a member of another role';
  end if;
  if exists (select 1 from unnest(array['authenticated', 'anon', 'calendar_writer']) r, unnest(array['update', 'truncate', 'references', 'trigger']) p
      where has_table_privilege(r, 'public.economic_events', p))
    or has_table_privilege('anon', 'public.economic_events', 'insert') or has_table_privilege('anon', 'public.economic_events', 'delete') then
    raise exception 'FAILED: economic_events grants update, truncate, references or trigger, or anon can write';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
      where ns.nspname = 'public' and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
        and p.proname <> 'replace_economic_events' and has_function_privilege('calendar_writer', p.oid, 'execute')) then
    raise exception 'FAILED: calendar_writer can run a public function other than replace_economic_events';
  end if;
  if exists (select 1 from pg_namespace ns where ns.nspname in ('auth', 'storage', 'extensions', 'net', 'vault', 'graphql_public', 'realtime')
      and has_schema_privilege('calendar_writer', ns.oid, 'usage')) then
    raise exception 'FAILED: calendar_writer can use another schema';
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
  -- Resending the past release with a corrected time replaces it (the window starts at the earliest time sent).
  n := public.replace_economic_events('bls', jsonb_build_array(
    jsonb_build_object('source_id', 'old', 'title', 'Past release', 'currency', 'USD', 'at', to_char((now() - interval '72 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'time_basis', 'published'),
    jsonb_build_object('source_id', 'cpi', 'title', 'Consumer Price Index', 'currency', 'USD', 'at', later, 'time_basis', 'published')));
  if n <> 1 then raise exception 'FAILED: expected 1 future BLS event after the correction, got %', n; end if;

  -- Refusals: an empty list, an unknown source, a bad shape, a bad currency, times out of range.
  for msg in select unnest(array[
    '"not a list"',
    '[1]',
    '[{"source_id":"x","title":"X","currency":"USD","time_basis":"published"}]',
    '[{"source_id":null,"title":"X","currency":"USD","at":"' || later || '","time_basis":"published"}]',
    '[{"source_id":"x","title":"X","currency":"USD","at":"2026-13-40T25:00:00Z","time_basis":"published"}]'
  ]) loop
    ok := false;
    begin perform public.replace_economic_events('bls', msg::jsonb);
    exception when others then ok := sqlstate = '22023'; end;
    if not ok then raise exception 'FAILED: a malformed list was not refused with 22023: %', msg; end if;
  end loop;
  ok := false;
  begin perform public.replace_economic_events('bls', (select jsonb_agg(ev -> 0) from generate_series(1, 5001)));
  exception when others then get stacked diagnostics msg = message_text; ok := msg = 'Too many events in one call.'; end;
  if not ok then raise exception 'FAILED: more than 5000 events were not refused'; end if;
  ok := false;
  begin perform public.replace_economic_events('bls', jsonb_build_array(jsonb_build_object('source_id', 'x', 'title', 'X', 'currency', 'USD', 'at', '2099-01-01T00:00:00Z', 'time_basis', 'published')));
  exception when others then get stacked diagnostics msg = message_text; ok := msg like 'Each event must be within%'; end;
  if not ok then raise exception 'FAILED: a time years ahead was not refused'; end if;
  ok := false;
  begin perform public.replace_economic_events('bls', jsonb_build_array(ev -> 2));
  exception when others then get stacked diagnostics msg = message_text; ok := msg like 'No upcoming events:%'; end;
  if not ok then raise exception 'FAILED: a list with only past events was not refused (it would wipe the future rows)'; end if;
  ok := false;
  begin perform public.replace_economic_events('bls', jsonb_build_array(jsonb_set(ev -> 0, '{time_basis}', '"guessed"')));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a bad time_basis was not refused'; end if;
  ok := false;
  begin perform public.replace_economic_events('bls', jsonb_build_array(jsonb_set(ev -> 0, '{title}', to_jsonb(repeat('x', 501)))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a title over 500 characters was not refused'; end if;
  ok := false;
  begin perform public.replace_economic_events('bls', jsonb_build_array(jsonb_set(ev -> 0, '{title}', to_jsonb('CPI' || chr(10) || 'line two'))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a title with a line break was not refused'; end if;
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
