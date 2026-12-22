-- Checks for migrations 0018–0020 (trades, fills, imports; 0020 MAE and MFE), 0037 (stop provenance), 0039 (live FX) and 0041 (Undo puts every column back, indexes). One DO block: it creates two throwaway users,
-- runs every check, then ALWAYS raises an exception, so Postgres rolls everything back.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/trades_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.
-- Any other message, including one starting FAILED:, is a failure.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  ta uuid := gen_random_uuid();
  acc uuid := gen_random_uuid();
  acc_b uuid := gen_random_uuid();
  inst uuid := gen_random_uuid();
  inst_b uuid := gen_random_uuid();
  mdl uuid := gen_random_uuid();
  t1 uuid := gen_random_uuid();
  t2 uuid := gen_random_uuid();
  t3 uuid := gen_random_uuid();
  imp1 uuid;
  imp2 uuid;
  good jsonb;
  missed jsonb;
  trade jsonb;
  file jsonb;
  v integer;
  n integer;
  ok boolean;
  msg text;
  tc record;
  acc2 uuid := gen_random_uuid();
  imp3 uuid;
  imp4 uuid;
  t_x uuid;
  t_imp uuid;
  imp5 uuid;
  t_s uuid;
  t_n uuid;
  confirmation jsonb;
  was jsonb;
  now_is jsonb;
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');

  -- Catalog: RLS on, select-only, helpers closed, the RPCs for signed-in users only.
  if (select count(*) from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
      where ns.nspname = 'public' and c.relname in ('trades', 'trade_legs', 'imports') and c.relrowsecurity) <> 3 then
    raise exception 'FAILED: a 0018 table is missing or has RLS off';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('trades', 'trade_legs', 'imports') and cmd <> 'SELECT') then
    raise exception 'FAILED: a 0018 table has a write policy';
  end if;
  for tc in select unnest(array['public.trades', 'public.trade_legs', 'public.imports']) t loop
    if has_table_privilege('authenticated', tc.t, 'insert') or has_table_privilege('authenticated', tc.t, 'update')
      or has_table_privilege('authenticated', tc.t, 'delete') or has_table_privilege('anon', tc.t, 'select') then
      raise exception 'FAILED: % can be written by users, or read by anon', tc.t;
    end if;
  end loop;
  if exists (
    select 1 from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
    where ns.nspname = 'public' and pr.proname like 'trade\_%'
      and (has_function_privilege('authenticated', pr.oid, 'execute') or has_function_privilege('anon', pr.oid, 'execute'))
  ) or has_function_privilege('authenticated', 'public.trades_stop_source()', 'execute') then
    raise exception 'FAILED: a trade helper can be run by users';
  end if;
  if has_sequence_privilege('authenticated', 'public.imports_seq_seq', 'usage') or has_sequence_privilege('anon', 'public.imports_seq_seq', 'usage') then
    raise exception 'FAILED: the imports sequence is open to users';
  end if;
  if (select count(*) from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
      where ns.nspname = 'public' and pr.proname in ('save_trade', 'set_trade_archived', 'import_trades', 'undo_import', 'delete_model', 'set_trade_excursion', 'confirm_trade_stops', 'set_trade_stop')
        and has_function_privilege('authenticated', pr.oid, 'execute') and not has_function_privilege('anon', pr.oid, 'execute')
        and pr.prosecdef and pr.proconfig @> array['search_path=""']) <> 8 then
    raise exception 'FAILED: the 8 RPCs are not definer functions open to signed-in users only';
  end if;

  -- Each user's account, instrument and model (written as postgres; their own RPCs are tested elsewhere).
  insert into public.account_types (id, user_id, name) values (ta, a, 'Evaluation');
  insert into public.accounts (id, user_id, account_type_id, name, currency, initial_balance, base_balance, start_date)
    values (acc, a, ta, 'A account', 'USD', 100000, 100000, '2026-11-01');
  insert into public.account_types (id, user_id, name) select gen_random_uuid(), b, 'Evaluation';
  insert into public.accounts (id, user_id, account_type_id, name, currency, initial_balance, base_balance, start_date)
    select acc_b, b, id, 'B account', 'USD', 50000, 50000, '2026-11-01' from public.account_types where user_id = b;
  insert into public.instruments (id, user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount)
    values (inst, a, 'EURUSD', 'EUR/USD', 'forex', 0.0001, 'fixed', 10), (inst_b, b, 'EURUSD', 'EUR/USD', 'forex', 0.0001, 'fixed', 10);
  insert into public.models (id, user_id, name, slug) values (mdl, a, 'SLQ', 'slq');

  -- 19 Nov: short 10 lots at 1.08425, stop 1.08525, out at 1.08225; $50 commission; +1.95R.
  good := jsonb_build_object(
    'id', t1, 'accountId', acc, 'instrumentId', inst, 'modelId', mdl, 'discretionary', false, 'direction', 'short',
    'tradeType', 'live', 'noStop', false, 'stop', 1.08525, 'target', 1.08225, 'entry', null, 'openedAt', null,
    'gross', 2000, 'net', 1950, 'risk', 1000, 'r', 1.95, 'rStatus', 'ok', 'plannedR', 2, 'pips', 20,
    'session', 'london', 'window', '8 - 9am',
    'legs', jsonb_build_array(
      jsonb_build_object('side', 'sell', 'at', '2026-11-19T08:42:00Z', 'price', 1.08425, 'lots', 10, 'commission', 25, 'swap', 0),
      jsonb_build_object('side', 'buy', 'at', '2026-11-19T09:57:00Z', 'price', 1.08225, 'lots', 10, 'commission', 25, 'swap', 0)));
  missed := good || jsonb_build_object('id', t2, 'tradeType', 'missed', 'entry', 1.08425, 'openedAt', '2026-11-19T08:20:00Z',
    'gross', null, 'net', null, 'risk', null, 'r', null, 'rStatus', 'missed', 'pips', null, 'legs', '[]'::jsonb);

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- No direct writes.
  ok := false;
  begin
    insert into public.trades (account_id, instrument_id, symbol, direction, opened_at, closed_at, entry, lots, gross, net, r_status)
    values (acc, inst, 'EURUSD', 'long', now(), now(), 1, 1, 0, 0, 'no-stop');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a user could insert a trade directly'; end if;

  -- A good trade saves; the fills decide the times, entry, exit, lots and costs; the result is on R.
  v := public.save_trade(good, 0);
  if v <> 1 then raise exception 'FAILED: a new trade saved at rev %', v; end if;
  select count(*) into n from public.trades t where t.id = t1 and t.opened_at = '2026-11-19T08:42:00Z' and t.closed_at = '2026-11-19T09:57:00Z'
    and t.entry = 1.08425 and t.exit = 1.08225 and t.lots = 10 and t.commission = 50 and t.result = 'win' and t.symbol = 'EURUSD' and t.source = 'manual';
  if n <> 1 then raise exception 'FAILED: the saved trade''s figures are wrong'; end if;
  if (select count(*) from public.trade_legs where trade_id = t1) <> 2 then raise exception 'FAILED: the fills were not saved'; end if;
  -- Saved twice (a retry): the same rev, one row.
  if public.save_trade(good, 0) <> 1 or (select count(*) from public.trades) <> 1 then
    raise exception 'FAILED: a repeated save added a second trade';
  end if;
  -- An update at the right rev moves it; a stale rev is refused.
  v := public.save_trade(good || jsonb_build_object('target', 1.08125, 'plannedR', 3), 1);
  if v <> 2 then raise exception 'FAILED: an update gave rev %', v; end if;
  ok := false;
  begin
    perform public.save_trade(good, 1);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale rev was accepted'; end if;
  -- A breakeven trade at exactly +0.1R.
  perform public.save_trade(good || jsonb_build_object('id', t3, 'gross', 150, 'net', 100, 'r', 0.1), 0);
  if (select result from public.trades where id = t3) <> 'breakeven' then raise exception 'FAILED: +0.1R is not breakeven'; end if;

  -- Changing the account's breakeven re-decides its results: +0.1R is a win at ±0.05R, breakeven again at ±0.1R.
  perform set_config('role', 'postgres', true);
  update public.accounts set breakeven_r = 0.05 where id = acc;
  if (select result from public.trades where id = t3) <> 'win' then raise exception 'FAILED: a breakeven change left a stale result'; end if;
  update public.accounts set breakeven_r = 0.1 where id = acc;
  if (select result from public.trades where id = t3) <> 'breakeven' then raise exception 'FAILED: the breakeven change back left a stale result'; end if;
  perform set_config('role', 'authenticated', true);

  -- A missed trade: no fills, no money.
  perform public.save_trade(missed, 0);
  if (select trade_type || ':' || coalesce(result, '-') || ':' || (closed_at is null)::text from public.trades where id = t2) <> 'missed:-:true' then
    raise exception 'FAILED: the missed trade was saved wrong';
  end if;

  -- Each problem, in core's words (packages/core/src/trade/save.ts).
  for tc in
    select * from (values
      ('no model', good || jsonb_build_object('id', gen_random_uuid(), 'modelId', null), 'Pick a model, or mark the trade discretionary.'),
      ('no exit', good || jsonb_build_object('id', gen_random_uuid(), 'legs', jsonb_build_array(good -> 'legs' -> 0)), 'A trade needs an entry fill and an exit fill, the entry first.'),
      ('exit first', good || jsonb_build_object('id', gen_random_uuid(), 'legs', jsonb_build_array(
        jsonb_set(good -> 'legs' -> 1, '{at}', '"2026-11-19T08:00:00Z"'), good -> 'legs' -> 0)), 'A trade needs an entry fill and an exit fill, the entry first.'),
      ('lots', good || jsonb_build_object('id', gen_random_uuid(), 'legs', jsonb_build_array(good -> 'legs' -> 0, jsonb_set(good -> 'legs' -> 1, '{lots}', '6'))), 'Exit lots must equal entry lots.'),
      ('no stop', good || jsonb_build_object('id', gen_random_uuid(), 'stop', null), 'Enter a stop, or tick No stop.'),
      ('stop side', good || jsonb_build_object('id', gen_random_uuid(), 'stop', 1.08325), 'The stop must be on the loss side of the entry.'),
      ('target side', good || jsonb_build_object('id', gen_random_uuid(), 'target', 1.08525), 'The target must be on the profit side of the entry.'),
      ('net', good || jsonb_build_object('id', gen_random_uuid(), 'net', 2000), 'Net must equal gross minus commission and swap.'),
      ('r', good || jsonb_build_object('id', gen_random_uuid(), 'r', 2), 'R must equal net ÷ risk.'),
      ('no-stop r', good || jsonb_build_object('id', gen_random_uuid(), 'noStop', true, 'rStatus', 'no-stop'), 'A trade with no usable stop has no R.'),
      ('status vs stop', good || jsonb_build_object('id', gen_random_uuid(), 'risk', null, 'r', null, 'rStatus', 'no-stop'), 'The R status must match the stop.'),
      ('missed fills', missed || jsonb_build_object('id', gen_random_uuid(), 'legs', good -> 'legs'), 'A missed trade has no fills.'),
      ('missed time', missed || jsonb_build_object('id', gen_random_uuid(), 'openedAt', null), 'A missed trade needs its planned entry and time.'),
      ('missed money', missed || jsonb_build_object('id', gen_random_uuid(), 'net', 10), 'A missed trade has no result.')
    ) c(name, doc, expected)
  loop
    msg := null;
    begin
      perform public.save_trade(tc.doc, 0);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.expected then
      raise exception 'FAILED: % gave "%", expected "%"', tc.name, msg, tc.expected;
    end if;
  end loop;

  -- Bad payloads: another user's account or instrument, a de-dupe key on a typed trade, too many fills.
  for tc in
    select * from (values
      ('b account', good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc_b)),
      ('b instrument', good || jsonb_build_object('id', gen_random_uuid(), 'instrumentId', inst_b)),
      ('typed key', good || jsonb_build_object('id', gen_random_uuid(), 'legs', jsonb_build_array(good -> 'legs' -> 0, (good -> 'legs' -> 1) || '{"dedupeKey": "x"}'))),
      ('51 fills', good || jsonb_build_object('id', gen_random_uuid(), 'legs', (select jsonb_agg(good -> 'legs' -> 0) from generate_series(1, 51)))),
      ('bad time', good || jsonb_build_object('id', gen_random_uuid(), 'legs', jsonb_build_array(jsonb_set(good -> 'legs' -> 0, '{at}', '"19/11/2026"'), good -> 'legs' -> 1))),
      ('no modelId key', (good - 'modelId') || jsonb_build_object('id', gen_random_uuid())),
      ('no legs key', (good - 'legs') || jsonb_build_object('id', gen_random_uuid())),
      ('leg with no price', good || jsonb_build_object('id', gen_random_uuid(), 'legs', jsonb_build_array((good -> 'legs' -> 0) - 'price', good -> 'legs' -> 1))),
      ('huge stop', good || jsonb_build_object('id', gen_random_uuid(), 'stop', '1e100000'::jsonb)),
      ('risk 0', good || jsonb_build_object('id', gen_random_uuid(), 'risk', 0)),
      ('infinity', good || jsonb_build_object('id', gen_random_uuid(), 'legs', jsonb_build_array(jsonb_set(good -> 'legs' -> 0, '{at}', '"infinity"'), good -> 'legs' -> 1))),
      ('no zone', good || jsonb_build_object('id', gen_random_uuid(), 'legs', jsonb_build_array(jsonb_set(good -> 'legs' -> 0, '{at}', '"2026-11-19T08:42:00"'), good -> 'legs' -> 1))),
      ('importId in a leg', good || jsonb_build_object('id', gen_random_uuid(), 'legs', jsonb_build_array((good -> 'legs' -> 0) || jsonb_build_object('importId', gen_random_uuid()), good -> 'legs' -> 1)))
    ) c(name, doc)
  loop
    ok := false;
    begin
      perform public.save_trade(tc.doc, 0);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: % was not a bad payload', tc.name; end if;
  end loop;

  -- A different first save under an id already used is a conflict, never dropped silently.
  ok := false;
  begin
    perform public.save_trade(good || jsonb_build_object('target', 1.08025), 0);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a different first save under a used id was accepted'; end if;
  -- A trade stays in its account; a typed trade never gains a de-dupe key.
  perform set_config('role', 'postgres', true);
  insert into public.accounts (id, user_id, account_type_id, name, currency, initial_balance, base_balance, start_date)
    values (acc2, a, ta, 'A second', 'GBP', 100000, 100000, '2026-11-01');
  perform set_config('role', 'authenticated', true);
  for tc in
    select * from (values
      ('moved account', good || jsonb_build_object('accountId', acc2, 'target', 1.08125, 'plannedR', 3)),
      ('typed key', good || jsonb_build_object('target', 1.08125, 'plannedR', 3, 'legs', jsonb_build_array(good -> 'legs' -> 0, (good -> 'legs' -> 1) || '{"dedupeKey": "x"}')))
    ) c(name, doc)
  loop
    ok := false;
    begin
      perform public.save_trade(tc.doc, 2);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: % was not a bad payload', tc.name; end if;
  end loop;
  -- No R for a pip value in another currency only when the currencies really differ (Q115).
  msg := null;
  begin
    perform public.save_trade(good || jsonb_build_object('id', gen_random_uuid(), 'risk', null, 'r', null, 'rStatus', 'no-pip-value'), 0);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This pair''s pip value is in the account''s currency, so the trade has an R.' then
    raise exception 'FAILED: no-pip-value on a same-currency account (%)', msg;
  end if;
  perform public.save_trade(good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc2, 'risk', null, 'r', null, 'rStatus', 'no-pip-value'), 0);
  -- 0039 (Q115): a live trade converted at an ECB rate stores it; a rate that names the wrong currency,
  -- the account's own, or has the wrong shape is refused.
  t_x := gen_random_uuid();
  perform public.save_trade(good || jsonb_build_object('id', t_x, 'accountId', acc2,
    'fx', jsonb_build_object('from', 'USD', 'rate', 0.79, 'date', '2026-11-18', 'source', 'ecb')), 0);
  if (select fx ->> 'rate' from public.trades where id = t_x) is distinct from '0.79' then raise exception 'FAILED: the ECB rate was not stored'; end if;
  for tc in select * from (values
      ('fx from the account currency', good || jsonb_build_object('id', gen_random_uuid(), 'fx', jsonb_build_object('from', 'USD', 'rate', 1, 'date', '2026-11-18', 'source', 'ecb'))),
      ('fx from another currency', good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc2, 'fx', jsonb_build_object('from', 'CAD', 'rate', 0.5, 'date', '2026-11-18', 'source', 'ecb'))),
      ('fx with no source', good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc2, 'fx', jsonb_build_object('from', 'USD', 'rate', 0.79, 'date', '2026-11-18'))),
      ('fx at a rate of 0', good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc2, 'fx', jsonb_build_object('from', 'USD', 'rate', 0, 'date', '2026-11-18', 'source', 'ecb'))),
      ('fx with a bad date', good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc2, 'fx', jsonb_build_object('from', 'USD', 'rate', 0.79, 'date', '18 Nov', 'source', 'ecb'))),
      ('fx from the day it opened', good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc2, 'fx', jsonb_build_object('from', 'USD', 'rate', 0.79, 'date', '2026-11-19', 'source', 'ecb'))),
      ('fx with an extra key', good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc2, 'fx', jsonb_build_object('from', 'USD', 'rate', 0.79, 'date', '2026-11-18', 'source', 'ecb', 'x', 1))),
      ('fx in lower case', good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc2, 'fx', jsonb_build_object('from', 'usd', 'rate', 0.79, 'date', '2026-11-18', 'source', 'ecb'))),
      ('fx on a trade with no pip value', good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc2, 'risk', null, 'r', null, 'rStatus', 'no-pip-value', 'fx', jsonb_build_object('from', 'USD', 'rate', 0.79, 'date', '2026-11-18', 'source', 'ecb'))),
      ('fx on a missed trade', missed || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc2, 'fx', jsonb_build_object('from', 'USD', 'rate', 0.79, 'date', '2026-11-18', 'source', 'ecb')))
    ) as x(name, doc) loop
    ok := false;
    begin
      perform public.save_trade(tc.doc, 0);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: % was saved', tc.name; end if;
  end loop;
  -- A save that sends no rate keeps the stored one while it still fits; a save with no pip value drops it.
  perform public.save_trade(good || jsonb_build_object('id', t_x, 'accountId', acc2), 1);
  if (select fx ->> 'rate' from public.trades where id = t_x) is distinct from '0.79' then raise exception 'FAILED: a re-save dropped the rate'; end if;
  perform public.save_trade(good || jsonb_build_object('id', t_x, 'accountId', acc2, 'risk', null, 'r', null, 'rStatus', 'no-pip-value'), 2);
  if (select fx from public.trades where id = t_x) is not null then raise exception 'FAILED: a stale rate stayed on the trade'; end if;
  -- An archived instrument takes no new trade.
  perform set_config('role', 'postgres', true);
  update public.instruments set archived_at = now() where id = inst;
  perform set_config('role', 'authenticated', true);
  msg := null;
  begin
    perform public.save_trade(good || jsonb_build_object('id', gen_random_uuid()), 0);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This pair is archived. Restore it in Settings → Instruments, or pick another.' then
    raise exception 'FAILED: an archived instrument took a trade (%)', msg;
  end if;
  perform set_config('role', 'postgres', true);
  update public.instruments set archived_at = null where id = inst;
  perform set_config('role', 'authenticated', true);

  -- Archive and restore.
  v := public.set_trade_archived(t3, true, 1);
  ok := false;
  begin
    perform public.save_trade(good || jsonb_build_object('id', t3, 'gross', 150, 'net', 100, 'r', 0.1), v);
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: an archived trade could be changed'; end if;
  v := public.set_trade_archived(t3, false, v);

  -- An archived account takes no new trade.
  perform set_config('role', 'postgres', true);
  update public.accounts set status = 'archived' where id = acc;
  perform set_config('role', 'authenticated', true);
  msg := null;
  begin
    perform public.save_trade(good || jsonb_build_object('id', gen_random_uuid()), 0);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This account is archived. Restore it to add or change its trades.' then
    raise exception 'FAILED: an archived account took a trade (%)', msg;
  end if;
  perform set_config('role', 'postgres', true);
  update public.accounts set status = 'active' where id = acc;
  perform set_config('role', 'authenticated', true);

  -- Import: two positions, one with a partial close. Re-importing adds nothing; a new close joins its trade.
  trade := good || jsonb_build_object('tradeType', 'live', 'positionId', '7000001', 'legs', jsonb_build_array(
    jsonb_build_object('side', 'sell', 'at', '2026-11-18T08:00:00Z', 'price', 1.08425, 'lots', 10, 'commission', 25, 'swap', 0),
    jsonb_build_object('side', 'buy', 'at', '2026-11-18T09:00:00Z', 'price', 1.08225, 'lots', 10, 'commission', 25, 'swap', 0, 'dedupeKey', '7000001|2026-11-18T09:00:00.000Z|10')));
  file := jsonb_build_object('accountId', acc, 'fileName', 'history.csv', 'blocked', 1, 'trades', jsonb_build_array(
    trade || jsonb_build_object('id', gen_random_uuid()),
    trade || jsonb_build_object('id', gen_random_uuid(), 'positionId', '7000002', 'stop', null, 'noStop', true, 'rStatus', 'no-stop', 'risk', null, 'r', null,
      'legs', jsonb_build_array(
        jsonb_build_object('side', 'sell', 'at', '2026-11-18T10:00:00Z', 'price', 1.08425, 'lots', 10, 'commission', 12.5, 'swap', 0),
        jsonb_build_object('side', 'buy', 'at', '2026-11-18T10:30:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '7000002|2026-11-18T10:30:00.000Z|5')),
      'gross', 1000, 'net', 975)));
  -- Lots disagree on the partial position (5 closed of 10): the whole file is refused in core's words.
  msg := null;
  begin
    perform public.import_trades(file);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Position 7000002: Exit lots must equal entry lots.' then
    raise exception 'FAILED: a partly closed position imported (%)', msg;
  end if;
  file := jsonb_set(file, '{trades,1,legs,0,lots}', '5');
  imp1 := public.import_trades(file);
  if (select trades_added || '/' || closes_added || '/' || skipped || '/' || blocked from public.imports where id = imp1) <> '2/0/0/1'
    or (select count(*) from public.trades where import_id = imp1 and source = 'ctrader') <> 2
    or (select result from public.trades where position_id = '7000002') is not null then
    raise exception 'FAILED: the import was recorded wrong';
  end if;
  -- The same file again: nothing added.
  imp2 := public.import_trades(file);
  if (select trades_added || '/' || closes_added || '/' || skipped from public.imports where id = imp2) <> '0/0/2'
    or (select count(*) from public.trades where source = 'ctrader') <> 2 then
    raise exception 'FAILED: a re-import added trades';
  end if;
  -- An imported trade keeps its closes.
  msg := null;
  begin
    perform public.save_trade(((file -> 'trades' -> 0) || jsonb_build_object('id', (select id from public.trades where position_id = '7000001'),
      'legs', jsonb_build_array(file -> 'trades' -> 0 -> 'legs' -> 0, (file -> 'trades' -> 0 -> 'legs' -> 1) - 'dedupeKey'))) - 'positionId',
      (select rev from public.trades where position_id = '7000001'));
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'An imported trade keeps the closes from its file.' then
    raise exception 'FAILED: an imported trade lost its closes (%)', msg;
  end if;
  -- A later export with a second close of 7000002: it joins that trade.
  file := jsonb_set(file, '{trades,1}', (file -> 'trades' -> 1) || jsonb_build_object('id', gen_random_uuid(), 'gross', 2000, 'net', 1950,
    'legs', jsonb_build_array(
      jsonb_build_object('side', 'sell', 'at', '2026-11-18T10:00:00Z', 'price', 1.08425, 'lots', 10, 'commission', 25, 'swap', 0),
      jsonb_build_object('side', 'buy', 'at', '2026-11-18T10:30:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '7000002|2026-11-18T10:30:00.000Z|5'),
      jsonb_build_object('side', 'buy', 'at', '2026-11-18T11:00:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '7000002|2026-11-18T11:00:00.000Z|5'))));
  imp2 := public.import_trades(file);
  if (select trades_added || '/' || closes_added || '/' || skipped from public.imports where id = imp2) <> '0/1/1'
    or (select lots || '/' || net from public.trades where position_id = '7000002') <> '10/1950'
    or (select count(*) from public.trade_legs l join public.trades t on t.id = l.trade_id where t.position_id = '7000002') <> 3 then
    raise exception 'FAILED: a new close did not join its trade';
  end if;
  -- Only the newest import can be undone; undoing it puts 7000002 back as it was.
  msg := null;
  begin
    perform public.undo_import(imp1);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Only the newest import can be undone.' then raise exception 'FAILED: an older import could be undone (%)', msg; end if;
  perform public.undo_import(imp2);
  if (select lots || '/' || net from public.trades where position_id = '7000002') <> '5/975'
    or (select count(*) from public.trade_legs l join public.trades t on t.id = l.trade_id where t.position_id = '7000002') <> 2 then
    raise exception 'FAILED: undo did not put the trade back';
  end if;
  -- The re-import with nothing added is now the newest open one; undoing it removes nothing.
  select id into imp2 from public.imports where undone_at is null order by seq desc limit 1;
  perform public.undo_import(imp2);
  -- A grade you started on a trade it would remove is never thrown away: Undo waits for it.
  perform public.save_grading_draft((select id from public.trades where position_id = '7000001'), '{"note": "started"}', 0);
  msg := null;
  begin
    perform public.undo_import(imp1);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'You started grading a trade from this import. Save or discard that draft first.' then raise exception 'FAILED: Undo with a started grade (%)', msg; end if;
  if (select count(*) from public.grading_drafts d join public.trades t on t.id = d.trade_id where t.import_id = imp1 and t.position_id = '7000001') <> 1
    or (select undone_at from public.imports where id = imp1) is not null then
    raise exception 'FAILED: the refused Undo lost the draft, its trade or the import';
  end if;
  perform public.delete_grading_draft(d.trade_id, d.rev) from public.grading_drafts d;
  perform public.undo_import(imp1);
  if exists (select 1 from public.trades where source = 'ctrader') then raise exception 'FAILED: undo left imported trades'; end if;

  -- More import refusals: a repeated close in the file, over 500 positions, an archived account.
  ok := false;
  begin
    perform public.import_trades(jsonb_set(file, '{trades,1,legs,2,dedupeKey}', file -> 'trades' -> 1 -> 'legs' -> 1 -> 'dedupeKey'));
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a file with a repeated close was accepted'; end if;
  ok := false;
  begin
    perform public.import_trades(jsonb_set(file, '{trades}', (select jsonb_agg((file -> 'trades' -> 0) || jsonb_build_object('id', gen_random_uuid(), 'positionId', 'p' || g)) from generate_series(1, 501) g)));
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: an import over 500 positions was accepted'; end if;
  perform set_config('role', 'postgres', true);
  update public.accounts set status = 'archived' where id = acc;
  perform set_config('role', 'authenticated', true);
  msg := null;
  begin
    perform public.import_trades(file);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This account is archived. Restore it to add or change its trades.' then raise exception 'FAILED: an archived account took an import (%)', msg; end if;
  perform set_config('role', 'postgres', true);
  update public.accounts set status = 'active' where id = acc;
  perform set_config('role', 'authenticated', true);
  -- An import whose trade was then changed by hand can't be undone; nor one on an archived account.
  imp3 := public.import_trades(file);
  select id into t_imp from public.trades where position_id = '7000001';
  perform public.save_trade(((file -> 'trades' -> 0) - 'positionId') || jsonb_build_object('id', t_imp, 'target', 1.08025, 'plannedR', 4), 1);
  msg := null;
  begin
    perform public.undo_import(imp3);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A trade from this import was changed since. Undo isn''t possible.' then raise exception 'FAILED: undo removed a trade changed by hand (%)', msg; end if;
  perform set_config('role', 'postgres', true);
  update public.accounts set status = 'archived' where id = acc;
  perform set_config('role', 'authenticated', true);
  msg := null;
  begin
    perform public.undo_import(imp3);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This account is archived. Restore it to add or change its trades.' then raise exception 'FAILED: undo ran on an archived account (%)', msg; end if;
  perform set_config('role', 'postgres', true);
  update public.accounts set status = 'active' where id = acc;
  perform set_config('role', 'authenticated', true);
  -- A new close keeps a stop set by hand only when the file sends it back.
  msg := null;
  begin
    perform public.import_trades(jsonb_set(file, '{trades,0,legs}', (file -> 'trades' -> 0 -> 'legs') || jsonb_build_array(
      jsonb_build_object('side', 'buy', 'at', '2026-11-18T09:30:00Z', 'price', 1.08225, 'lots', 1, 'commission', 0, 'swap', 0, 'dedupeKey', '7000001|x|1'))));
  exception when check_violation then msg := sqlerrm; when invalid_parameter_value then msg := 'bad'; end;
  if msg is null then raise exception 'FAILED: a merge dropped a stop set by hand'; end if;

  -- An imported trade may wait for its model (0019); a typed trade can't claim to be an import.
  perform public.import_trades(jsonb_build_object('accountId', acc, 'fileName', 'nomodel.csv', 'blocked', 0, 'trades', jsonb_build_array(
    (file -> 'trades' -> 0) || jsonb_build_object('id', gen_random_uuid(), 'positionId', '8000001', 'modelId', null, 'discretionary', false,
      'legs', jsonb_build_array((file -> 'trades' -> 0 -> 'legs' -> 0), jsonb_set(file -> 'trades' -> 0 -> 'legs' -> 1, '{dedupeKey}', '"8000001|k|10"'))))));
  if (select model_id is null and not discretionary from public.trades where position_id = '8000001') is not true then
    raise exception 'FAILED: an imported trade with no model was not saved as one';
  end if;
  ok := false;
  begin
    perform public.save_trade(good || jsonb_build_object('id', gen_random_uuid(), 'modelId', null, 'positionId', '8000002'), 0);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a typed trade could claim to be an import'; end if;
  -- An imported trade with no model can be saved as one (its stop typed in, say), and is then marked changed by hand.
  select id, rev into t_imp, v from public.trades where position_id = '8000001';
  v := public.save_trade(((file -> 'trades' -> 0) - 'positionId') || jsonb_build_object('id', t_imp, 'modelId', null, 'discretionary', false, 'target', 1.08025, 'plannedR', 4,
    'legs', jsonb_build_array((file -> 'trades' -> 0 -> 'legs' -> 0), jsonb_set(file -> 'trades' -> 0 -> 'legs' -> 1, '{dedupeKey}', '"8000001|k|10"'))), v);
  if (select hand_edited and model_id is null from public.trades where id = t_imp) is not true then
    raise exception 'FAILED: an imported trade with no model could not be saved';
  end if;
  if (select stop_source from public.trades where id = t_imp) is distinct from 'inferred' then
    raise exception 'FAILED: a target-only edit confirmed an imported stop';
  end if;
  -- ... but not while claiming a position of its own.
  ok := false;
  begin
    perform public.save_trade(((file -> 'trades' -> 0) - 'positionId') || jsonb_build_object('id', t_imp, 'modelId', null, 'discretionary', false, 'positionId', 'x',
      'legs', jsonb_build_array((file -> 'trades' -> 0 -> 'legs' -> 0), jsonb_set(file -> 'trades' -> 0 -> 'legs' -> 1, '{dedupeKey}', '"8000001|k|10"'))), v);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a saved import could carry its own position id'; end if;
  -- A typed trade still needs a model or the flag.
  msg := null;
  begin
    perform public.save_trade(good || jsonb_build_object('modelId', null), (select rev from public.trades where id = t1));
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Pick a model, or mark the trade discretionary.' then raise exception 'FAILED: a typed trade lost its model (%)', msg; end if;
  -- The table says the same, whatever writes to it.
  perform set_config('role', 'postgres', true);
  ok := false;
  begin
    update public.trades set model_id = null, discretionary = false where id = t1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: the table let a typed trade have no model'; end if;
  perform set_config('role', 'authenticated', true);

  -- A model trades use can't be deleted.
  perform set_config('role', 'postgres', true);
  update public.models set archived_at = now() where id = mdl;
  perform set_config('role', 'authenticated', true);
  msg := null;
  begin
    perform public.delete_model(mdl);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Trades use this model, so it stays archived. Its trades keep it.' then
    raise exception 'FAILED: a model with trades could be deleted (%)', msg;
  end if;

  -- 0020: MAE and MFE by hand. t1 is the 19 Nov short: entry 1.08425, exit 1.08225.
  select rev into v from public.trades where id = t1;
  v := public.set_trade_excursion(t1, 1.08460, 1.08190, v);
  if (select mae || '/' || mfe from public.trades where id = t1) <> '1.08460/1.08190' then
    raise exception 'FAILED: MAE and MFE were not stored';
  end if;
  -- The same values again change nothing.
  if public.set_trade_excursion(t1, 1.08460, 1.08190, v) <> v then raise exception 'FAILED: an unchanged excursion bumped the rev'; end if;
  -- Q6 on every fill (Q129): an MFE above the exit, or an MAE below the entry, on a short.
  for tc in
    select * from (values ('mfe', 1.08460::numeric, 1.08300::numeric), ('mae', 1.08400::numeric, 1.08190::numeric)) c(name, mae, mfe)
  loop
    msg := null;
    begin
      perform public.set_trade_excursion(t1, tc.mae, tc.mfe, v);
    exception when check_violation then msg := sqlerrm; end;
    if msg is null or msg not like 'MAE and MFE must reach every fill:%' then raise exception 'FAILED: a % that breaks Q6 was stored (%)', tc.name, msg; end if;
  end loop;
  -- Both or neither; prices above zero; the rev must be current.
  ok := false;
  begin
    perform public.set_trade_excursion(t1, 1.08460, null, v);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: MAE without MFE was stored'; end if;
  msg := null;
  begin
    perform public.set_trade_excursion(t1, 0, 1.08190, v);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'MAE and MFE must be prices above zero.' then raise exception 'FAILED: a zero MAE was stored (%)', msg; end if;
  ok := false;
  begin
    perform public.set_trade_excursion(t1, 1.08470, 1.08190, v - 1);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale rev set MAE and MFE'; end if;
  -- A missed trade has none.
  msg := null;
  begin
    perform public.set_trade_excursion(t2, 1.08460, 1.08190, (select rev from public.trades where id = t2));
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A missed trade has no MAE or MFE.' then raise exception 'FAILED: a missed trade took MAE and MFE (%)', msg; end if;
  -- Clearing stores nulls.
  v := public.set_trade_excursion(t1, null, null, v);
  if (select mae is null and mfe is null from public.trades where id = t1) is not true then raise exception 'FAILED: MAE and MFE were not cleared'; end if;
  -- An archived trade can't change.
  select rev into v from public.trades where id = t3;
  v := public.set_trade_archived(t3, true, v);
  msg := null;
  begin
    perform public.set_trade_excursion(t3, 1.08460, 1.08190, v);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This trade is archived. Restore it to change it.' then raise exception 'FAILED: an archived trade took MAE and MFE (%)', msg; end if;
  v := public.set_trade_archived(t3, false, v);
  -- Undo refuses an import whose new trade has MAE and MFE typed in; cleared, it can go.
  imp4 := public.import_trades(jsonb_build_object('accountId', acc, 'fileName', 'excursion.csv', 'blocked', 0, 'trades', jsonb_build_array(
    (file -> 'trades' -> 0) || jsonb_build_object('id', gen_random_uuid(), 'positionId', '9000001', 'modelId', null, 'discretionary', false,
      'legs', jsonb_build_array((file -> 'trades' -> 0 -> 'legs' -> 0), jsonb_set(file -> 'trades' -> 0 -> 'legs' -> 1, '{dedupeKey}', '"9000001|k|10"'))))));
  select id, rev into t_x, v from public.trades where position_id = '9000001';
  v := public.set_trade_excursion(t_x, 1.08460, 1.08190, v);
  msg := null;
  begin
    perform public.undo_import(imp4);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A trade from this import was changed since. Undo isn''t possible.' then raise exception 'FAILED: undo removed typed MAE and MFE (%)', msg; end if;
  v := public.set_trade_excursion(t_x, null, null, v);
  perform public.undo_import(imp4);
  if exists (select 1 from public.trades where id = t_x) then raise exception 'FAILED: undo kept a trade with nothing typed in'; end if;
  -- NaN and the cap.
  select rev into v from public.trades where id = t1;
  for tc in select * from (values ('NaN'::numeric), (1000000000::numeric)) c(p) loop
    msg := null;
    begin
      perform public.set_trade_excursion(t1, tc.p, 1.08190, v);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from 'MAE and MFE must be prices above zero.' then raise exception 'FAILED: MAE % was stored (%)', tc.p, msg; end if;
  end loop;
  -- An archived account's trade can't change.
  perform set_config('role', 'postgres', true);
  update public.accounts set status = 'archived' where id = acc;
  perform set_config('role', 'authenticated', true);
  msg := null;
  begin
    perform public.set_trade_excursion(t1, 1.08460, 1.08190, v);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This account is archived. Restore it to add or change its trades.' then raise exception 'FAILED: an archived account''s trade took MAE and MFE (%)', msg; end if;
  perform set_config('role', 'postgres', true);
  update public.accounts set status = 'active' where id = acc;
  perform set_config('role', 'authenticated', true);
  -- A long: MFE at or above the highest fill, MAE at or below the lowest; exactly on a fill is fine.
  t_x := gen_random_uuid();
  perform public.save_trade(good || jsonb_build_object('id', t_x, 'modelId', null, 'discretionary', true, 'direction', 'long', 'stop', 1.08125, 'target', 1.08425,
    'legs', jsonb_build_array(
      jsonb_build_object('side', 'buy', 'at', '2026-11-19T08:42:00Z', 'price', 1.08225, 'lots', 10, 'commission', 25, 'swap', 0),
      jsonb_build_object('side', 'sell', 'at', '2026-11-19T09:57:00Z', 'price', 1.08425, 'lots', 10, 'commission', 25, 'swap', 0))), 0);
  v := public.set_trade_excursion(t_x, 1.08225, 1.08425, (select rev from public.trades where id = t_x));
  for tc in select * from (values ('mfe', 1.08200::numeric, 1.08420::numeric), ('mae', 1.08230::numeric, 1.08500::numeric)) c(name, mae, mfe) loop
    msg := null;
    begin
      perform public.set_trade_excursion(t_x, tc.mae, tc.mfe, v);
    exception when check_violation then msg := sqlerrm; end;
    if msg is null or msg not like 'MAE and MFE must reach every fill:%' then raise exception 'FAILED: a long''s % that breaks Q6 was stored (%)', tc.name, msg; end if;
  end loop;
  -- A merge keeps typed MAE and MFE; typed after the merge, they make Undo of the merging import refuse.
  imp4 := public.import_trades(jsonb_build_object('accountId', acc, 'fileName', 'part1.csv', 'blocked', 0, 'trades', jsonb_build_array(
    (file -> 'trades' -> 0) || jsonb_build_object('id', gen_random_uuid(), 'positionId', '9000002', 'modelId', null, 'discretionary', false, 'gross', 1000, 'net', 975, 'risk', 500,
      'legs', jsonb_build_array(
        jsonb_build_object('side', 'sell', 'at', '2026-11-18T12:00:00Z', 'price', 1.08425, 'lots', 5, 'commission', 12.5, 'swap', 0),
        jsonb_build_object('side', 'buy', 'at', '2026-11-18T12:30:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '9000002|a|5'))))));
  select id, rev into t_x, v from public.trades where position_id = '9000002';
  v := public.set_trade_excursion(t_x, 1.08460, 1.08190, v);
  imp4 := public.import_trades(jsonb_build_object('accountId', acc, 'fileName', 'part2.csv', 'blocked', 0, 'trades', jsonb_build_array(
    (file -> 'trades' -> 0) || jsonb_build_object('id', gen_random_uuid(), 'positionId', '9000002', 'modelId', null, 'discretionary', false, 'gross', 2000, 'net', 1950,
      'legs', jsonb_build_array(
        jsonb_build_object('side', 'sell', 'at', '2026-11-18T12:00:00Z', 'price', 1.08425, 'lots', 10, 'commission', 25, 'swap', 0),
        jsonb_build_object('side', 'buy', 'at', '2026-11-18T12:30:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '9000002|a|5'),
        jsonb_build_object('side', 'buy', 'at', '2026-11-18T13:00:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '9000002|b|5'))))));
  if (select lots || '/' || mae || '/' || mfe from public.trades where id = t_x) <> '10/1.08460/1.08190' then
    raise exception 'FAILED: a merge lost the typed MAE and MFE';
  end if;
  v := public.set_trade_excursion(t_x, 1.08470, 1.08190, (select rev from public.trades where id = t_x));
  msg := null;
  begin
    perform public.undo_import(imp4);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A trade this import added closes to was changed since. Undo isn''t possible.' then raise exception 'FAILED: undo rolled back a merged trade with MAE and MFE typed since (%)', msg; end if;


  -- 0037 stop provenance: a typed trade's stop is typed, an import's inferred, no stop none.
  if (select stop_source from public.trades where id = t1) is distinct from 'typed' then
    raise exception 'FAILED: a typed trade''s stop is not typed';
  end if;
  imp5 := public.import_trades(jsonb_build_object('accountId', acc, 'fileName', 'stops.csv', 'blocked', 0, 'trades', jsonb_build_array(
    (file -> 'trades' -> 0) || jsonb_build_object('id', gen_random_uuid(), 'positionId', '9100001', 'modelId', null, 'discretionary', false,
      'legs', jsonb_build_array(file -> 'trades' -> 0 -> 'legs' -> 0, jsonb_set(file -> 'trades' -> 0 -> 'legs' -> 1, '{dedupeKey}', '"9100001|a|10"'))),
    (file -> 'trades' -> 0) || jsonb_build_object('id', gen_random_uuid(), 'positionId', '9100002', 'modelId', null, 'discretionary', false, 'stop', null, 'noStop', true, 'rStatus', 'no-stop',
      'risk', null, 'r', null, 'plannedR', null,
      'legs', jsonb_build_array(file -> 'trades' -> 0 -> 'legs' -> 0, jsonb_set(file -> 'trades' -> 0 -> 'legs' -> 1, '{dedupeKey}', '"9100002|a|10"'))))));
  select id into t_s from public.trades where position_id = '9100001';
  select id into t_n from public.trades where position_id = '9100002';
  if (select stop_source from public.trades where id = t_s) is distinct from 'inferred'
    or (select stop_source from public.trades where id = t_n) is not null then
    raise exception 'FAILED: an import''s stops have the wrong source';
  end if;
  -- Writing a source by hand is refused (the table is select-only); a stop_source without a stop breaks the table check.
  perform set_config('role', 'postgres', true);
  ok := false;
  begin
    update public.trades set stop_source = 'typed' where id = t_n;
    ok := (select stop_source from public.trades where id = t_n) is null;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a trade with no stop took a stop source'; end if;
  perform set_config('role', 'authenticated', true);
  -- Confirm marks the stop typed and changes no figure or rev; the same file again keeps it typed.
  v := (select rev from public.trades where id = t_s);
  confirmation := jsonb_build_array(jsonb_build_object('id', t_s, 'rev', v));
  if public.confirm_trade_stops(jsonb_build_array(jsonb_build_object('id', t_s, 'rev', v - 1))) <> 0 then
    raise exception 'FAILED: a stale revision confirmed a stop';
  end if;
  if public.confirm_trade_stops('[{"position_id":"9100001","stop":1.08526}]', imp5) <> 0
    or public.confirm_trade_stops('[{"position_id":"9100001","stop":1.08525}]', gen_random_uuid()) <> 0 then
    raise exception 'FAILED: an unrelated import or mismatched preview price confirmed a stop';
  end if;
  -- Exercise a matching preview, then roll it back to test the trade-page path independently.
  begin
    if public.confirm_trade_stops('[{"position_id":"9100001","stop":1.08525}]', imp5) <> 1 then
      raise exception 'FAILED: a matching preview could not confirm its stop';
    end if;
    raise exception 'rollback preview' using errcode = 'ZX001';
  exception when sqlstate 'ZX001' then null; end;
  if public.confirm_trade_stops(confirmation || jsonb_build_array(jsonb_build_object('id', t_n, 'rev', 1))) <> 1 then raise exception 'FAILED: confirm counted wrong'; end if;
  if (select stop_source = 'typed' and rev = v and r = 1.95 from public.trades where id = t_s) is not true then
    raise exception 'FAILED: confirm changed more than the source';
  end if;
  if public.confirm_trade_stops(confirmation) <> 0 then raise exception 'FAILED: a second confirm changed something'; end if;
  perform public.import_trades(jsonb_build_object('accountId', acc, 'fileName', 'stops.csv', 'blocked', 0, 'trades', jsonb_build_array(
    (file -> 'trades' -> 0) || jsonb_build_object('id', gen_random_uuid(), 'positionId', '9100001', 'modelId', null, 'discretionary', false,
      'legs', jsonb_build_array(file -> 'trades' -> 0 -> 'legs' -> 0, jsonb_set(file -> 'trades' -> 0 -> 'legs' -> 1, '{dedupeKey}', '"9100001|a|10"'))))));
  if (select stop_source from public.trades where id = t_s) is distinct from 'typed' then
    raise exception 'FAILED: a re-import undid a confirmed stop';
  end if;
  begin
    perform public.confirm_trade_stops((select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'rev', 1)) from generate_series(1, 501)));
    raise exception 'FAILED: confirm took over 500 ids';
  exception when invalid_parameter_value then null; end;
  -- Correct a stop: loss side only, R = net ÷ risk, a fresh rev, imported trades only.
  v := (select rev from public.trades where id = t_n);
  msg := null;
  begin
    perform public.set_trade_stop(jsonb_build_object('tradeId', t_n, 'stop', 1.08300, 'risk', 1000, 'r', 1.95, 'plannedR', null), v);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'The stop must be on the loss side of the entry.' then raise exception 'FAILED: a stop on the profit side was taken (%)', msg; end if;
  msg := null;
  begin
    perform public.set_trade_stop(jsonb_build_object('tradeId', t_n, 'stop', 1.08525, 'risk', 1000, 'r', 2.5, 'plannedR', null), v);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'R must equal net ÷ risk.' then raise exception 'FAILED: a wrong R was taken (%)', msg; end if;
  ok := false;
  begin
    perform public.set_trade_stop(jsonb_build_object('tradeId', t_n, 'stop', 1.08525, 'risk', 1000, 'r', 1.95, 'plannedR', null), v - 1);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale rev set a stop'; end if;
  msg := null;
  begin
    perform public.set_trade_stop(jsonb_build_object('tradeId', t1, 'stop', 1.08525, 'risk', 1000, 'r', 1.95, 'plannedR', null), (select rev from public.trades where id = t1));
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Change a trade you typed with Edit.' then raise exception 'FAILED: set_trade_stop changed a typed trade (%)', msg; end if;
  if public.set_trade_stop(jsonb_build_object('tradeId', t_n, 'stop', 1.08525, 'risk', 1000, 'r', 1.95, 'plannedR', 2), v) <> v + 1 then
    raise exception 'FAILED: set_trade_stop returned the wrong rev';
  end if;
  if (select stop_source = 'typed' and r = 1.95 and r_status = 'ok' and result = 'win' and hand_edited and not no_stop and stop = 1.08525
      from public.trades where id = t_n) is not true then
    raise exception 'FAILED: set_trade_stop stored the wrong figures';
  end if;

  -- 0041: Undo puts a trade back whole. Every column and fill is compared, so any the
  -- import changes must come back (the session balance is checked in backtest_rls.sql).
  -- A trade with a rate and a confirmed stop takes a second close at another rate and
  -- another stop, and that stop is confirmed too.
  file := jsonb_build_object('accountId', acc2, 'fileName', 'undo.csv', 'blocked', 0, 'trades', jsonb_build_array(
    trade || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc2, 'positionId', '9200001', 'modelId', null, 'discretionary', false, 'gross', 1000, 'net', 975, 'risk', 500, 'r', 1.95,
      'fx', jsonb_build_object('from', 'USD', 'rate', 0.79, 'date', '2026-11-17', 'source', 'ecb'),
      'legs', jsonb_build_array(
        jsonb_build_object('side', 'sell', 'at', '2026-11-18T10:00:00Z', 'price', 1.08425, 'lots', 5, 'commission', 12.5, 'swap', 0),
        jsonb_build_object('side', 'buy', 'at', '2026-11-18T10:30:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '9200001|a')))));
  perform public.import_trades(file);
  select id, rev into t_x, v from public.trades where position_id = '9200001';
  perform public.confirm_trade_stops(jsonb_build_array(jsonb_build_object('id', t_x, 'rev', v)));
  select to_jsonb(t) - 'rev' - 'updated_at' || jsonb_build_object('legs', (select jsonb_agg(to_jsonb(l) order by l.sort) from public.trade_legs l where l.trade_id = t.id)) into was from public.trades t where id = t_x;
  if was ->> 'stop_source' is distinct from 'typed' or was -> 'fx' ->> 'rate' is distinct from '0.79' then raise exception 'FAILED: the Undo check started wrong (%)', was; end if;
  file := jsonb_set(file, '{trades,0}', (file -> 'trades' -> 0) || jsonb_build_object('gross', 2000, 'net', 1950, 'stop', 1.08475, 'r', 3.9,
    'fx', jsonb_build_object('from', 'USD', 'rate', 0.81, 'date', '2026-11-16', 'source', 'ecb'),
    'legs', jsonb_build_array(
      jsonb_build_object('side', 'sell', 'at', '2026-11-18T10:00:00Z', 'price', 1.08425, 'lots', 10, 'commission', 25, 'swap', 0),
      file -> 'trades' -> 0 -> 'legs' -> 1,
      jsonb_build_object('side', 'buy', 'at', '2026-11-18T11:00:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '9200001|b'))));
  imp5 := public.import_trades(file);
  if (select fx ->> 'rate' || '/' || stop || '/' || stop_source from public.trades where id = t_x) is distinct from '0.81/1.08475/inferred' then
    raise exception 'FAILED: the second close did not bring its own rate and stop';
  end if;
  perform public.confirm_trade_stops(jsonb_build_array(jsonb_build_object('id', t_x, 'rev', v + 1)));
  perform public.undo_import(imp5);
  select to_jsonb(t) - 'rev' - 'updated_at' || jsonb_build_object('legs', (select jsonb_agg(to_jsonb(l) order by l.sort) from public.trade_legs l where l.trade_id = t.id)) into now_is from public.trades t where id = t_x;
  if now_is is distinct from was then
    raise exception 'FAILED: Undo left something of the import behind (%)', (select jsonb_object_agg(k, jsonb_build_array(was -> k, now_is -> k)) from jsonb_object_keys(was) k where was -> k is distinct from now_is -> k);
  end if;
  -- An import from before those columns existed: its copy names none of them, and Undo still works.
  imp5 := public.import_trades(file);
  perform set_config('role', 'postgres', true);
  update public.imports set restore = jsonb_set(restore, '{0,trade}', (restore -> 0 -> 'trade') - 'fx' - 'sized_balance' - 'stop_source') where id = imp5;
  perform set_config('role', 'authenticated', true);
  perform public.undo_import(imp5);
  if (select fx is null and stop = 1.08525 and stop_source = 'inferred' from public.trades where id = t_x) is not true then
    raise exception 'FAILED: Undo of an older import';
  end if;
  -- A stop the import didn't move, confirmed after it, stays confirmed.
  imp5 := public.import_trades(jsonb_set(file, '{trades,0}', (file -> 'trades' -> 0) || jsonb_build_object('stop', 1.08525, 'risk', 1000, 'r', 1.95)));
  if public.confirm_trade_stops(jsonb_build_array(jsonb_build_object('id', t_x, 'rev', (select rev from public.trades where id = t_x)))) <> 1 then raise exception 'FAILED: the stop could not be confirmed'; end if;
  perform public.undo_import(imp5);
  if (select stop = 1.08525 and stop_source = 'typed' and lots = 5 from public.trades where id = t_x) is not true then
    raise exception 'FAILED: Undo took back a confirmation of a stop it did not move';
  end if;
  -- 0041: every index is there.
  if (select count(*) from pg_indexes where schemaname = 'public' and indexname in ('trades_model_idx', 'trades_instrument_idx', 'trades_import_idx',
      'trade_legs_import_idx', 'imports_account_idx', 'imports_backtest_session_idx')) <> 6 then
    raise exception 'FAILED: a 0041 index is missing';
  end if;

  -- User B sees none of A's rows and can't touch them.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  if exists (select 1 from public.trades) or exists (select 1 from public.trade_legs) or exists (select 1 from public.imports) then
    raise exception 'FAILED: B can read A''s trades';
  end if;
  ok := false;
  begin
    perform public.save_trade(good, 2);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: B could write A''s trade'; end if;
  ok := false;
  begin
    perform public.set_trade_archived(t1, true, 2);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: B could archive A''s trade'; end if;
  ok := false;
  begin
    perform public.set_trade_excursion(t1, 1.08460, 1.08190, 1);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: B could set MAE and MFE on A''s trade'; end if;
  if public.confirm_trade_stops(confirmation) <> 0 then raise exception 'FAILED: B could confirm A''s stops'; end if;
  ok := false;
  begin
    perform public.set_trade_stop(jsonb_build_object('tradeId', t_s, 'stop', 1.08525, 'risk', 1000, 'r', 1.95, 'plannedR', null), 1);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: B could set A''s stop'; end if;
  ok := false;
  begin
    perform public.import_trades(file);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: B could import into A''s account'; end if;
  ok := false;
  begin
    perform public.undo_import(imp3);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: B could undo A''s import'; end if;
  ok := false;
  begin
    perform public.save_trade(good || jsonb_build_object('id', gen_random_uuid(), 'accountId', acc_b, 'instrumentId', inst_b), 0);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: B could save a trade on A''s model'; end if;

  -- Not signed in.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  ok := false;
  begin
    perform public.save_trade(good, 0);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could call save_trade'; end if;
  ok := false;
  begin
    perform public.set_trade_excursion(t1, 1.08460, 1.08190, 1);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could call set_trade_excursion'; end if;
  ok := false;
  begin
    perform public.confirm_trade_stops(confirmation);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could call confirm_trade_stops'; end if;
  ok := false;
  begin
    perform public.set_trade_stop(jsonb_build_object('tradeId', t_n), 1);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could call set_trade_stop'; end if;
  ok := false;
  begin
    select count(*) into n from public.trades;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could read trades'; end if;

  -- Removing a user takes their rows with them.
  perform set_config('role', 'postgres', true);
  delete from auth.users where id in (a, b);
  if exists (select 1 from public.trades where user_id in (a, b)) or exists (select 1 from public.imports where user_id in (a, b)) then
    raise exception 'FAILED: rows survived their user';
  end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
