-- Adds a throwaway account with 5,000 graded trades to your own user, to time the real pages (readiness
-- plan 3.3). STAGING ONLY, and only through `node supabase/scripts/speed-data.mjs add`. Unlike
-- history_speed.sql, what it adds stays until `speed-data.mjs remove`.
--
-- Everything has a fixed id (5beed000-…) and hangs off one account, model, tag group and instrument, all named
-- "Speed test". Nothing you already have is changed. It refuses when any of it is already there, when a name
-- is taken, or when more than one user has accounts; it adds everything or nothing.

do $add$
declare
  a uuid;
  acc constant uuid := '5beed000-0000-4000-8000-000000000001';
  inst constant uuid := '5beed000-0000-4000-8000-000000000003';
  mdl constant uuid := '5beed000-0000-4000-8000-000000000002';
  cat constant uuid := '5beed000-0000-4000-8000-000000000004';
  tag_1 constant uuid := '5beed000-0000-4000-8000-000000000005';
  tag_2 constant uuid := '5beed000-0000-4000-8000-000000000006';
  n constant integer := 5000;
  groups jsonb;
begin
  if current_setting('chartemis.speed_data', true) is distinct from 'staging' then raise exception 'REFUSED: run this through supabase/scripts/speed-data.mjs'; end if;
  if (select count(distinct x.user_id) from public.accounts x) <> 1 then raise exception 'REFUSED: expected exactly one user with accounts'; end if;
  select x.user_id into a from public.accounts x limit 1;
  if exists (select 1 from public.accounts x where x.id = acc) or exists (select 1 from public.models x where x.id = mdl) or exists (select 1 from public.instruments x where x.id = inst) or exists (select 1 from public.tag_categories x where x.id = cat) then
    raise exception 'REFUSED: the speed test data is already there';
  end if;
  if exists (select 1 from public.accounts x where x.user_id = a and x.name = 'Speed test') or exists (select 1 from public.models x where x.user_id = a and (x.slug = 'speed-test' or x.name = 'Speed test'))
    or exists (select 1 from public.instruments x where x.user_id = a and x.symbol = 'SPEEDTEST') or exists (select 1 from public.tag_categories x where x.user_id = a and x.label = 'Speed test') then
    raise exception 'REFUSED: something of yours is already called Speed test';
  end if;

  insert into public.accounts (id, user_id, account_type_id, name, currency, initial_balance, base_balance, start_date)
  select acc, a, t.id, 'Speed test', coalesce((select x.currency from public.accounts x join public.account_types y on y.id = x.account_type_id where x.user_id = a and not y.is_backtest group by x.currency order by count(*) desc limit 1), 'USD'), 100000, 100000, current_date - 4000
  from public.account_types t where t.user_id = a and not t.is_backtest order by t.sort limit 1;
  if not found then raise exception 'REFUSED: no live account type'; end if;
  insert into public.instruments (id, user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount, sort) values (inst, a, 'SPEEDTEST', 'Speed test', 'forex', 0.0001, 'fixed', 10, 999);
  insert into public.models (id, user_id, name, slug) values (mdl, a, 'Speed test', 'speed-test');
  select jsonb_agg(jsonb_build_object('id', md5('g' || g)::uuid, 'title', 'Section ' || g, 'graded', true, 'rules', (
    select jsonb_agg(jsonb_build_object('id', md5(g || '.' || r)::uuid, 'text', 'Rule ' || r || ' ' || repeat('of the section, ', 5), 'kind', 'check', 'appliesTo', 'always', 'mistakeTag', null, 'result', 'met'))
    from generate_series(1, 7) r))) into groups from generate_series(1, 3) g;

  -- Two trades a weekday, back from yesterday: about ten years. Three in five win 2R before costs.
  insert into public.trades (id, user_id, account_id, instrument_id, symbol, model_id, direction, trade_type, opened_at, closed_at, entry, exit, lots, stop, risk, gross, commission, net, r, r_status, result)
  select md5(acc::text || i)::uuid, a, acc, inst, 'SPEEDTEST', mdl, 'long', 'live', x.at, x.at + interval '1 hour', 1.08, case when won then 1.082 else 1.079 end, 1, 1.079, 100,
    case when won then 200 else -100 end, 5, case when won then 195 else -105 end, case when won then 1.95 else -1.05 end, 'ok', case when won then 'win' else 'loss' end
  from (select row_number() over (order by d.day, h.hour) as i, d.day + h.hour * interval '1 hour' as at
        from (select g::timestamptz as day from generate_series(current_date - 4000, current_date - 1, interval '1 day') g where extract(isodow from g) < 6 order by g desc limit n / 2) d, (values (8), (13)) h(hour)) x
  cross join lateral (select x.i % 5 in (0, 2, 3) as won) w;
  insert into public.trade_reviews (trade_id, user_id, model_id, snapshot, verdict, graded_at)
  select md5(acc::text || i)::uuid, a, mdl, jsonb_build_object('schema', 1, 'r', case when i % 5 in (0, 2, 3) then 1.95 else -1.05 end, 'riskPct', 0.1, 'riskCapPct', 1,
    'score', jsonb_build_object('basis', 'sections', 'passed', case when i % 4 = 0 then 2 else 3 end, 'total', 3), 'model', jsonb_build_object('id', mdl, 'name', 'Speed test', 'passMark', 0.6),
    'groups', jsonb_set(case when i % 4 = 0 then jsonb_set(groups, array['1', 'rules', (i % 7)::text, 'result'], '"missed"') else groups end, '{0,title}', to_jsonb('Section, wording ' || i % 100))), 'ok', now()
  from generate_series(1, n) i;
  insert into public.trade_legs (id, user_id, trade_id, account_id, side, at, price, lots, sort)
  select md5(t.id::text || '-' || x.sort)::uuid, a, t.id, acc, x.side, case x.sort when 0 then t.opened_at else t.closed_at end, case x.sort when 0 then t.entry else t.exit end, 1, x.sort
  from public.trades t, (values ('buy', 0), ('sell', 1)) x(side, sort) where t.account_id = acc;
  insert into public.tag_categories (id, user_id, label, kind) values (cat, a, 'Speed test', 'custom');
  insert into public.tags (id, user_id, category_id, value) values (tag_1, a, cat, 'one'), (tag_2, a, cat, 'two');
  insert into public.trade_tags (trade_id, user_id, tag_id) select md5(acc::text || i)::uuid, a, t from generate_series(1, n) i, unnest(array[tag_1, tag_2]) t;
end;
$add$;

select 'SPEED_DATA ADDED' as result, count(*) as trades from public.trades t where t.account_id = '5beed000-0000-4000-8000-000000000001';
