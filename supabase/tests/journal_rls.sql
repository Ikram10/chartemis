-- Checks for migrations 0022 and 0033 (the day journal, its line for tomorrow, and the Progress Tracker's rules). One DO block: it
-- creates two throwaway users, runs every check, then ALWAYS raises an exception, so Postgres rolls
-- everything back.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/journal_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/London')::date;
  entry jsonb := jsonb_build_object('plan', 'Bias: short below the Asia high.', 'mood', 7, 'sleep', 6, 'confidence', 8, 'note', null);
  v integer;
  first_at timestamptz;
  n integer;
  ok boolean;
  msg text;
  tc record;
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');
  insert into public.trading_settings (user_id, time_zone) values (a, 'Europe/London');

  -- Catalog: RLS on, select-only, helpers closed, the RPCs for signed-in users only.
  if (select count(*) from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
      where ns.nspname = 'public' and c.relname in ('daily_entries', 'progress_rules') and c.relrowsecurity) <> 2 then
    raise exception 'FAILED: a 0022 table is missing or has RLS off';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('daily_entries', 'progress_rules') and cmd <> 'SELECT') then
    raise exception 'FAILED: a 0022 table has a write policy';
  end if;
  for tc in select unnest(array['public.daily_entries', 'public.progress_rules']) t loop
    if has_table_privilege('authenticated', tc.t, 'insert') or has_table_privilege('authenticated', tc.t, 'update')
      or has_table_privilege('authenticated', tc.t, 'delete') or has_table_privilege('anon', tc.t, 'select') then
      raise exception 'FAILED: % can be written by users, or read by anon', tc.t;
    end if;
  end loop;
  if exists (
    select 1 from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
    where ns.nspname = 'public' and pr.proname in ('journal_day_problem', 'daily_entries_first_saved_guard', 'journal_today')
      and (has_function_privilege('authenticated', pr.oid, 'execute') or has_function_privilege('anon', pr.oid, 'execute'))
  ) then
    raise exception 'FAILED: a 0022 helper can be run by users';
  end if;
  if (select count(*) from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
      where ns.nspname = 'public' and pr.proname in ('save_daily_entry', 'set_day_closed', 'ensure_progress_rules', 'save_progress_rule')
        and has_function_privilege('authenticated', pr.oid, 'execute') and not has_function_privilege('anon', pr.oid, 'execute')
        and pr.prosecdef and pr.proconfig @> array['search_path=""']) <> 4 then
    raise exception 'FAILED: the 4 RPCs are not definer functions open to signed-in users only';
  end if;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- No direct writes.
  ok := false;
  begin
    insert into public.daily_entries (user_id, day, plan) values (a, today, 'x');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a day entry was written directly'; end if;

  -- The first save sets the plan's first-saved time; a later edit never moves it (Q72).
  v := public.save_daily_entry(today, entry, 0);
  select plan_first_saved_at into first_at from public.daily_entries where user_id = a and day = today;
  if v <> 1 or first_at is null then raise exception 'FAILED: the first plan save did not set its time'; end if;
  v := public.save_daily_entry(today, entry || jsonb_build_object('plan', 'Bias: flat until NY.'), v);
  if (select plan_first_saved_at from public.daily_entries where user_id = a and day = today) is distinct from first_at
    -- (One transaction: now() is the same for both saves, so the last-saved time can only be checked as not earlier.)
    or (select plan_saved_at from public.daily_entries where user_id = a and day = today) < first_at then
    raise exception 'FAILED: an edit moved the first-saved time, or the last-saved one went back';
  end if;
  v := public.save_daily_entry(today, entry || jsonb_build_object('plan', null), v);
  if (select plan_first_saved_at from public.daily_entries where user_id = a and day = today) is distinct from first_at then
    raise exception 'FAILED: clearing the plan cleared its first-saved time';
  end if;
  -- A plan written for a past day is kept as text but never counts (no first-saved time).
  perform public.save_daily_entry(today - 1, entry, 0);
  if (select plan_first_saved_at from public.daily_entries where user_id = a and day = today - 1) is not null
    or (select plan from public.daily_entries where user_id = a and day = today - 1) is null then
    raise exception 'FAILED: a past day''s plan got a first-saved time, or wasn''t kept';
  end if;
  -- Blank plans (spaces, line breaks, no-break or zero-width spaces) set no time; a real plan then does.
  perform set_config('role', 'postgres', true);
  delete from public.daily_entries where user_id = a and day = today;
  perform set_config('role', 'authenticated', true);
  v := 0;
  for tc in select unnest(array['   ', E'\n\t', U&'\00A0\200B', '']) blank loop
    v := public.save_daily_entry(today, entry || jsonb_build_object('plan', tc.blank), v);
    if (select plan_first_saved_at from public.daily_entries where user_id = a and day = today) is not null then
      raise exception 'FAILED: a blank plan (%) counted as saved', to_jsonb(tc.blank);
    end if;
  end loop;
  v := public.save_daily_entry(today, entry, v);
  select plan_first_saved_at into first_at from public.daily_entries where user_id = a and day = today;
  if first_at is null then raise exception 'FAILED: a real plan after blank ones set no time'; end if;

  -- Refusals.
  for tc in
    select * from (values
      ('mood 11', today, entry || jsonb_build_object('mood', 11), 'Mood, sleep and confidence are whole numbers from 1 to 10.'),
      ('sleep 0', today, entry || jsonb_build_object('sleep', 0), 'Mood, sleep and confidence are whole numbers from 1 to 10.'),
      ('confidence 7.5', today, entry || jsonb_build_object('confidence', 7.5), 'Mood, sleep and confidence are whole numbers from 1 to 10.'),
      ('mood as text', today, entry || jsonb_build_object('mood', '7'), 'Mood, sleep and confidence are whole numbers from 1 to 10.'),
      ('long plan', today, entry || jsonb_build_object('plan', repeat('x', 20001)), 'A plan or note is at most 20,000 characters.'),
      ('tomorrow', today + 1, entry, 'That day hasn''t started yet.'),
      ('too old', today - 32, entry, 'Only the last 31 days can be changed.'),
      ('long tomorrow', today, entry || jsonb_build_object('tomorrow', repeat('x', 281)), 'The line for tomorrow is one line of at most 280 characters.'),
      ('two-line tomorrow', today, entry || jsonb_build_object('tomorrow', E'Wait for NY.\nNo Asia.'), 'The line for tomorrow is one line of at most 280 characters.'),
      ('CR tomorrow', today, entry || jsonb_build_object('tomorrow', E'Wait.\rNo Asia.'), 'The line for tomorrow is one line of at most 280 characters.'),
      ('vertical tab tomorrow', today, entry || jsonb_build_object('tomorrow', 'Wait.' || pg_catalog.chr(11) || 'No Asia.'), 'The line for tomorrow is one line of at most 280 characters.'),
      ('U+2028 tomorrow', today, entry || jsonb_build_object('tomorrow', 'Wait.' || pg_catalog.chr(8232) || 'No Asia.'), 'The line for tomorrow is one line of at most 280 characters.')
    ) c(name, day, doc, message)
  loop
    msg := null;
    begin
      perform public.save_daily_entry(tc.day, tc.doc, coalesce((select rev from public.daily_entries where user_id = a and day = tc.day), 0));
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.message then raise exception 'FAILED: % (%)', tc.name, msg; end if;
  end loop;
  for tc in select * from (values ('no key', entry - 'note'), ('extra key', entry || '{"x": 1}'), ('array', '[]'::jsonb), ('plan number', entry || '{"plan": 3}'), ('tomorrow number', entry || '{"tomorrow": 3}')) c(name, doc) loop
    ok := false;
    begin
      perform public.save_daily_entry(today, tc.doc, v);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: % was not a bad payload', tc.name; end if;
  end loop;
  ok := false;
  begin
    perform public.save_daily_entry(today, entry, v - 1);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale rev saved'; end if;

  -- 0033: the line for tomorrow is trimmed; left out of a save it is kept; blank or null clears it.
  v := public.save_daily_entry(today, entry || jsonb_build_object('tomorrow', '  Wait for the NY open.  '), v);
  if (select tomorrow from public.daily_entries where user_id = a and day = today) is distinct from 'Wait for the NY open.' then
    raise exception 'FAILED: the line for tomorrow was not saved trimmed';
  end if;
  v := public.save_daily_entry(today, entry, v);
  if (select tomorrow from public.daily_entries where user_id = a and day = today) is distinct from 'Wait for the NY open.' then
    raise exception 'FAILED: a save without the key dropped the line for tomorrow';
  end if;
  v := public.save_daily_entry(today, entry || jsonb_build_object('tomorrow', '   '), v);
  if (select tomorrow from public.daily_entries where user_id = a and day = today) is not null then
    raise exception 'FAILED: a blank line for tomorrow was stored';
  end if;
  v := public.save_daily_entry(today, entry || jsonb_build_object('tomorrow', repeat('x', 280)), v);
  if (select pg_catalog.char_length(tomorrow) from public.daily_entries where user_id = a and day = today) is distinct from 280 then
    raise exception 'FAILED: a 280-character line for tomorrow was not kept';
  end if;
  v := public.save_daily_entry(today, entry || '{"tomorrow": null}'::jsonb, v);
  if (select tomorrow from public.daily_entries where user_id = a and day = today) is not null then
    raise exception 'FAILED: a null line for tomorrow did not clear it';
  end if;
  v := public.save_daily_entry(today, entry || jsonb_build_object('tomorrow', 'Wait for the NY open.'), v);

  -- Close: read only until reopened; reopening keeps the first-saved time.
  v := public.set_day_closed(today, true, v);
  msg := null;
  begin
    perform public.save_daily_entry(today, entry, v);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This day is closed. Reopen it to change it.' then raise exception 'FAILED: a closed day was changed (%)', msg; end if;
  v := public.set_day_closed(today, false, v);
  if (select closed_at from public.daily_entries where user_id = a and day = today) is not null
    or (select plan_first_saved_at from public.daily_entries where user_id = a and day = today) is distinct from first_at then
    raise exception 'FAILED: reopening did not reopen, or moved the first-saved time';
  end if;
  -- Closing again changes nothing (same rev); a stale rev is refused.
  v := public.set_day_closed(today, true, v);
  if public.set_day_closed(today, true, v) <> v then raise exception 'FAILED: closing a closed day moved its rev'; end if;
  ok := false;
  begin
    perform public.set_day_closed(today, false, v - 1);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale rev reopened the day'; end if;
  v := public.set_day_closed(today, false, v);
  -- Closing a day with no entry (a no-trade day) creates one; a past day can't be reopened.
  perform public.set_day_closed(today - 2, true, 0);
  if (select closed_at from public.daily_entries where user_id = a and day = today - 2) is null then
    raise exception 'FAILED: closing an empty day did nothing';
  end if;
  msg := null;
  begin
    perform public.set_day_closed(today - 2, false, (select rev from public.daily_entries where user_id = a and day = today - 2));
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Only today can be reopened: a past day keeps its results.' then raise exception 'FAILED: a past day reopened (%)', msg; end if;
  ok := false;
  begin
    perform public.set_day_closed(null, true, 0);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a null day was not a bad payload'; end if;

  -- The first-saved time can't be moved even by the owner of the table (the trigger).
  perform set_config('role', 'postgres', true);
  msg := null;
  begin
    update public.daily_entries set plan_first_saved_at = now() + interval '1 hour' where user_id = a and day = today;
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'The plan''s first-saved time never changes.' then raise exception 'FAILED: the first-saved guard (%)', msg; end if;
  perform set_config('role', 'authenticated', true);

  -- Progress rules: six (Day closed from 0033), once; Journal by keeps a time; stale revs refused.
  perform public.ensure_progress_rules();
  perform public.ensure_progress_rules();
  if (select count(*) from public.progress_rules where user_id = a) <> 6
    or (select limit_time from public.progress_rules where user_id = a and key = 'journal-by') <> '07:00' then
    raise exception 'FAILED: the progress rules were not seeded once, with Journal by at 07:00';
  end if;
  if not (select enabled from public.progress_rules where user_id = a and key = 'day-closed') then
    raise exception 'FAILED: Day closed was not added on';
  end if;
  msg := null;
  begin
    perform public.save_progress_rule('day-closed', true, '18:00', 1);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Journal by needs a time as HH:MM; the other rules take none.' then raise exception 'FAILED: Day closed took a time (%)', msg; end if;
  v := public.save_progress_rule('journal-by', true, '07:30', 1);
  v := public.save_progress_rule('playbook-match', false, null, 1);
  if (select limit_time from public.progress_rules where user_id = a and key = 'journal-by') <> '07:30'
    or (select enabled from public.progress_rules where user_id = a and key = 'playbook-match') then
    raise exception 'FAILED: a progress rule did not save';
  end if;
  for tc in select * from (values ('journal-by', null::text), ('journal-by', '7:30'), ('playbook-match', '07:00')) c(k, t) loop
    msg := null;
    begin
      perform public.save_progress_rule(tc.k, true, tc.t, (select rev from public.progress_rules where user_id = a and key = tc.k));
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from 'Journal by needs a time as HH:MM; the other rules take none.' then raise exception 'FAILED: rule % with % (%)', tc.k, tc.t, msg; end if;
  end loop;
  ok := false;
  begin
    perform public.save_progress_rule('journal-by', true, '07:00', 1);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale progress rev saved'; end if;

  -- User B (no settings) sees none of A's rows, can't write A's day, and can't save a day without a zone.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  if exists (select 1 from public.daily_entries) or exists (select 1 from public.progress_rules) then
    raise exception 'FAILED: user B can read user A''s journal or rules';
  end if;
  msg := null;
  begin
    perform public.save_daily_entry(today, entry, 0);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Set your time zone first (Settings → Sessions & windows).' then raise exception 'FAILED: a day saved without a zone (%)', msg; end if;
  ok := false;
  begin
    perform public.save_progress_rule('journal-by', true, '07:00', 1);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: user B reached user A''s rule'; end if;
  -- With a zone saved, B's day is B's own row: A's same date is untouched.
  perform set_config('role', 'postgres', true);
  insert into public.trading_settings (user_id, time_zone) values (b, 'Europe/London');
  perform set_config('role', 'authenticated', true);
  perform public.save_daily_entry(today, entry || jsonb_build_object('plan', 'B''s plan'), 0);
  perform public.set_day_closed(today, true, 1);
  perform set_config('role', 'postgres', true);
  if (select count(*) from public.daily_entries where day = today and user_id in (a, b)) <> 2
    or (select plan from public.daily_entries where user_id = a and day = today) = 'B''s plan'
    or (select closed_at from public.daily_entries where user_id = a and day = today) is not null then
    raise exception 'FAILED: user B''s day touched user A''s';
  end if;
  perform set_config('role', 'authenticated', true);
  perform set_config('role', 'postgres', true);
  if (select count(*) from public.progress_rules where user_id = a) <> 6 or (select rev from public.progress_rules where user_id = a and key = 'journal-by') <> 2 then
    raise exception 'FAILED: user B changed A''s rules';
  end if;

  -- Not signed in.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  ok := false;
  begin
    perform public.save_daily_entry(today, entry, 0);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could call save_daily_entry'; end if;
  ok := false;
  begin
    select count(*) into n from public.daily_entries;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could read the journal'; end if;

  -- Removing a user takes their journal and rules with them.
  perform set_config('role', 'postgres', true);
  delete from auth.users where id in (a, b);
  if exists (select 1 from public.daily_entries where user_id in (a, b)) or exists (select 1 from public.progress_rules where user_id in (a, b)) then
    raise exception 'FAILED: a journal survived its user';
  end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
