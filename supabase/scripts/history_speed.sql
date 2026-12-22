-- How fast 0042 reads 5,000 graded trades on this database (readiness plan 3.2). Staging only, after 0042.
--
--   pnpm exec supabase db query --remote --yes -f supabase/scripts/history_speed.sql
--
-- One DO block: a throwaway user with 5,000 trades, each graded on 21 rules (in 100 wordings) and with two
-- tags, is read as that user, then it ALWAYS raises an exception, so Postgres rolls every row back. The
-- message starts HISTORY_SPEED PASS when both readings of history_trades take under 1,000 ms, else
-- HISTORY_SPEED SLOW. The time grows with the history, so 20,000 trades take about four times as long: the
-- API stops a read at 8 seconds.

do $speed$
declare
  a uuid := gen_random_uuid();
  ty uuid := gen_random_uuid();
  acc uuid := gen_random_uuid();
  inst uuid := gen_random_uuid();
  mdl uuid := gen_random_uuid();
  cat uuid := gen_random_uuid();
  tag_1 uuid := gen_random_uuid();
  tag_2 uuid := gen_random_uuid();
  n constant integer := 5000;
  groups jsonb;
  h jsonb;
  began timestamptz;
  ms_first integer;
  ms_again integer;
  ms_balances integer;
  ms_fills integer;
begin
  insert into auth.users (id, email) values (a, 'speed-check-' || a || '@example.invalid');
  insert into public.account_types (id, user_id, name, is_backtest, sort) values (ty, a, 'Check', false, 90);
  insert into public.accounts (id, user_id, account_type_id, name, currency, initial_balance, base_balance, start_date) values (acc, a, ty, 'Check', 'USD', 100000, 100000, '2010-01-01');
  insert into public.instruments (id, user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount, sort) values (inst, a, 'EURUSD', 'EUR/USD', 'forex', 0.0001, 'fixed', 10, 0);
  insert into public.models (id, user_id, name, slug) values (mdl, a, 'Check', 'check');
  -- Rule wording as long as a real model's, so a snapshot is about 5 KB.
  select jsonb_agg(jsonb_build_object('id', md5('g' || g)::uuid, 'title', 'Section ' || g, 'graded', true, 'rules', (
    select jsonb_agg(jsonb_build_object('id', md5(g || '.' || r)::uuid, 'text', 'Rule ' || r || ' ' || repeat('of the section, ', 5), 'kind', 'check', 'appliesTo', 'always', 'mistakeTag', null, 'result', 'met'))
    from generate_series(1, 7) r))) into groups from generate_series(1, 3) g;
  insert into public.trades (id, user_id, account_id, instrument_id, symbol, model_id, direction, trade_type, opened_at, closed_at, entry, exit, lots, stop, risk, gross, commission, net, r, r_status, result)
  select md5(a::text || i)::uuid, a, acc, inst, 'EURUSD', mdl, 'long', 'live', timestamptz '2010-01-04 09:00Z' + i * interval '1 day', timestamptz '2010-01-04 10:00Z' + i * interval '1 day', 1.08, 1.082, 1, 1.079, 100, 200, 5, 195, 1.95, 'ok', 'win'
  from generate_series(1, n) i;
  insert into public.trade_reviews (trade_id, user_id, model_id, snapshot, verdict, graded_at)
  select md5(a::text || i)::uuid, a, mdl, jsonb_build_object('schema', 1, 'r', 1.95, 'riskPct', 0.1, 'riskCapPct', 1, 'score', jsonb_build_object('basis', 'sections', 'passed', 3, 'total', 3),
    'model', jsonb_build_object('id', mdl, 'name', 'Check', 'passMark', 0.8), 'groups', jsonb_set(case when i % 4 = 0 then jsonb_set(groups, array['1', 'rules', (i % 7)::text, 'result'], '"missed"') else groups end, '{0,title}', to_jsonb('Section, wording ' || i % 100))), 'ok', now()
  from generate_series(1, n) i;
  insert into public.trade_legs (user_id, trade_id, account_id, side, at, price, lots, sort)
  select a, md5(a::text || i)::uuid, acc, x.side, timestamptz '2010-01-04 09:00Z' + i * interval '1 day' + x.sort * interval '1 hour', 1.08 + x.sort * 0.002, 1, x.sort
  from generate_series(1, n) i, (values ('buy', 0), ('sell', 1)) x(side, sort);
  insert into public.tag_categories (id, user_id, label, kind) values (cat, a, 'Check', 'custom');
  insert into public.tags (id, user_id, category_id, value) values (tag_1, a, cat, 'one'), (tag_2, a, cat, 'two');
  insert into public.trade_tags (trade_id, user_id, tag_id) select md5(a::text || i)::uuid, a, t from generate_series(1, n) i, unnest(array[tag_1, tag_2]) t;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  began := clock_timestamp();
  h := public.history_trades(array[acc]);
  ms_first := extract(milliseconds from clock_timestamp() - began) + 60000 * extract(minute from clock_timestamp() - began);
  began := clock_timestamp();
  perform public.history_trades(array[acc]);
  ms_again := extract(milliseconds from clock_timestamp() - began) + 60000 * extract(minute from clock_timestamp() - began);
  began := clock_timestamp();
  perform public.history_balances(array[acc]);
  ms_balances := extract(milliseconds from clock_timestamp() - began) + 60000 * extract(minute from clock_timestamp() - began);
  began := clock_timestamp();
  perform public.history_fills(array[acc]);
  ms_fills := extract(milliseconds from clock_timestamp() - began) + 60000 * extract(minute from clock_timestamp() - began);
  raise exception 'HISTORY_SPEED % on % trades: history_trades % ms, then % ms (% MB); history_balances % ms; history_fills % ms', case when greatest(ms_first, ms_again) < 1000 then 'PASS' else 'SLOW' end, jsonb_array_length(h -> 'trades'), ms_first, ms_again, round(length(h::text) / 1e6, 1), ms_balances, ms_fills;
end;
$speed$;
