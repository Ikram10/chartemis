-- Checks for migrations 0042 and 0043 (compact history reads). One DO block: it creates two throwaway users, runs
-- every check, then ALWAYS raises an exception, so Postgres rolls everything back.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/history_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  ty uuid := gen_random_uuid();
  ty_b uuid := gen_random_uuid();
  acc uuid := gen_random_uuid();
  acc_b uuid := gen_random_uuid();
  inst uuid := gen_random_uuid();
  inst_b uuid := gen_random_uuid();
  mdl uuid := gen_random_uuid();
  mdl_b uuid := gen_random_uuid();
  t1 uuid := gen_random_uuid();
  t2 uuid := gen_random_uuid();
  t3 uuid := gen_random_uuid();
  t_archived uuid := gen_random_uuid();
  t_b uuid := gen_random_uuid();
  rule text := '{"id": "r1", "text": "Say \"yes\"", "kind": "hard", "result": "met", "reason": "private"}';
  h jsonb;
  ok boolean;
  tc record;
begin
  for tc in select p.oid, p.proname, p.prosecdef, p.provolatile, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('history_trades', 'history_balances', 'history_fills') loop
    if tc.prosecdef or tc.provolatile <> 's' or not ('search_path=""' = any (tc.proconfig)) then raise exception 'FAILED: % must be stable, invoker, with an empty search path', tc.proname; end if;
    if not has_function_privilege('authenticated', tc.oid, 'execute') or has_function_privilege('anon', tc.oid, 'execute') or has_function_privilege('service_role', tc.oid, 'execute') then raise exception 'FAILED: wrong grants on %', tc.proname; end if;
  end loop;
  if not (select p.proconfig @> array['work_mem=16MB'] from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'history_trades') then
    raise exception 'FAILED: history_trades is missing 0043''s work_mem';
  end if;
  -- 0043: grades, tags and fills are read in one pass, whatever the statistics say.
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('history_trades', 'history_fills') and p.proconfig @> array['enable_nestloop=off', 'jit=off']) <> 2 then
    raise exception 'FAILED: a history read is missing 0043''s settings';
  end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('history_trades', 'history_balances', 'history_fills')) <> 3 then
    raise exception 'FAILED: a 0042 function is missing or overloaded';
  end if;

  insert into auth.users (id, email) values (a, 'rls-check-a-' || a || '@example.invalid'), (b, 'rls-check-b-' || b || '@example.invalid');
  insert into public.account_types (id, user_id, name, is_backtest, sort) values (ty, a, 'Check', false, 90), (ty_b, b, 'Check', false, 90);
  insert into public.accounts (id, user_id, account_type_id, name, currency, initial_balance, base_balance, start_date)
    values (acc, a, ty, 'Check', 'USD', 100000, 100000, '2026-01-01'), (acc_b, b, ty_b, 'Check', 'USD', 100000, 100000, '2026-01-01');
  insert into public.instruments (id, user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount, sort)
    values (inst, a, 'EURUSD', 'EUR/USD', 'forex', 0.0001, 'fixed', 10, 0), (inst_b, b, 'EURUSD', 'EUR/USD', 'forex', 0.0001, 'fixed', 10, 0);
  insert into public.models (id, user_id, name, slug) values (mdl, a, 'Check', 'check'), (mdl_b, b, 'Check', 'check');
  insert into public.trades (id, user_id, account_id, instrument_id, symbol, discretionary, direction, trade_type, opened_at, closed_at, entry, exit, lots, stop, risk, gross, commission, net, r, r_status, result, archived_at)
  select x.id, x.u, x.acc, x.inst, 'EURUSD', true, 'long', 'live', x.at, x.at + interval '1 hour', 1.08, 1.082, 1, 1.079, 100, 200, 5, 195, 1.95, 'ok', 'win', x.gone
  from (values (t1, a, acc, inst, timestamptz '2026-03-02 09:00Z', null::timestamptz), (t2, a, acc, inst, '2026-03-03 09:00Z', null), (t3, a, acc, inst, '2026-03-04 09:00Z', null),
               (t_archived, a, acc, inst, '2026-03-05 09:00Z', now()), (t_b, b, acc_b, inst_b, '2026-03-02 09:00Z', null)) as x(id, u, acc, inst, at, gone);
  insert into public.trade_legs (user_id, trade_id, account_id, side, at, price, lots, sort)
  values (a, t1, acc, 'sell', '2026-03-02 10:00Z', 1.082, 1, 1), (a, t1, acc, 'buy', '2026-03-02 09:00Z', 1.08, 1, 0), (b, t_b, acc_b, 'buy', '2026-03-02 09:00Z', 1.7, 1, 0);
  -- t1 and t2 were graded on the same rules with other results; t_b is B's.
  insert into public.trade_reviews (trade_id, user_id, model_id, discretionary, snapshot, verdict, graded_at)
  select x.id, x.u, case when x.u = a then mdl else mdl_b end, true, jsonb_build_object('schema', 1, 'r', 1.95, 'groups', jsonb_build_array(jsonb_build_object('id', 'g1', 'title', x.title, 'graded', true,
    'rules', jsonb_build_array(rule::jsonb || jsonb_build_object('result', x.res))))), 'discretionary', now()
  from (values (t1, a, 'Bias', 'met'), (t2, a, 'Bias', 'missed'), (t_b, b, 'Secret', 'met')) as x(id, u, title, res);

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  h := public.history_trades(array[acc, acc_b]);
  if (select string_agg(e.value ->> 0, ',' order by e.ordinality) from jsonb_array_elements(h -> 'trades') with ordinality e) is distinct from concat_ws(',', t3, t2, t1) then
    raise exception 'FAILED: the history is not A''s live trades, newest first (%)', h;
  end if;
  if h -> 'shapes' is distinct from '[[["g1", "Bias", true, [["r1", "Say \"yes\"", "hard"]]]]]' then raise exception 'FAILED: the rules were not sent once (%)', h -> 'shapes'; end if;
  if (h -> 'trades' -> 0 -> 30) <> 'null' or (h -> 'trades' -> 1 -> 30 ->> 16) <> 'x' or (h -> 'trades' -> 2 -> 30 ->> 16) <> 'm' then raise exception 'FAILED: wrong grades (%)', h; end if;
  if h::text ~ 'Secret|private' then raise exception 'FAILED: the history holds B''s rules or a reason'; end if;
  h := public.history_trades(array[acc], null, 2);
  if not (h -> 'more')::boolean or jsonb_array_length(h -> 'trades') <> 2 then raise exception 'FAILED: the limit (%)', h; end if;
  if public.history_trades(array[acc], gen_random_uuid()) is distinct from '{"more": false, "shapes": [], "trades": []}' then raise exception 'FAILED: another session''s history'; end if;
  if public.history_trades(null) is distinct from '{"more": false, "shapes": [], "trades": []}' then raise exception 'FAILED: a history of no accounts'; end if;
  -- Any other limit is brought inside 1 to 20,000.
  if jsonb_array_length(public.history_trades(array[acc], null, 0) -> 'trades') <> 1 or jsonb_array_length(public.history_trades(array[acc], null, -5) -> 'trades') <> 1
    or jsonb_array_length(public.history_trades(array[acc], null, null) -> 'trades') <> 3 or jsonb_array_length(public.history_trades(array[acc], null, 2147483647) -> 'trades') <> 3
    or jsonb_array_length(public.history_balances(array[acc], 0) -> 'trades') <> 2 then
    raise exception 'FAILED: a limit outside its range';
  end if;
  h := public.history_balances(array[acc, acc_b]);
  if (select string_agg(e.value ->> 0, ',' order by e.ordinality) from jsonb_array_elements(h -> 'trades') with ordinality e) is distinct from concat_ws(',', t1, t2, t3) or (h -> 'more')::boolean then
    raise exception 'FAILED: the balance history (%)', h;
  end if;

  h := public.history_fills(array[acc, acc_b]);
  if (select string_agg(e.value ->> 0, ',' order by e.ordinality) from jsonb_array_elements(h -> 'trades') with ordinality e) is distinct from concat_ws(',', t3, t2, t1)
    or (h -> 'trades' -> 0 -> 1) <> '[]' or (h -> 'trades' -> 2 -> 1 -> 0 ->> 0) <> 'buy' or (h -> 'trades' -> 2 -> 1 -> 1 ->> 0) <> 'sell' or jsonb_array_length(h -> 'trades' -> 2 -> 1) <> 2 then
    raise exception 'FAILED: the fills (%)', h;
  end if;
  if not (public.history_fills(array[acc], null, 0) -> 'more')::boolean or jsonb_array_length(public.history_fills(array[acc], null, 0) -> 'trades') <> 1
    or public.history_fills(array[acc], gen_random_uuid()) is distinct from '{"more": false, "trades": []}' then
    raise exception 'FAILED: the fills'' limit or session';
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  if jsonb_array_length(public.history_trades(array[acc]) -> 'trades') <> 0 or jsonb_array_length(public.history_balances(array[acc]) -> 'trades') <> 0
    or jsonb_array_length(public.history_fills(array[acc]) -> 'trades') <> 0 then
    raise exception 'FAILED: B can read A''s history';
  end if;

  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{}', true);
  for tc in select unnest(array['select public.history_trades(array[$1])', 'select public.history_balances(array[$1])', 'select public.history_fills(array[$1])']) q loop
    ok := false;
    begin
      execute tc.q using acc;
    exception when insufficient_privilege then ok := true; end;
    if not ok then raise exception 'FAILED: anon could run %', tc.q; end if;
  end loop;

  perform set_config('role', 'postgres', true);
  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
