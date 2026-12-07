-- Checks for migration 0016 (trading settings and instruments). One DO block: it creates two
-- throwaway users, runs every check, then ALWAYS raises an exception, so Postgres rolls everything
-- back.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/settings_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.
-- Any other message, including one starting FAILED:, is a failure.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  i1 uuid := gen_random_uuid();
  i2 uuid := gen_random_uuid();
  i3 uuid := gen_random_uuid();
  good jsonb;
  bad jsonb;
  rows jsonb;
  setup jsonb;
  v integer;
  n integer;
  ok boolean;
  msg text;
  tc record;
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');

  -- Catalog: RLS on, select-only, helpers closed, the RPCs for signed-in users only.
  if (select count(*) from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
      where ns.nspname = 'public' and c.relname in ('trading_settings', 'instruments') and c.relrowsecurity) <> 2 then
    raise exception 'FAILED: a 0016 table is missing or has RLS off';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('trading_settings', 'instruments') and cmd <> 'SELECT') then
    raise exception 'FAILED: a 0016 table has a write policy';
  end if;
  if has_table_privilege('authenticated', 'public.trading_settings', 'insert') or has_table_privilege('authenticated', 'public.trading_settings', 'update')
    or has_table_privilege('authenticated', 'public.trading_settings', 'delete') or has_table_privilege('authenticated', 'public.instruments', 'insert')
    or has_table_privilege('authenticated', 'public.instruments', 'update') or has_table_privilege('authenticated', 'public.instruments', 'delete')
    or has_table_privilege('anon', 'public.trading_settings', 'select') or has_table_privilege('anon', 'public.instruments', 'select') then
    raise exception 'FAILED: a 0016 table can be written by users, or read by anon';
  end if;
  if exists (
    select 1 from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
    where ns.nspname = 'public' and (pr.proname like 'settings\_%' or pr.proname like 'instrument\_%')
      and (has_function_privilege('authenticated', pr.oid, 'execute') or has_function_privilege('anon', pr.oid, 'execute'))
  ) then
    raise exception 'FAILED: a settings helper can be run by users';
  end if;
  if (select count(*) from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
      where ns.nspname = 'public' and pr.proname in ('save_trading_settings', 'save_instruments', 'apply_setup')
        and has_function_privilege('authenticated', pr.oid, 'execute') and not has_function_privilege('anon', pr.oid, 'execute')) <> 3 then
    raise exception 'FAILED: the 3 RPCs are not open to signed-in users only';
  end if;
  if exists (select 1 from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
             where ns.nspname = 'public' and pr.proname in ('save_trading_settings', 'save_instruments', 'apply_setup')
               and not (pr.prosecdef and pr.proconfig @> array['search_path=""'])) then
    raise exception 'FAILED: an RPC is not security definer with an empty search_path';
  end if;

  -- A valid settings document, London/NY-shaped.
  good := jsonb_build_object(
    'timeZone', 'Europe/London', 'anchorZone', 'America/New_York',
    'risk', jsonb_build_object('maxRiskPct', 1, 'discretionRiskPct', 0.5, 'dailyStopPct', -2, 'maxTradesPerDay', 3, 'maxOpenRiskPct', 1,
      'drawdown', jsonb_build_object('triggerPct', -5, 'reducedRiskPct', 0.5, 'restoreFraction', 0.5), 'orderType', 'limit', 'stopNeverWidened', true),
    'sessions', jsonb_build_array(
      jsonb_build_object('id', 'london', 'label', 'London', 'start', 420, 'end', 600, 'entriesAllowed', true),
      jsonb_build_object('id', 'lull', 'label', 'London Lull', 'start', 600, 'end', 720, 'entriesAllowed', false),
      jsonb_build_object('id', 'newYork', 'label', 'New York', 'start', 720, 'end', 960, 'entriesAllowed', true)),
    'executionWindows', jsonb_build_array(
      jsonb_build_object('id', '7 - 8am', 'label', '7 - 8am', 'sessionId', 'london', 'start', 420, 'end', 480)),
    'news', jsonb_build_object(
      'releases', jsonb_build_array(jsonb_build_object('key', 'us-cpi', 'mode', 'session', 'minutes', null),
                                    jsonb_build_object('key', 'us-pce', 'mode', 'window', 'minutes', 15)),
      'cancelPendingMinutesBefore', 15,
      'lateRelease', jsonb_build_object('fromSessionId', 'lull', 'blocksSessionId', 'newYork')));

  -- User A ------------------------------------------------------------------------------------
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- No row before the first save.
  if exists (select 1 from public.trading_settings) then raise exception 'FAILED: a settings row exists before any save'; end if;

  -- Each problem, in core's words (23514), and nothing is written.
  for tc in select * from (values
    ('risk', jsonb_set(good, '{risk,maxRiskPct}', '0'), 'Risk per trade must be above 0% and at most 100%.'),
    ('discretion above max', jsonb_set(good, '{risk,discretionRiskPct}', '2'), 'Discretionary risk can''t be above your risk per trade.'),
    ('daily stop', jsonb_set(good, '{risk,dailyStopPct}', '2'), 'The daily stop must be a loss of more than 0% and at most 100%.'),
    ('trades', jsonb_set(good, '{risk,maxTradesPerDay}', '2.5'), 'Trades per day must be a whole number from 1 to 100.'),
    ('drawdown needs max', jsonb_set(good, '{risk,maxRiskPct}', 'null'), 'The drawdown rule needs a risk per trade to return to. Turn Risk per trade on.'),
    ('reduced', jsonb_set(good, '{risk,drawdown,reducedRiskPct}', '1'), 'The reduced risk must be below your risk per trade.'),
    ('restore', jsonb_set(good, '{risk,drawdown,restoreFraction}', '0'), 'Recover more than 0% and at most 100% of the drawdown.'),
    ('zone', jsonb_set(good, '{timeZone}', '"posix/Europe/London"'), '"posix/Europe/London" is not a time zone.'),
    ('same anchor', jsonb_set(good, '{anchorZone}', '"Europe/London"'), 'Anchor to a different time zone, or turn the anchor off.'),
    ('Q114', jsonb_set(good, '{timeZone}', '"Australia/Sydney"'),
      'Australia/Sydney keeps summer time in January, so sessions can''t be anchored here. Turn the anchor off and write the times in your own zone.'),
    ('blank session', jsonb_set(good, '{sessions,0,label}', '"  "'), 'Session 1 needs a name.'),
    ('long name', jsonb_set(good, '{sessions,0,label}', to_jsonb(repeat('x', 41))), repeat('x', 41) || ': the name is longer than 40 characters.'),
    ('session clock', jsonb_set(good, '{sessions,0,end}', '1440'), 'London: start and end must be times of day.'),
    ('session overlap', jsonb_set(good, '{sessions,1,start}', '590'), 'London and London Lull overlap.'),
    ('midnight overlap', jsonb_set(jsonb_set(good, '{sessions,2,end}', '480'), '{sessions,2,start}', '1380'), 'London and New York overlap.'),
    ('window outside', jsonb_set(good, '{executionWindows,0,end}', '660'), '7 - 8am must sit inside London.'),
    ('window session', jsonb_set(good, '{executionWindows,0,sessionId}', '"asia"'), '7 - 8am: its session is missing.'),
    ('news key', jsonb_set(good, '{news,releases,0,key}', '"uk-cpi"'), 'Unknown news release "uk-cpi".'),
    ('news twice', jsonb_set(good, '{news,releases,1,key}', '"us-cpi"'), 'CPI is listed twice.'),
    ('news minutes', jsonb_set(good, '{news,releases,1,minutes}', '0'), 'Core PCE: the window is a whole number of minutes from 1 to 240.'),
    ('news mode', jsonb_set(good, '{news,releases,0,mode}', '"block"'), 'CPI: unknown rule.'),
    ('cancel', jsonb_set(good, '{news,cancelPendingMinutesBefore}', '241'), 'Cancel limits a whole number of minutes before, from 0 to 240.'),
    ('late missing', jsonb_set(good, '{news,lateRelease,fromSessionId}', '"asia"'), 'The late-release rule starts from a session you don''t have.'),
    ('late blocks no entries', jsonb_set(good, '{news,lateRelease,blocksSessionId}', '"lull"'),
      'The late-release rule must block a session with entries allowed, not London Lull.'),
    ('late starts first', jsonb_set(good, '{news,lateRelease,blocksSessionId}', '"london"'),
      'The late-release rule can''t block London: it is over by the time London Lull starts.')
  ) v(name, doc, expected) loop
    msg := null;
    begin
      perform public.save_trading_settings(tc.doc, 0);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.expected then
      raise exception 'FAILED: % gave %, expected %', tc.name, coalesce(msg, 'no refusal'), tc.expected;
    end if;
  end loop;
  if exists (select 1 from public.trading_settings) then raise exception 'FAILED: a refused save wrote a row'; end if;

  -- Bad shapes are 22023.
  for tc in select * from (values
    ('extra key', good || '{"x": 1}'::jsonb),
    ('string number', jsonb_set(good, '{risk,maxRiskPct}', '"1"')),
    ('missing anchor', good - 'anchorZone'),
    ('missing late', good #- '{news,lateRelease}'),
    ('order type', jsonb_set(good, '{risk,orderType}', '"market"')),
    ('session start', jsonb_set(good, '{sessions,0,start}', '"7:00"')),
    ('drawdown key', jsonb_set(good, '{risk,drawdown,x}', '1'))
  ) v(name, doc) loop
    ok := false;
    begin
      perform public.save_trading_settings(tc.doc, 0);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: bad shape "%" was not refused', tc.name; end if;
  end loop;

  -- First save inserts (rev 1); a stale rev is 40001; the next save is rev 2.
  v := public.save_trading_settings(good, 0);
  if v <> 1 then raise exception 'FAILED: first rev %', v; end if;
  ok := false;
  begin
    perform public.save_trading_settings(good, 0);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale rev was accepted'; end if;
  v := public.save_trading_settings(jsonb_set(good, '{risk,maxTradesPerDay}', 'null'), 1);
  if v <> 2 or (select max_trades_per_day from public.trading_settings) is not null then raise exception 'FAILED: second save (rev %)', v; end if;
  if (select drawdown_trigger_pct from public.trading_settings) <> -5 or (select sessions -> 2 ->> 'label' from public.trading_settings) <> 'New York'
    or (select news -> 'lateRelease' ->> 'blocksSessionId' from public.trading_settings) <> 'newYork' then
    raise exception 'FAILED: the saved settings do not read back';
  end if;
  -- Drawdown off clears all three columns; minutes are dropped on a non-window rule.
  perform public.save_trading_settings(jsonb_set(jsonb_set(good, '{risk,drawdown}', 'null'), '{news,releases,0,minutes}', '30'), 2);
  if (select drawdown_trigger_pct is not null or drawdown_restore_fraction is not null from public.trading_settings)
    or (select news -> 'releases' -> 0 -> 'minutes' from public.trading_settings) <> 'null'::jsonb then
    raise exception 'FAILED: drawdown off or the minutes of a session rule were kept';
  end if;

  -- No direct writes.
  ok := false;
  begin
    update public.trading_settings set max_risk_pct = 50;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: user A updated settings directly'; end if;
  ok := false;
  begin
    insert into public.instruments (user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount) values (a, 'X', 'X', 'forex', 1, 'fixed', 1);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: user A inserted an instrument directly'; end if;

  -- Instruments: the whole list.
  rows := jsonb_build_array(
    jsonb_build_object('id', i1, 'symbol', 'EURUSD', 'label', 'EUR/USD', 'assetClass', 'forex', 'pipSize', 0.0001, 'pipValue', jsonb_build_object('kind', 'fixed', 'amount', 10), 'archived', false),
    jsonb_build_object('id', i2, 'symbol', 'USDCAD', 'label', 'USD/CAD', 'assetClass', 'forex', 'pipSize', 0.0001, 'pipValue', jsonb_build_object('kind', 'quoteDivided', 'amount', 10), 'archived', false));
  v := public.save_instruments(rows, 0);
  if v <> 1 or (select count(*) from public.instruments) <> 2 then raise exception 'FAILED: first instruments save (rev %)', v; end if;
  ok := false;
  begin
    perform public.save_instruments(rows, 0);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale instruments rev was accepted'; end if;
  -- A saved instrument can't be left out.
  msg := null;
  begin
    perform public.save_instruments(jsonb_build_array(rows -> 0), 1);
  exception when check_violation then msg := sqlerrm; end;
  if msg is null then raise exception 'FAILED: an instrument was dropped from the list'; end if;
  -- Problems in core's words.
  for tc in select * from (values
    ('twice', jsonb_set(rows, '{1,symbol}', '"eurusd"'), 'eurusd is listed twice.'),
    ('symbol', jsonb_set(rows, '{1,symbol}', '"US 30"'), 'US 30: a symbol is 1–20 letters, digits or . _ / -.'),
    ('pip size', jsonb_set(rows, '{1,pipSize}', '0'), 'USDCAD: the pip size must be above 0.'),
    ('pip value', jsonb_set(rows, '{1,pipValue,amount}', '-1'), 'USDCAD: the pip value must be above 0.'),
    ('label', jsonb_set(rows, '{1,label}', '""'), 'USDCAD needs a name.'),
    -- V1.2 P0-2 to P0-4 (0030).
    ('unit', jsonb_set(rows, '{1,unit}', '"bar"'), 'USDCAD: choose a unit.'),
    ('currency', jsonb_set(rows, '{1,pipValue,currency}', '"usd"'), 'USDCAD: a currency is three capital letters, like USD.'),
    ('min size', jsonb_set(jsonb_set(rows, '{1,sizeStep}', '1'), '{1,minSize}', '0.5'), 'USDCAD: the smallest size must be a whole number of size steps, from one step to 1,000,000.'),
    ('commission', jsonb_set(rows, '{1,costs}', '{"commissionPerUnit": 0.00001}'), 'USDCAD: commission per unit must be from 0 to 10,000, with at most 4 decimals.'),
    ('notional', jsonb_set(rows, '{1,costs}', '{"notionalPct": 11}'), 'USDCAD: the % of notional must be from 0 to 10, with at most 4 decimals.')
  ) v(name, doc, expected) loop
    msg := null;
    begin
      perform public.save_instruments(tc.doc, 1);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.expected then
      raise exception 'FAILED: instruments % gave %, expected %', tc.name, coalesce(msg, 'no refusal'), tc.expected;
    end if;
  end loop;
  -- Archive USDCAD with a half-typed value: the saved values stay; then swap order and add one.
  v := public.save_instruments(jsonb_set(jsonb_set(rows, '{1,archived}', 'true'), '{1,pipSize}', '0'), 1);
  if (select archived_at is null or pip_size <> 0.0001 from public.instruments where id = i2) then raise exception 'FAILED: archive kept the typed value or did not archive'; end if;
  v := public.save_instruments(jsonb_build_array(rows -> 1, rows -> 0,
    jsonb_build_object('id', i3, 'symbol', 'US30', 'label', 'Dow', 'assetClass', 'index', 'pipSize', 1, 'pipValue', jsonb_build_object('kind', 'fixed', 'amount', 1), 'archived', true)), v);
  if (select archived_at from public.instruments where id = i2) is not null or (select sort from public.instruments where id = i2) <> 1 then
    raise exception 'FAILED: restore or reorder did not apply';
  end if;
  if exists (select 1 from public.instruments where id = i3) then raise exception 'FAILED: a new row archived before saving was added'; end if;
  if v <> 3 then raise exception 'FAILED: instruments rev %', v; end if;
  -- Two saved rows swap symbols in one save (the deferred one-active-symbol rule allows it).
  v := public.save_instruments(jsonb_build_array(jsonb_set(rows -> 1, '{symbol}', '"EURUSD"'), jsonb_set(rows -> 0, '{symbol}', '"USDCAD"')), v);
  if (select symbol from public.instruments where id = i1) <> 'USDCAD' or (select symbol from public.instruments where id = i2) <> 'EURUSD' then
    raise exception 'FAILED: a symbol swap did not save';
  end if;
  -- A reorder alone leaves each row's own rev alone.
  n := (select rev from public.instruments where id = i1);
  v := public.save_instruments(jsonb_build_array(jsonb_set(rows -> 0, '{symbol}', '"USDCAD"'), jsonb_set(rows -> 1, '{symbol}', '"EURUSD"')), v);
  if (select rev from public.instruments where id = i1) <> n then raise exception 'FAILED: a reorder bumped a row''s rev'; end if;
  -- V1.2 P0-2 to P0-4 (0030): the spec, the pip value's currency and the costs save, and move the row's rev.
  v := public.save_instruments(jsonb_build_array(
    jsonb_set(rows -> 0, '{symbol}', '"USDCAD"') || jsonb_build_object('assetClass', 'future', 'unit', 'contract', 'stepName', 'tick', 'sizeStep', 1, 'minSize', 2,
      'pipValue', jsonb_build_object('kind', 'fixed', 'amount', 12.5, 'currency', 'EUR'),
      'costs', jsonb_build_object('commissionPerUnit', 4.5, 'feePerTrade', 1.25, 'notionalPct', 0.0005)),
    jsonb_set(rows -> 1, '{symbol}', '"EURUSD"')), v);
  if (select (asset_class, unit, step_name, size_step, min_size, pip_value_currency, commission_per_unit, fee_per_trade, notional_pct, rev > n)
             is distinct from ('future'::text, 'contract'::text, 'tick'::text, 1::numeric, 2::numeric, 'EUR'::text, 4.5::numeric, 1.25::numeric, 0.0005::numeric, true)
      from public.instruments where id = i1) then
    raise exception 'FAILED: the contract spec, currency and costs did not save';
  end if;
  -- Absent keys write the defaults (a lot in pips, 0.01 step, USD, no costs).
  if (select (unit, step_name, size_step, min_size, pip_value_currency, commission_per_unit) is distinct from ('lot'::text, 'pip'::text, 0.01::numeric, 0.01::numeric, 'USD'::text, null::numeric)
      from public.instruments where id = i2) then
    raise exception 'FAILED: an instrument with no spec did not take the defaults';
  end if;
  -- Bad instrument lists are 22023.
  for tc in select * from (values
    ('not an array', '{}'::jsonb),
    ('no id', jsonb_build_array((rows -> 0) - 'id')),
    ('upper-case id twice', jsonb_build_array(rows -> 0, jsonb_set(rows -> 0, '{id}', to_jsonb(upper(i1::text))))),
    ('bad kind', jsonb_build_array(jsonb_set(rows -> 0, '{pipValue,kind}', '"x"')))
  ) v(name, doc) loop
    ok := false;
    begin
      perform public.save_instruments(tc.doc, v);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: bad instruments "%" were not refused', tc.name; end if;
  end loop;

  -- Signed in as nobody (no sub): 28000.
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated')::text, true);
  ok := false;
  begin
    perform public.save_trading_settings(good, 0);
  exception when invalid_authorization_specification then ok := true; end;
  if not ok then raise exception 'FAILED: a call with no user was not refused with 28000'; end if;

  -- User B -------------------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  if exists (select 1 from public.trading_settings) or exists (select 1 from public.instruments) then
    raise exception 'FAILED: user B can read A''s settings or instruments';
  end if;
  ok := false;
  begin
    perform public.save_instruments(jsonb_build_array(rows -> 0), 0);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: user B wrote over A''s instrument id'; end if;

  -- Instruments first (baseline row, settings rev 0), then the setup still applies the settings.
  v := public.save_instruments(jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'symbol', 'EURUSD', 'label', 'Euro', 'assetClass', 'forex',
    'pipSize', 0.0001, 'pipValue', jsonb_build_object('kind', 'fixed', 'amount', 10), 'archived', false)), 0);
  if v <> 1 or (select rev from public.trading_settings) <> 0 or (select time_zone from public.trading_settings) <> 'UTC' then
    raise exception 'FAILED: the baseline row after instruments first';
  end if;
  setup := jsonb_build_object('key', 'london-ny-fx', 'models', '[]'::jsonb, 'trading', jsonb_build_object(
    'templateKey', 'london-ny-fx', 'settings', good,
    'instruments', jsonb_build_array((rows -> 0) - 'id' - 'archived', (rows -> 1) - 'id' - 'archived')));
  perform public.apply_setup(setup);
  if (select rev from public.trading_settings) <> 1 or (select template_key from public.trading_settings) <> 'london-ny-fx'
    or (select max_risk_pct from public.trading_settings) <> 1 then
    raise exception 'FAILED: the setup did not apply the settings over a baseline row';
  end if;
  select count(*) into n from public.instruments;
  if n <> 2 or (select label from public.instruments where symbol = 'EURUSD') <> 'Euro' then
    raise exception 'FAILED: the setup added a symbol B already had, or changed it (% rows)', n;
  end if;
  if (select instruments_rev from public.trading_settings) <> 2 then raise exception 'FAILED: the setup did not bump the instruments rev'; end if;
  -- Twice: nothing changes, and B's own settings are never overwritten.
  perform public.save_trading_settings(jsonb_set(good, '{risk,maxRiskPct}', '0.75'), 1);
  perform public.apply_setup(setup);
  if (select max_risk_pct from public.trading_settings) <> 0.75 or (select rev from public.trading_settings) <> 2 or (select count(*) from public.instruments) <> 2
    or (select instruments_rev from public.trading_settings) <> 2 then
    raise exception 'FAILED: a second setup changed B''s settings or instruments';
  end if;

  -- Not signed in ------------------------------------------------------------------------------
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  ok := false;
  begin
    perform public.save_trading_settings(good, 0);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could call save_trading_settings'; end if;
  ok := false;
  begin
    select count(*) into n from public.trading_settings;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could read trading settings'; end if;

  -- Removing a user takes their rows with them.
  perform set_config('role', 'postgres', true);
  delete from auth.users where id in (a, b);
  if exists (select 1 from public.trading_settings where user_id in (a, b)) or exists (select 1 from public.instruments where user_id in (a, b)) then
    raise exception 'FAILED: rows survived their user';
  end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
