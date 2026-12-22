-- Checks for migration 0027 (backtest sessions), with 0030–0032, 0034 and 0040 (replay bookmarks). One DO block: it creates two throwaway users, runs
-- every check, then ALWAYS raises an exception, so Postgres rolls everything back.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/backtest_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.
-- Any other message, including one starting FAILED:, is a failure.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  ty_bt uuid := gen_random_uuid();
  ty_live uuid := gen_random_uuid();
  acc_bt uuid := gen_random_uuid();
  acc_bt2 uuid := gen_random_uuid();
  acc_live uuid := gen_random_uuid();
  acc_b uuid := gen_random_uuid();
  inst uuid := gen_random_uuid();
  mdl uuid := gen_random_uuid();
  mdl2 uuid := gen_random_uuid();
  s1 uuid := gen_random_uuid();
  s2 uuid := gen_random_uuid();
  s3 uuid := gen_random_uuid();
  s4 uuid := gen_random_uuid();
  t1 uuid := gen_random_uuid();
  s_zone uuid := gen_random_uuid();
  t_live uuid := gen_random_uuid();
  t_old uuid := gen_random_uuid();
  n1 uuid := gen_random_uuid();
  imp uuid;
  imp2 uuid;
  ty_live2 uuid := gen_random_uuid();
  acc_live2 uuid := gen_random_uuid();
  sess jsonb;
  good jsonb;
  trade jsonb;
  file jsonb;
  body jsonb := '{"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Plan"}]}]}';
  f_bt uuid;
  f_free uuid;
  v integer;
  n integer;
  ok boolean;
  v_net numeric;
  msg text;
  tc record;
  bm jsonb;
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');

  -- Catalog: RLS on, select only, helpers closed, the two RPCs for signed-in users only.
  if not (select c.relrowsecurity from pg_class c join pg_namespace ns on ns.oid = c.relnamespace where ns.nspname = 'public' and c.relname = 'backtest_sessions') then
    raise exception 'FAILED: backtest_sessions is missing or has RLS off';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'backtest_sessions' and (cmd <> 'SELECT' or roles <> '{authenticated}')) then
    raise exception 'FAILED: backtest_sessions has a write policy, or a policy for another role';
  end if;
  if has_table_privilege('authenticated', 'public.backtest_sessions', 'insert') or has_table_privilege('authenticated', 'public.backtest_sessions', 'update')
    or has_table_privilege('authenticated', 'public.backtest_sessions', 'delete') or has_table_privilege('anon', 'public.backtest_sessions', 'select') then
    raise exception 'FAILED: backtest_sessions can be written by users, or read by anon';
  end if;
  if exists (
    select 1 from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
    where ns.nspname = 'public' and pr.proname in ('is_backtest_account', 'backtest_date_ok', 'backtest_num_ok', 'backtest_rates_ok', 'backtest_session_problem',
                                                    'trades_backtest_session_guard', 'backtest_account_guard')
      and (has_function_privilege('authenticated', pr.oid, 'execute') or has_function_privilege('anon', pr.oid, 'execute'))
  ) then
    raise exception 'FAILED: a 0027 helper can be run by users';
  end if;
  if has_function_privilege('authenticated', 'public.trade_write(uuid, jsonb, text, uuid, text, jsonb, text)', 'execute')
    or has_function_privilege('authenticated', 'public.trade_owner_problem(uuid, jsonb, uuid, uuid)', 'execute') then
    raise exception 'FAILED: a replaced trade helper can be run by users';
  end if;
  if (select count(*) from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
      where ns.nspname = 'public' and pr.proname in ('save_backtest_session', 'set_backtest_session_archived')
        and has_function_privilege('authenticated', pr.oid, 'execute') and not has_function_privilege('anon', pr.oid, 'execute')
        and pr.prosecdef and pr.proconfig @> array['search_path=""']) <> 2 then
    raise exception 'FAILED: the 2 RPCs are not definer functions open to signed-in users only';
  end if;
  -- The replaced functions keep their grants.
  if (select count(*) from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
      where ns.nspname = 'public' and pr.proname in ('save_trade', 'import_trades', 'delete_model', 'ensure_notebook', 'save_note')
        and has_function_privilege('authenticated', pr.oid, 'execute') and not has_function_privilege('anon', pr.oid, 'execute')) <> 5 then
    raise exception 'FAILED: a replaced RPC lost its grants';
  end if;

  -- A's accounts (two backtest, one live), instrument and models; B's backtest account (written as postgres).
  insert into public.account_types (id, user_id, name, is_backtest, category) values (ty_bt, a, 'Backtest', true, 'backtest'), (ty_live, a, 'Evaluation', false, 'prop_challenge'),
    (ty_live2, a, 'Spare', false, 'custom');
  insert into public.accounts (id, user_id, account_type_id, name, currency, initial_balance, base_balance, start_date) values
    (acc_bt, a, ty_bt, 'A backtest', 'USD', 100000, 100000, '2026-11-01'),
    (acc_bt2, a, ty_bt, 'A backtest 2', 'USD', 100000, 100000, '2026-11-01'),
    (acc_live, a, ty_live, 'A live', 'USD', 100000, 100000, '2026-11-01'),
    (acc_live2, a, ty_live2, 'A spare', 'USD', 100000, 100000, '2026-11-01');
  insert into public.account_types (id, user_id, name, is_backtest, category) select gen_random_uuid(), b, 'Backtest', true, 'backtest';
  insert into public.accounts (id, user_id, account_type_id, name, currency, initial_balance, base_balance, start_date)
    select acc_b, b, id, 'B backtest', 'USD', 50000, 50000, '2026-11-01' from public.account_types where user_id = b;
  insert into public.instruments (id, user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount)
    values (inst, a, 'EURUSD', 'EUR/USD', 'forex', 0.0001, 'fixed', 10);
  insert into public.models (id, user_id, name, slug) values (mdl, a, 'SLQ', 'slq'), (mdl2, a, 'SMC 2.0', 'smc-2-0');

  sess := jsonb_build_object('name', '  Jan 2026 London  ', 'account_id', acc_bt, 'model_id', mdl, 'studied_on', '2026-12-02',
    'range_from', '2026-01-05', 'range_to', '2026-01-30', 'symbol', 'EURUSD', 'risk_pct', 1, 'commission_per_lot', 5, 'fx_rates', '{}'::jsonb, 'target_trades', 100, 'chart_zone', null);
  good := jsonb_build_object(
    'id', t1, 'accountId', acc_bt, 'instrumentId', inst, 'modelId', mdl, 'discretionary', false, 'direction', 'short',
    'tradeType', 'live', 'noStop', false, 'stop', 1.08525, 'target', 1.08225, 'entry', null, 'openedAt', null,
    'gross', 2000, 'net', 1950, 'risk', 1000, 'r', 1.95, 'rStatus', 'ok', 'plannedR', 2, 'pips', 20,
    'session', 'london', 'window', '8 - 9am', 'fxRates', '{}'::jsonb,
    'legs', jsonb_build_array(
      jsonb_build_object('side', 'sell', 'at', '2026-01-06T08:42:00Z', 'price', 1.08425, 'lots', 10, 'commission', 25, 'swap', 0),
      jsonb_build_object('side', 'buy', 'at', '2026-01-06T09:57:00Z', 'price', 1.08225, 'lots', 10, 'commission', 25, 'swap', 0)));

  -- An older backtest trade from before 0027, with no session ("No session").
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.trade_write(a, good || jsonb_build_object('id', t_old), 'manual', null, null, '{}', null);
  if (select backtest_session_id from public.trades where id = t_old) is not null then
    raise exception 'FAILED: an older trade got a session';
  end if;

  perform set_config('role', 'authenticated', true);

  -- No direct writes.
  ok := false;
  begin
    insert into public.backtest_sessions (id, user_id, account_id, model_id, name, studied_on, range_from, range_to)
    values (gen_random_uuid(), a, acc_bt, mdl, 'x', '2026-12-02', '2026-01-01', '2026-01-02');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a session was written directly'; end if;

  -- Session refusals, in core sessionProblems' words.
  for tc in
    select * from (values
      ('blank name', sess || '{"name": "   "}', 'Give the session a name of up to 80 characters, on one line.'),
      ('two-line name', sess || jsonb_build_object('name', 'a' || chr(10) || 'b'), 'Give the session a name of up to 80 characters, on one line.'),
      ('long name', sess || jsonb_build_object('name', repeat('x', 81)), 'Give the session a name of up to 80 characters, on one line.'),
      ('live account', sess || jsonb_build_object('account_id', acc_live), 'Choose a backtest account.'),
      ('not a day', sess || '{"range_to": "2026-02-30"}', 'Dates must be real days between 2000 and 2100.'),
      ('before 2000', sess || '{"studied_on": "1999-12-31"}', 'Dates must be real days between 2000 and 2100.'),
      ('backwards', sess || '{"range_from": "2026-02-01"}', 'The market range must end on or after its start.'),
      ('symbol space', sess || '{"symbol": "EUR USD"}', 'A symbol is up to 20 letters or digits, with no spaces.'),
      ('zero risk', sess || '{"risk_pct": 0}', 'Risk per trade must be more than 0% and at most 100%, with at most 2 decimals.'),
      ('3 decimals', sess || '{"risk_pct": 1.005}', 'Risk per trade must be more than 0% and at most 100%, with at most 2 decimals.'),
      ('negative cost', sess || '{"commission_per_lot": -1}', 'Cost per unit must be from 0 to 1,000, with at most 4 decimals.'),
      ('cost 5 decimals', sess || '{"commission_per_lot": 0.00451}', 'Cost per unit must be from 0 to 1,000, with at most 4 decimals.'),
      ('rate in lower case', sess || '{"fx_rates": {"usd": 0.79}}', 'Each rate is a currency like USD and a number above 0, at most 1,000,000 with at most 6 decimals; at most 10 rates.'),
      ('rate 0', sess || '{"fx_rates": {"USD": 0}}', 'Each rate is a currency like USD and a number above 0, at most 1,000,000 with at most 6 decimals; at most 10 rates.'),
      ('zero goal', sess || '{"target_trades": 0}', 'The sample goal is a whole number of trades from 1 to 10,000.'),
      ('half goal', sess || '{"target_trades": 2.5}', 'The sample goal is a whole number of trades from 1 to 10,000.'),
      ('zone unknown area', sess || '{"chart_zone": "Mars/Base"}', 'Pick the chart''s time zone from the list, or leave it blank for your own.'),
      ('zone unknown city', sess || '{"chart_zone": "Europe/Nowhere"}', 'Pick the chart''s time zone from the list, or leave it blank for your own.'),
      ('zone blank', sess || '{"chart_zone": ""}', 'Pick the chart''s time zone from the list, or leave it blank for your own.'),
      ('zone abbreviation', sess || '{"chart_zone": "EST"}', 'Pick the chart''s time zone from the list, or leave it blank for your own.')
    ) c(label, doc, want)
  loop
    msg := null;
    begin
      perform public.save_backtest_session(gen_random_uuid(), tc.doc, 0);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.want then raise exception 'FAILED: session %: "%"', tc.label, msg; end if;
  end loop;
  for tc in
    select * from (values
      ('missing key', sess - 'symbol'),
      ('extra key', sess || '{"notes": "x"}'),
      ('name as number', sess || '{"name": 3}'),
      ('risk as text', sess || '{"risk_pct": "1"}'),
      ('rates as a list', sess || '{"fx_rates": []}'),
      ('no rates', sess - 'fx_rates'),
      ('no chart zone', sess - 'chart_zone'),
      ('zone as number', sess || '{"chart_zone": 3}'),
      ('B''s account', sess || jsonb_build_object('account_id', acc_b)),
      ('unknown model', sess || jsonb_build_object('model_id', gen_random_uuid()))
    ) c(label, doc)
  loop
    ok := false;
    begin
      perform public.save_backtest_session(gen_random_uuid(), tc.doc, 0);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: session bad payload (%) was accepted', tc.label; end if;
  end loop;

  -- A good session saves, trimmed; an update moves its rev; a stale rev is refused.
  v := public.save_backtest_session(s1, sess, 0);
  if v <> 1 or (select name || '/' || risk_pct || '/' || target_trades from public.backtest_sessions where id = s1) <> 'Jan 2026 London/1/100' then
    raise exception 'FAILED: the session saved wrong';
  end if;
  v := public.save_backtest_session(s1, sess || '{"risk_pct": 2.5, "symbol": null, "target_trades": null}', 1);
  if v <> 2 or (select risk_pct from public.backtest_sessions where id = s1) <> 2.5 then raise exception 'FAILED: the session update'; end if;
  ok := false;
  begin
    perform public.save_backtest_session(s1, sess, 1);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale session rev was accepted'; end if;
  perform public.save_backtest_session(s2, sess || jsonb_build_object('name', 'Spare', 'model_id', mdl2), 0);
  -- 0032: the chart's time zone is stored, and cleared again (null = your own). Its own session, removed after.
  v := public.save_backtest_session(s_zone, sess || '{"name": "Zone", "chart_zone": "America/New_York"}', 0);
  if v <> 1 or (select chart_zone from public.backtest_sessions where id = s_zone) is distinct from 'America/New_York' then
    raise exception 'FAILED: the chart zone was not stored';
  end if;
  v := public.save_backtest_session(s_zone, sess || '{"name": "Zone"}', 1);
  if v <> 2 or (select chart_zone from public.backtest_sessions where id = s_zone) is not null then raise exception 'FAILED: the chart zone was not cleared'; end if;
  perform set_config('role', 'postgres', true);
  delete from public.backtest_sessions where id = s_zone;
  perform set_config('role', 'authenticated', true);

  -- Q181, guardrail 5: a new trade on a backtest account needs a live session on that account.
  for tc in
    select * from (values
      ('no session', good, 'Choose a backtest session for this trade.'),
      ('null session', good || '{"backtestSessionId": null}', 'Choose a backtest session for this trade.'),
      ('live with a session', good || jsonb_build_object('id', t_live, 'accountId', acc_live, 'backtestSessionId', s1), 'Only a backtest account''s trades belong to a session.'),
      ('other account', good || jsonb_build_object('accountId', acc_bt2, 'backtestSessionId', s1), 'This session belongs to another account.'),
      ('another model', good || jsonb_build_object('modelId', mdl2, 'backtestSessionId', s1), 'A session''s trades use its model.')
    ) c(label, doc, want)
  loop
    msg := null;
    begin
      perform public.save_trade(tc.doc, 0);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.want then raise exception 'FAILED: trade %: "%"', tc.label, msg; end if;
  end loop;
  for tc in select * from (values (good || '{"backtestSessionId": "x"}'), (good || '{"backtestSessionId": 3}'), (good || jsonb_build_object('backtestSessionId', gen_random_uuid()))) c(doc) loop
    ok := false;
    begin
      perform public.save_trade(tc.doc, 0);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: a bad session id on a trade was accepted'; end if;
  end loop;
  -- A live account's trade saves with no session, as before.
  -- (A live account's trade needs no rates key, 0031.)
  perform public.save_trade((good - 'fxRates') || jsonb_build_object('id', t_live, 'accountId', acc_live), 0);
  if (select backtest_session_id from public.trades where id = t_live) is not null then raise exception 'FAILED: a live trade got a session'; end if;
  -- In the session: saved with it, the session's model.
  v := public.save_trade(good || jsonb_build_object('backtestSessionId', s1), 0);
  if v <> 1 or (select backtest_session_id = s1 and model_id = mdl from public.trades where id = t1) is not true then
    raise exception 'FAILED: a session trade saved wrong';
  end if;
  -- An update keeps its session, with or without the key; it can't move to another.
  v := public.save_trade(good || jsonb_build_object('target', 1.08125, 'plannedR', 3), 1);
  if v <> 2 or (select backtest_session_id from public.trades where id = t1) is distinct from s1 then
    raise exception 'FAILED: an update lost the session';
  end if;
  msg := null;
  begin
    perform public.save_trade(good || jsonb_build_object('backtestSessionId', s2, 'modelId', mdl2), 2);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A trade stays in its session.' then raise exception 'FAILED: a trade moved session (%)', msg; end if;
  -- 0032: a typed trade names how it closed; a save without the key keeps it; anything else is refused.
  v := public.save_trade(good || jsonb_build_object('target', 1.08125, 'plannedR', 3, 'exitReason', 'entry'), 2);
  if v <> 3 or (select exit_reason from public.trades where id = t1) is distinct from 'entry' then
    raise exception 'FAILED: the exit reason was not stored';
  end if;
  v := public.save_trade(good || jsonb_build_object('target', 1.08125, 'plannedR', 3), 3);
  if v <> 4 or (select exit_reason from public.trades where id = t1) is distinct from 'entry' then
    raise exception 'FAILED: a save without the exit reason lost it';
  end if;
  for tc in select * from (values (good || '{"exitReason": "tp"}'), (good || '{"exitReason": 3}'), (good || '{"exitReason": ""}')) c(doc) loop
    ok := false;
    begin
      perform public.save_trade(tc.doc, 4);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: a bad exit reason was accepted (%)', tc.doc -> 'exitReason'; end if;
  end loop;
  -- null clears it; then set again for the next check.
  v := public.save_trade(good || jsonb_build_object('target', 1.08125, 'plannedR', 3, 'exitReason', null), 4);
  if v <> 5 or (select exit_reason from public.trades where id = t1) is not null then raise exception 'FAILED: a null exit reason did not clear it'; end if;
  -- A live account's typed trade may name one too; a missed trade never keeps one.
  perform public.save_trade((good - 'fxRates') || jsonb_build_object('id', t_live, 'accountId', acc_live, 'exitReason', 'stop'), (select rev from public.trades where id = t_live));
  if (select exit_reason from public.trades where id = t_live) is distinct from 'stop' then raise exception 'FAILED: a live typed trade lost its exit reason'; end if;
  -- Turned into a missed trade, it drops its exit reason (0032), even one sent with it.
  perform public.save_trade((good - 'fxRates') || jsonb_build_object('id', t_live, 'accountId', acc_live, 'tradeType', 'missed', 'exitReason', 'stop',
    'entry', (good -> 'legs' -> 0 ->> 'price')::numeric, 'openedAt', good -> 'legs' -> 0 ->> 'at',
    'gross', null, 'net', null, 'risk', null, 'r', null, 'rStatus', 'missed', 'pips', null, 'legs', '[]'::jsonb), (select rev from public.trades where id = t_live));
  if (select exit_reason from public.trades where id = t_live) is not null then raise exception 'FAILED: a missed trade kept an exit reason'; end if;
  perform public.save_trade((good - 'fxRates') || jsonb_build_object('id', t_live, 'accountId', acc_live, 'exitReason', 'stop'), (select rev from public.trades where id = t_live));
  perform set_config('role', 'postgres', true);
  ok := false;
  begin
    update public.trades set exit_reason = 'target', source = 'ctrader' where id = t_live;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: an imported trade took an exit reason'; end if;
  perform set_config('role', 'authenticated', true);
  -- An older trade stays without one, and can still be saved.
  perform set_config('role', 'postgres', true);
  select rev into v from public.trades where id = t_old;
  perform set_config('role', 'authenticated', true);
  perform public.save_trade(good || jsonb_build_object('id', t_old, 'target', 1.08125, 'plannedR', 3), v);
  msg := null;
  begin
    perform public.save_trade(good || jsonb_build_object('id', t_old, 'backtestSessionId', s1), v + 1);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A trade stays in its session.' then raise exception 'FAILED: an older trade joined a session (%)', msg; end if;

  -- Guardrails 3 and 4: a session with trades keeps its model and account; one without may change them.
  for tc in select * from (values (sess || jsonb_build_object('model_id', mdl2)), (sess || jsonb_build_object('account_id', acc_bt2))) c(doc) loop
    msg := null;
    begin
      perform public.save_backtest_session(s1, tc.doc, 2);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from 'A session with trades keeps its account and model.' then raise exception 'FAILED: a used session changed (%)', msg; end if;
  end loop;
  perform public.save_backtest_session(s2, sess || jsonb_build_object('name', 'Spare', 'model_id', mdl, 'account_id', acc_bt2), 1);
  perform public.save_backtest_session(s2, sess || jsonb_build_object('name', 'Spare', 'model_id', mdl2, 'account_id', acc_bt), 2);
  -- V1.2 P0-3/P0-4 (0030): a used session keeps its rates; one with no trades may set them, and may
  -- leave the cost to each instrument (null) or set one with 4 decimals.
  msg := null;
  begin
    perform public.save_backtest_session(s1, sess || '{"fx_rates": {"USD": 0.79}}', 2);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A session with trades keeps its currency rates.' then raise exception 'FAILED: a used session changed its rates (%)', msg; end if;
  perform public.save_backtest_session(s2, sess || jsonb_build_object('name', 'Spare', 'model_id', mdl2, 'commission_per_lot', null, 'fx_rates', '{"GBP": 0.79, "EUR": 0.851234}'::jsonb), 3);
  if (select commission_per_lot is null and fx_rates = '{"GBP": 0.79, "EUR": 0.851234}'::jsonb from public.backtest_sessions where id = s2) is not true then
    raise exception 'FAILED: a session with rates and no cost override';
  end if;
  perform public.save_backtest_session(s2, sess || jsonb_build_object('name', 'Spare', 'model_id', mdl2, 'commission_per_lot', 0.0045), 4);
  if (select commission_per_lot from public.backtest_sessions where id = s2) <> 0.0045 then raise exception 'FAILED: a 4-decimal cost'; end if;
  -- 0031: a rate keyed on the account's own currency is refused (s2 is on a USD account).
  msg := null;
  begin
    perform public.save_backtest_session(s2, sess || jsonb_build_object('name', 'Spare', 'model_id', mdl2, 'fx_rates', '{"USD": 1, "EUR": 0.85}'::jsonb), 5);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A rate is for another currency than the account''s.' then raise exception 'FAILED: a rate on the account''s own currency (%)', msg; end if;
  -- 0031: a new typed session trade names the rates it was costed on; stale ones are refused, and a
  -- missing or malformed key is a bad payload. (s2 has no trades; it now holds a GBP rate.)
  perform public.save_backtest_session(s2, sess || jsonb_build_object('name', 'Spare', 'model_id', mdl2, 'fx_rates', '{"GBP": 0.79}'::jsonb), 5);
  msg := null;
  begin
    perform public.save_trade(good || jsonb_build_object('id', gen_random_uuid(), 'modelId', mdl2, 'backtestSessionId', s2), 0);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This session''s currency rates changed. Reload the page.' then raise exception 'FAILED: a trade costed on stale rates (%)', msg; end if;
  -- Matching rates save (undone again here, so s2 stays unused for the checks below).
  begin
    perform public.save_trade(good || jsonb_build_object('id', gen_random_uuid(), 'modelId', mdl2, 'backtestSessionId', s2, 'fxRates', '{"GBP": 0.79}'::jsonb), 0);
    raise exception 'UNDO_MATCHING_RATES';
  exception when others then
    if sqlerrm <> 'UNDO_MATCHING_RATES' then raise exception 'FAILED: a trade with the session''s rates was refused (%)', sqlerrm; end if;
  end;
  -- The guard on a new session too, and the function is volatile (it takes a row lock).
  msg := null;
  begin
    perform public.save_backtest_session(gen_random_uuid(), sess || jsonb_build_object('name', 'Own currency', 'fx_rates', '{"USD": 1}'::jsonb), 0);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A rate is for another currency than the account''s.' then raise exception 'FAILED: a new session with an own-currency rate (%)', msg; end if;
  perform set_config('role', 'postgres', true);
  if (select provolatile from pg_proc where proname = 'trade_owner_problem' and pronamespace = 'public'::regnamespace) <> 'v' then
    raise exception 'FAILED: trade_owner_problem is not volatile';
  end if;
  if has_function_privilege('authenticated', 'public.backtest_session_rates_guard()', 'execute') or has_function_privilege('anon', 'public.backtest_session_rates_guard()', 'execute') then
    raise exception 'FAILED: the rates guard can be run by signed-in or anon users';
  end if;
  perform set_config('role', 'authenticated', true);
  for tc in select * from (values (good - 'fxRates'), (good || '{"fxRates": {"gbp": 0.79}}'), (good || '{"fxRates": []}')) c(doc) loop
    ok := false;
    begin
      perform public.save_trade(tc.doc || jsonb_build_object('id', gen_random_uuid(), 'modelId', mdl2, 'backtestSessionId', s2), 0);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: a session trade with no or bad rates was accepted'; end if;
  end loop;

  -- 0034 (Q200): a used session keeps its risk per trade and cost per unit; s2 (no trades) may change them.
  for tc in select * from (values (sess || '{"risk_pct": 0.5}'), (sess || '{"risk_pct": 2.5, "commission_per_lot": 6}'), (sess || '{"risk_pct": null}')) c(doc) loop
    msg := null;
    begin
      perform public.save_backtest_session(s1, tc.doc, 2);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from 'A session with trades keeps its risk per trade and cost per unit.' then raise exception 'FAILED: a used session changed its sizing (%)', msg; end if;
  end loop;
  -- The same values written differently (2.50 for 2.5) still save.
  begin
    perform public.save_backtest_session(s1, sess || '{"risk_pct": 2.50, "commission_per_lot": 5.0, "symbol": null, "target_trades": null}', 2);
    raise exception 'UNDO_SAME_SIZING';
  exception when others then
    if sqlerrm <> 'UNDO_SAME_SIZING' then raise exception 'FAILED: an unchanged sizing was refused (%)', sqlerrm; end if;
  end;
  -- 0034 (Q199): an import into a session names its rates too: none is a bad payload, stale ones are refused.
  ok := false;
  begin
    perform public.import_trades(jsonb_build_object('accountId', acc_bt, 'fileName', 'r.csv', 'blocked', 0, 'backtestSessionId', s2, 'trades', jsonb_build_array(
      (good - 'fxRates') || jsonb_build_object('id', gen_random_uuid(), 'modelId', null, 'positionId', '8000077', 'legs', jsonb_build_array(good -> 'legs' -> 0, (good -> 'legs' -> 1) || '{"dedupeKey": "8000077|x"}')))));
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a session import with no rates was accepted'; end if;
  msg := null;
  begin
    perform public.import_trades(jsonb_build_object('accountId', acc_bt, 'fileName', 'r.csv', 'blocked', 0, 'backtestSessionId', s2, 'trades', jsonb_build_array(
      good || jsonb_build_object('id', gen_random_uuid(), 'modelId', null, 'positionId', '8000077', 'legs', jsonb_build_array(good -> 'legs' -> 0, (good -> 'legs' -> 1) || '{"dedupeKey": "8000077|x"}')))));
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Position 8000077: This session''s currency rates changed. Reload the page.' then raise exception 'FAILED: a session import on stale rates (%)', msg; end if;
  -- 0034 (Q190): a session trade stores the balance it was sized on, once; a later save keeps it.
  begin
    trade := good || jsonb_build_object('id', gen_random_uuid(), 'backtestSessionId', s1, 'sizedBalance', 101950.5);
    perform public.save_trade(trade, 0);
    if (select sized_balance from public.trades where id = (trade ->> 'id')::uuid) is distinct from 101950.5 then raise exception 'FAILED: the sized balance was not stored'; end if;
    perform public.save_trade(trade || '{"sizedBalance": 5, "target": 1.08125, "plannedR": 3}', 1);
    perform public.save_trade((trade - 'sizedBalance') || '{"target": 1.08225, "plannedR": 2}', 2);
    if (select sized_balance from public.trades where id = (trade ->> 'id')::uuid) is distinct from 101950.5 then raise exception 'FAILED: a later save moved the sized balance'; end if;
    raise exception 'UNDO_SIZED_BALANCE';
  exception when others then
    if sqlerrm <> 'UNDO_SIZED_BALANCE' then raise exception 'FAILED: the sized balance (%)', sqlerrm; end if;
  end;
  -- An import stores it too, a merge keeps it, and a session used only by an import keeps its sizing (Q200).
  begin
    v := public.save_backtest_session(s3, sess || '{"name": "Import only"}', 0);
    trade := good || jsonb_build_object('id', gen_random_uuid(), 'modelId', null, 'positionId', '8000055', 'sizedBalance', 100000, 'legs', jsonb_build_array(
      good -> 'legs' -> 0 || '{"commission": 0}', (good -> 'legs' -> 1) || '{"lots": 5, "dedupeKey": "8000055|a"}', (good -> 'legs' -> 1) || '{"lots": 5, "at": "2026-01-06T10:00:00Z", "dedupeKey": "8000055|b"}'));
    perform public.import_trades(jsonb_build_object('accountId', acc_bt, 'fileName', 'r.csv', 'blocked', 0, 'backtestSessionId', s3,
      'trades', jsonb_build_array(jsonb_set(trade, '{legs}', jsonb_build_array(trade -> 'legs' -> 0 || '{"lots": 5}', trade -> 'legs' -> 1))
        || '{"net": 975, "gross": 1000, "risk": 500, "r": 1.95}')));
    -- (the full position: 10 lots, both closes, $50 commission; +1.95R as `good`)
    if (select sized_balance from public.trades where position_id = '8000055' and user_id = a) is distinct from 100000 then raise exception 'FAILED: an import did not store its sized balance'; end if;
    perform public.import_trades(jsonb_build_object('accountId', acc_bt, 'fileName', 'r2.csv', 'blocked', 0, 'backtestSessionId', s3,
      'trades', jsonb_build_array(trade || '{"sizedBalance": 5}')));
    if (select sized_balance from public.trades where position_id = '8000055' and user_id = a) is distinct from 100000 then raise exception 'FAILED: a merge moved the sized balance'; end if;
    msg := null;
    begin
      perform public.save_backtest_session(s3, sess || '{"name": "Import only", "risk_pct": 0.5}', v);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from 'A session with trades keeps its risk per trade and cost per unit.' then raise exception 'FAILED: an import-only session changed its sizing (%)', msg; end if;
    raise exception 'UNDO_IMPORT_BALANCE';
  exception when others then
    if sqlerrm <> 'UNDO_IMPORT_BALANCE' then raise exception 'FAILED: the import''s sized balance (%)', sqlerrm; end if;
  end;
  -- Only on a session trade (an older backtest trade has none), and only a positive number.
  ok := false;
  begin
    perform public.save_trade(good || jsonb_build_object('id', t_old, 'sizedBalance', 100000), (select rev from public.trades where id = t_old));
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: an older trade with no session took a sized balance'; end if;
  for tc in select * from (values
      (good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc_live, 'sizedBalance', 100000)),
      (good || jsonb_build_object('id', gen_random_uuid(), 'backtestSessionId', s1, 'sizedBalance', 0)),
      (good || jsonb_build_object('id', gen_random_uuid(), 'backtestSessionId', s1, 'sizedBalance', 0.004)),
      (good || jsonb_build_object('id', gen_random_uuid(), 'backtestSessionId', s1, 'sizedBalance', '100000')),
      (good || jsonb_build_object('id', gen_random_uuid(), 'backtestSessionId', s1, 'sizedBalance', null))) c(doc) loop
    ok := false;
    begin
      perform public.save_trade(tc.doc, 0);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: a bad or misplaced sized balance was accepted (%)', tc.doc -> 'sizedBalance'; end if;
  end loop;
  perform set_config('role', 'postgres', true);
  ok := false;
  begin
    update public.trades set sized_balance = 100000 where id = t_live;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a live trade took a sized balance'; end if;
  perform set_config('role', 'authenticated', true);

  -- Archived: read only, no new trades; restored, it takes them again.
  v := public.set_backtest_session_archived(s1, true, 2);
  if v <> 3 or public.set_backtest_session_archived(s1, true, 3) <> 3 then raise exception 'FAILED: archiving (rev %)', v; end if;
  msg := null;
  begin
    perform public.save_backtest_session(s1, sess, 3);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This session is archived. Restore it to change it.' then raise exception 'FAILED: an archived session changed (%)', msg; end if;
  msg := null;
  begin
    perform public.save_trade(good || jsonb_build_object('id', gen_random_uuid(), 'backtestSessionId', s1), 0);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This session is archived. Restore it to add trades.' then raise exception 'FAILED: a trade joined an archived session (%)', msg; end if;
  v := public.set_backtest_session_archived(s1, false, 3);
  ok := false;
  begin
    perform public.set_backtest_session_archived(s1, true, 3);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale archive was accepted'; end if;

  -- Import: a backtest account imports into a session; new trades take its model; the import records it.
  trade := good || jsonb_build_object('modelId', null, 'positionId', '8000001', 'legs', jsonb_build_array(
    jsonb_build_object('side', 'sell', 'at', '2026-01-07T08:00:00Z', 'price', 1.08425, 'lots', 10, 'commission', 25, 'swap', 0),
    jsonb_build_object('side', 'buy', 'at', '2026-01-07T09:00:00Z', 'price', 1.08225, 'lots', 10, 'commission', 25, 'swap', 0, 'dedupeKey', '8000001|2026-01-07T09:00:00.000Z|10')));
  file := jsonb_build_object('accountId', acc_bt, 'fileName', 'replay.csv', 'blocked', 0, 'trades', jsonb_build_array(trade || jsonb_build_object('id', gen_random_uuid())));
  for tc in
    select * from (values
      ('no session', file, 'Choose a backtest session for this import.'),
      ('other account', file || jsonb_build_object('accountId', acc_bt2, 'backtestSessionId', s1,
         'trades', jsonb_build_array(trade || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc_bt2))), 'This session belongs to another account.'),
      ('live account', file || jsonb_build_object('accountId', acc_live, 'backtestSessionId', s1,
         'trades', jsonb_build_array(trade || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc_live))), 'Only a backtest account''s trades belong to a session.')
    ) c(label, doc, want)
  loop
    msg := null;
    begin
      perform public.import_trades(tc.doc);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.want then raise exception 'FAILED: import %: "%"', tc.label, msg; end if;
  end loop;
  -- An import never stores an exit reason, even one in the payload (0032).
  imp := public.import_trades(jsonb_set(file, '{trades,0,exitReason}', '"stop"') || jsonb_build_object('backtestSessionId', s1));
  if exists (select 1 from public.trades where import_id = imp and exit_reason is not null) then raise exception 'FAILED: an import stored an exit reason'; end if;
  if (select backtest_session_id from public.imports where id = imp) is distinct from s1
    or (select count(*) from public.trades where import_id = imp and backtest_session_id = s1 and model_id = mdl) <> 1 then
    raise exception 'FAILED: the session import was recorded wrong';
  end if;
  -- A new close joins the position's trade in its own session; from another session it is refused.
  file := jsonb_set(file, '{trades,0,legs}', jsonb_build_array((trade -> 'legs' -> 0) || '{"lots": 15}', trade -> 'legs' -> 1,
    (trade -> 'legs' -> 1) || '{"lots": 5, "at": "2026-01-07T09:30:00Z", "dedupeKey": "8000001|2026-01-07T09:30:00.000Z|5"}'));
  msg := null;
  begin
    perform public.import_trades(file || jsonb_build_object('backtestSessionId', s2));
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Position 8000001: this position is in another session.' then raise exception 'FAILED: a close joined another session''s trade (%)', msg; end if;
  -- 0041: a balance the import gave an older session trade goes with it on Undo.
  perform set_config('role', 'postgres', true);
  update public.trades set sized_balance = null where position_id = '8000001' and backtest_session_id = s1;
  perform set_config('role', 'authenticated', true);
  select (file -> 'trades' -> 0 ->> 'gross')::numeric - sum((l.value ->> 'commission')::numeric + (l.value ->> 'swap')::numeric) into v_net from jsonb_array_elements(file -> 'trades' -> 0 -> 'legs') l;
  imp2 := public.import_trades(jsonb_set(file, '{trades,0}', (file -> 'trades' -> 0) || jsonb_build_object('sizedBalance', 104000, 'net', v_net,
    'r', v_net / (file -> 'trades' -> 0 ->> 'risk')::numeric)) || jsonb_build_object('backtestSessionId', s1));
  if (select sized_balance from public.trades where position_id = '8000001' and backtest_session_id = s1) is distinct from 104000 then raise exception 'FAILED: the merge stored no balance'; end if;
  perform public.undo_import(imp2);
  if (select sized_balance from public.trades where position_id = '8000001' and backtest_session_id = s1) is not null then raise exception 'FAILED: Undo kept the import''s balance'; end if;
  -- Undo of a session import takes its trade away (the session stays).
  imp2 := public.import_trades(jsonb_set(file, '{trades,0,positionId}', '"8000009"') || jsonb_build_object('backtestSessionId', s1,
    'trades', jsonb_build_array((file -> 'trades' -> 0) || jsonb_build_object('id', gen_random_uuid(), 'positionId', '8000009', 'legs', jsonb_build_array(
      trade -> 'legs' -> 0, (trade -> 'legs' -> 1) || '{"dedupeKey": "8000009|x"}')))));
  if (select count(*) from public.trades where import_id = imp2 and backtest_session_id = s1) <> 1 then raise exception 'FAILED: the second session import'; end if;
  -- An archived session is read-only for Undo too, until it is restored (set directly, so its rev stays).
  perform set_config('role', 'postgres', true);
  update public.backtest_sessions set archived_at = now() where id = s1;
  perform set_config('role', 'authenticated', true);
  msg := null;
  begin
    perform public.undo_import(imp2);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This session is archived. Restore it to undo this import.' then raise exception 'FAILED: Undo in an archived session (%)', msg; end if;
  if (select count(*) from public.trades where import_id = imp2) <> 1 then raise exception 'FAILED: the refused Undo removed a trade'; end if;
  perform set_config('role', 'postgres', true);
  update public.backtest_sessions set archived_at = null where id = s1;
  perform set_config('role', 'authenticated', true);
  perform public.undo_import(imp2);
  if exists (select 1 from public.trades where import_id = imp2) or not exists (select 1 from public.backtest_sessions where id = s1) then
    raise exception 'FAILED: Undo of a session import';
  end if;
  -- A live account still imports with no session.
  perform public.import_trades(file || jsonb_build_object('accountId', acc_live,
    'trades', jsonb_build_array(trade || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc_live))));

  -- Guardrail 6 on every path (save_review included): a session trade's model and session never change.
  perform set_config('role', 'postgres', true);
  msg := null;
  begin
    update public.trades set model_id = mdl2 where id = t1;
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A session''s trades use its model.' then raise exception 'FAILED: a session trade changed model (%)', msg; end if;
  msg := null;
  begin
    update public.trades set backtest_session_id = null where id = t1;
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A trade stays in its session.' then raise exception 'FAILED: a trade left its session (%)', msg; end if;
  msg := null;
  begin
    update public.trades set model_id = null, discretionary = true where id = t1;
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A session''s trades use its model.' then raise exception 'FAILED: a session trade lost its model (%)', msg; end if;
  -- Guardrail 4, and backtest never mixes with live: through the user's own column grants (as
  -- authenticated, so the trigger runs under RLS), by the account's type or the type's flag.
  perform set_config('role', 'authenticated', true);
  for tc in select * from (values
    (format('update public.accounts set account_type_id = %L where id = %L', ty_live, acc_bt), 'This account has trades or sessions, so it stays a backtest account.'),
    (format('update public.accounts set account_type_id = %L where id = %L', ty_bt, acc_live), 'This account has trades or sessions, so it stays a live account.'),
    (format('update public.account_types set is_backtest = false where id = %L', ty_bt), 'Accounts of this type have trades or sessions, so it stays a backtest type.'),
    (format('update public.account_types set is_backtest = true where id = %L', ty_live), 'Accounts of this type have trades or sessions, so it stays a live type.')) c(q, want) loop
    msg := null;
    begin
      execute tc.q;
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.want then raise exception 'FAILED: "%" gave "%"', tc.q, msg; end if;
  end loop;
  -- With neither trades nor sessions an account, or a type, may still change side.
  update public.accounts set account_type_id = ty_live where id = acc_bt2;
  update public.accounts set account_type_id = ty_bt where id = acc_bt2;
  update public.account_types set is_backtest = true where id = ty_live2;
  update public.account_types set is_backtest = false where id = ty_live2;
  -- A model a session uses can't be deleted.
  perform set_config('role', 'postgres', true);
  update public.models set archived_at = now() where id = mdl2;
  perform set_config('role', 'authenticated', true);
  msg := null;
  begin
    perform public.delete_model(mdl2);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Backtest sessions use this model, so it stays archived.' then raise exception 'FAILED: a session''s model was deleted (%)', msg; end if;
  -- New trades refused while the session's model is archived.
  msg := null;
  begin
    perform public.save_trade(good || jsonb_build_object('id', gen_random_uuid(), 'modelId', mdl2, 'backtestSessionId', s2), 0);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This model is archived. Restore it, or pick another model.' then raise exception 'FAILED: an archived model''s session took a trade (%)', msg; end if;
  msg := null;
  begin
    perform public.import_trades(file || jsonb_build_object('backtestSessionId', s2, 'trades', jsonb_build_array(trade || jsonb_build_object('id', gen_random_uuid(), 'positionId', '8000002',
      'legs', jsonb_build_array(trade -> 'legs' -> 0, (trade -> 'legs' -> 1) || '{"dedupeKey": "8000002|x"}')))));
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Position 8000002: This session''s model is archived. Restore it to add trades.' then raise exception 'FAILED: an import into an archived model''s session (%)', msg; end if;
  msg := null;
  begin
    perform public.save_backtest_session(s3, sess || jsonb_build_object('model_id', mdl2), 0);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This model is archived. Restore it, or pick another model.' then raise exception 'FAILED: a session on an archived model (%)', msg; end if;

  -- Notebook: Backtesting, one note per session; only session notes there.
  perform public.ensure_notebook();
  perform public.ensure_notebook();
  if (select count(*) from public.note_folders where kind = 'backtest') <> 1 then raise exception 'FAILED: Backtesting was added twice'; end if;
  select id into f_bt from public.note_folders where kind = 'backtest';
  select id into f_free from public.note_folders where kind = 'free';
  if f_bt is null or (select name from public.note_folders where id = f_bt) <> 'Backtesting' then raise exception 'FAILED: no Backtesting folder'; end if;
  v := public.save_note(n1, jsonb_build_object('folder_id', f_bt, 'trade_id', null, 'backtest_session_id', s1, 'title', 'Jan', 'body', body), 0);
  if v <> 1 or (select backtest_session_id from public.notes where id = n1) is distinct from s1 then raise exception 'FAILED: the session note'; end if;
  -- An existing note without the key is still saved (the key is optional for every other note).
  perform public.save_note(gen_random_uuid(), jsonb_build_object('folder_id', f_free, 'trade_id', null, 'title', 'Mine', 'body', body), 0);
  for tc in
    select * from (values
      ('second note', jsonb_build_object('folder_id', f_bt, 'trade_id', null, 'backtest_session_id', s1, 'title', '', 'body', body), 'This session already has a note. Reload to open it.'),
      ('in My notes', jsonb_build_object('folder_id', f_free, 'trade_id', null, 'backtest_session_id', s2, 'title', '', 'body', body), 'A session note lives in Backtesting, and only session notes do.'),
      ('no session', jsonb_build_object('folder_id', f_bt, 'trade_id', null, 'title', '', 'body', body), 'A session note lives in Backtesting, and only session notes do.')
    ) c(label, doc, want)
  loop
    msg := null;
    begin
      perform public.save_note(gen_random_uuid(), tc.doc, 0);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.want then raise exception 'FAILED: note %: "%"', tc.label, msg; end if;
  end loop;
  ok := false;
  begin
    perform public.save_note(n1, jsonb_build_object('folder_id', f_bt, 'trade_id', null, 'backtest_session_id', s2, 'title', 'Jan', 'body', body), 1);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a session note moved session'; end if;
  perform public.save_note(n1, jsonb_build_object('folder_id', f_bt, 'trade_id', null, 'backtest_session_id', s1, 'title', 'January', 'body', body), 1);

  -- 0040 replay bookmarks: select only, one per session, a rev, each problem in core's words.
  if not (select c.relrowsecurity from pg_class c join pg_namespace ns on ns.oid = c.relnamespace where ns.nspname = 'public' and c.relname = 'backtest_bookmarks') then
    raise exception 'FAILED: backtest_bookmarks is missing or has RLS off';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'backtest_bookmarks' and (cmd <> 'SELECT' or roles <> '{authenticated}')) then
    raise exception 'FAILED: backtest_bookmarks has a write policy, or a policy for another role';
  end if;
  if has_table_privilege('authenticated', 'public.backtest_bookmarks', 'insert') or has_table_privilege('authenticated', 'public.backtest_bookmarks', 'update')
    or has_table_privilege('authenticated', 'public.backtest_bookmarks', 'delete') or has_table_privilege('anon', 'public.backtest_bookmarks', 'select') then
    raise exception 'FAILED: backtest_bookmarks can be written, or read by anon';
  end if;
  if has_function_privilege('anon', 'public.save_session_bookmark(uuid, integer, jsonb)', 'execute')
    or not has_function_privilege('authenticated', 'public.save_session_bookmark(uuid, integer, jsonb)', 'execute')
    or has_function_privilege('authenticated', 'public.bookmark_wall_problem(text, text)', 'execute')
    or has_function_privilege('authenticated', 'public.bookmark_line_ok(jsonb, integer)', 'execute')
    or has_function_privilege('anon', 'public.bookmark_wall_problem(text, text)', 'execute')
    or has_function_privilege('anon', 'public.bookmark_line_ok(jsonb, integer)', 'execute') then
    raise exception 'FAILED: bookmark function grants';
  end if;
  if exists (select 1 from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
             where ns.nspname = 'public' and pr.proname = 'save_session_bookmark' and (not pr.prosecdef or not ('search_path=""' = any (pr.proconfig) or 'search_path=' = any (pr.proconfig)))) then
    raise exception 'FAILED: save_session_bookmark is not definer with an empty search_path';
  end if;
  bm := '{"at": "2026-03-17T10:35", "zone": "Europe/London", "symbol": "EURUSD", "timeframe": "M5", "chartUrl": "https://www.tradingview.com/chart/abc/",
          "skipped": [{"at": "2026-03-17T09:10", "note": "Sweep with no displacement"}], "next": "Wait for the London sweep", "openTrade": null}';
  v := public.save_session_bookmark(s1, 0, bm);
  if v <> 1 or (select bb.body from public.backtest_bookmarks bb where bb.session_id = s1) <> bm then raise exception 'FAILED: first bookmark (rev %)', v; end if;
  if (select rev from public.backtest_sessions where id = s1) <> 4 then raise exception 'FAILED: a bookmark save bumped the session''s rev'; end if;
  v := public.save_session_bookmark(s1, 1, bm || '{"at": "2026-03-17T11:05", "openTrade": {"direction": "long", "entry": 1.0921, "plan": "Hold to the Asia high"}}');
  if v <> 2 or (select bb.body ->> 'at' from public.backtest_bookmarks bb where bb.session_id = s1) <> '2026-03-17T11:05' then raise exception 'FAILED: bookmark update (rev %)', v; end if;
  -- A stale rev, and a second "first" save, are refused.
  for v in select unnest(array[0, 1, 3]) loop
    ok := false;
    begin
      perform public.save_session_bookmark(s1, v, bm);
    exception when serialization_failure then ok := true; end;
    if not ok then raise exception 'FAILED: a stale bookmark rev % saved', v; end if;
  end loop;
  -- Each problem in core's words (BOOKMARK_PROBLEMS).
  for tc in
    select * from (values
      ('no time', bm || '{"at": "17 Mar"}', 'Give the market date and time you stopped at.'),
      ('31 Feb', bm || '{"at": "2026-02-31T10:00"}', 'Give the market date and time you stopped at.'),
      ('25:00', bm || '{"at": "2026-03-17T25:00"}', 'Give the market date and time you stopped at.'),
      ('skipped hour', bm || '{"at": "2026-03-29T01:30"}', 'That time falls in the hour skipped by a clock change. Pick another minute.'),
      ('unknown zone', bm || '{"zone": "Mars/Base"}', 'The bookmark''s time zone isn''t one we know.'),
      ('not an instrument', bm || '{"symbol": "XAUUSD"}', 'Pick one of this session''s instruments.'),
      ('long timeframe', bm || '{"timeframe": "M5 chart"}', 'A timeframe is up to 8 letters or digits, such as M5 or H1.'),
      ('http link', bm || '{"chartUrl": "http://www.tradingview.com/"}', 'A chart link must start with https:// and be a full web address.'),
      ('javascript link', bm || '{"chartUrl": "javascript:alert(1)"}', 'A chart link must start with https:// and be a full web address.'),
      ('user in link', bm || '{"chartUrl": "https://me:pw@evil.example/"}', 'A chart link must start with https:// and be a full web address.'),
      ('long link', bm || jsonb_build_object('chartUrl', 'https://x.example/' || repeat('a', 490)), 'A chart link must start with https:// and be a full web address.'),
      ('11 skipped', bm || jsonb_build_object('skipped', (select jsonb_agg(jsonb_build_object('at', '2026-03-17T09:10', 'note', 'x')) from generate_series(1, 11))), 'Up to 10 skipped setups.'),
      ('skipped no time', bm || '{"skipped": [{"at": "9:10", "note": "x"}]}', 'Give each skipped setup a time (HH:MM).'),
      ('skipped blank', bm || '{"skipped": [{"at": "2026-03-17T09:10", "note": ""}]}', 'Describe each skipped setup in one line of up to 140 characters.'),
      ('skipped 141', bm || jsonb_build_object('skipped', jsonb_build_array(jsonb_build_object('at', '2026-03-17T09:10', 'note', repeat('é', 141)))), 'Describe each skipped setup in one line of up to 140 characters.'),
      ('next two lines', bm || jsonb_build_object('next', E'a\nb'), 'Next focus is one line of up to 280 characters.'),
      ('next U+2028', bm || jsonb_build_object('next', 'a' || chr(8232) || 'b'), 'Next focus is one line of up to 280 characters.'),
      ('entry 0', bm || '{"openTrade": {"direction": "short", "entry": 0, "plan": "x"}}', 'Give the open trade''s entry as a price above 0.'),
      ('plan 281', bm || jsonb_build_object('openTrade', jsonb_build_object('direction', 'short', 'entry', 1.2, 'plan', repeat('a', 281))), 'The open trade''s plan is one line of up to 280 characters.')
    ) c(label, doc, want)
  loop
    msg := null;
    begin
      perform public.save_session_bookmark(s1, 2, tc.doc::jsonb);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.want then raise exception 'FAILED: bookmark %: "%"', tc.label, msg; end if;
  end loop;
  -- 280 characters of é and 10 skipped setups fit.
  v := public.save_session_bookmark(s1, 2, bm || jsonb_build_object('next', repeat('é', 280),
    'skipped', (select jsonb_agg(jsonb_build_object('at', '2026-03-17T09:10', 'note', repeat('é', 140))) from generate_series(1, 10))));
  if v <> 3 then raise exception 'FAILED: a bookmark at its limits (rev %)', v; end if;
  -- A bad shape is a bad payload: an unknown key, a missing key, a wrong type, a bad side.
  for tc in
    select * from (values
      ('extra key', bm || '{"x": 1}', ''),
      ('missing key', bm - 'next', ''),
      ('at a number', bm || '{"at": 1}', ''),
      ('skipped an object', bm || '{"skipped": {}}', ''),
      ('skipped item extra', bm || '{"skipped": [{"at": "2026-03-17T09:10", "note": "x", "y": 1}]}', ''),
      ('side up', bm || '{"openTrade": {"direction": "up", "entry": 1, "plan": "x"}}', ''),
      ('entry text', bm || '{"openTrade": {"direction": "long", "entry": "1", "plan": "x"}}', '')
    ) c(label, doc, want)
  loop
    ok := false;
    begin
      perform public.save_session_bookmark(s1, 3, tc.doc::jsonb);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: bookmark shape % saved', tc.label; end if;
  end loop;
  ok := false;
  begin
    perform public.save_session_bookmark(s1, -1, bm);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a negative bookmark rev'; end if;
  -- An archived instrument isn't offered, so it can't be bookmarked; a session that isn't yours is not found.
  perform set_config('role', 'postgres', true);
  update public.instruments set archived_at = now() where id = inst;
  perform set_config('role', 'authenticated', true);
  msg := null;
  begin
    perform public.save_session_bookmark(s1, 3, bm);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Pick one of this session''s instruments.' then raise exception 'FAILED: an archived instrument bookmarked (%)', msg; end if;
  perform set_config('role', 'postgres', true);
  update public.instruments set archived_at = null where id = inst;
  perform set_config('role', 'authenticated', true);
  ok := false;
  begin
    perform public.save_session_bookmark(gen_random_uuid(), 0, bm);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: a bookmark on no session'; end if;
  -- An archived session keeps its bookmark, read only.
  v := public.set_backtest_session_archived(s1, true, 4);
  msg := null;
  begin
    perform public.save_session_bookmark(s1, 3, bm);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This session is archived. Restore it to change it.' then raise exception 'FAILED: an archived session''s bookmark changed (%)', msg; end if;
  v := public.set_backtest_session_archived(s1, false, v);
  if (select rev from public.backtest_bookmarks where session_id = s1) <> 3 then raise exception 'FAILED: archiving moved the bookmark'; end if;
  -- No direct writes.
  ok := false;
  begin
    update public.backtest_bookmarks bb set body = bm where bb.session_id = s1;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a bookmark was updated directly'; end if;
  ok := false;
  begin
    insert into public.backtest_bookmarks values (s2, a, bm, 1, now());
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a bookmark was inserted directly'; end if;
  -- A second session's bookmark, removed with its session.
  perform public.save_backtest_session(s4, sess || jsonb_build_object('name', 'Bookmarked'), 0);
  perform public.save_session_bookmark(s4, 0, bm);
  perform set_config('role', 'postgres', true);
  delete from public.backtest_sessions where id = s4;
  if exists (select 1 from public.backtest_bookmarks where session_id = s4) then raise exception 'FAILED: a bookmark survived its session'; end if;
  perform set_config('role', 'authenticated', true);

  -- User B sees none of A's sessions and can't touch them.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.backtest_sessions;
  if n <> 0 then raise exception 'FAILED: user B can see % of A''s sessions', n; end if;
  ok := false;
  begin
    perform public.save_backtest_session(s1, sess || jsonb_build_object('account_id', acc_b), 4);
  exception when serialization_failure or invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: B changed A''s session'; end if;
  ok := false;
  begin
    perform public.save_backtest_session(s1, sess || jsonb_build_object('account_id', acc_b), 0);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: B took A''s session id'; end if;
  ok := false;
  begin
    perform public.set_backtest_session_archived(s1, true, 4);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: B archived A''s session'; end if;
  -- B sees and saves no bookmark of A's.
  if exists (select 1 from public.backtest_bookmarks) then raise exception 'FAILED: user B can see A''s bookmark'; end if;
  ok := false;
  begin
    perform public.save_session_bookmark(s1, 3, bm);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: B saved A''s bookmark'; end if;
  perform set_config('role', 'postgres', true);
  insert into public.instruments (id, user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount)
    values (gen_random_uuid(), b, 'EURUSD', 'EUR/USD', 'forex', 0.0001, 'fixed', 10);
  perform set_config('role', 'authenticated', true);
  ok := false;
  begin
    perform public.save_trade(good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc_b, 'modelId', null, 'discretionary', true,
      'instrumentId', (select id from public.instruments where user_id = b), 'backtestSessionId', s1), 0);
  exception when invalid_parameter_value or check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: B saved a trade into A''s session'; end if;
  ok := false;
  begin
    perform public.import_trades(file || jsonb_build_object('accountId', acc_b, 'backtestSessionId', s1, 'trades', '[]'::jsonb));
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: B imported into A''s session'; end if;
  perform public.ensure_notebook();
  ok := false;
  begin
    perform public.save_note(gen_random_uuid(), jsonb_build_object('folder_id', (select id from public.note_folders where kind = 'backtest'), 'trade_id', null,
      'backtest_session_id', s1, 'title', '', 'body', body), 0);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: B wrote a note on A''s session'; end if;

  -- Signed out: refused.
  perform set_config('request.jwt.claims', '', true);
  ok := false;
  begin
    perform public.save_backtest_session(gen_random_uuid(), sess, 0);
  exception when others then ok := true; end;
  if not ok then raise exception 'FAILED: a signed-out call saved a session'; end if;

  -- Anon reads nothing.
  perform set_config('role', 'anon', true);
  ok := false;
  begin
    select count(*) into n from public.backtest_sessions;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could read sessions'; end if;

  -- Removing a user takes their sessions, session trades and notes with them.
  perform set_config('role', 'postgres', true);
  delete from auth.users where id in (a, b);
  if exists (select 1 from public.backtest_sessions where user_id in (a, b)) or exists (select 1 from public.trades where user_id in (a, b)) then
    raise exception 'FAILED: a session or trade survived its user';
  end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
