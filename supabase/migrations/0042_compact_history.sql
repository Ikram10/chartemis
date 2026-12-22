-- 0042 Compact history reads (readiness plan 3.2, 22 Dec 2026).
--
-- A page's figures need every closed trade with its grade. Read through the API that is one request per
-- 1,000 trades and one per 100 grades, each grade with its whole snapshot (about 5 KB): 690 requests and
-- 126 MB for 20,000 trades, against 5 GB a month on the free plan. These three functions answer in one
-- request each. They only hand rows over: every figure is still worked out in packages/core.
--
-- - history_trades: closed live trades with their grade and tags, newest first. Grades on the same rules
--   repeat the same wording, so each distinct set of rules is sent once (`shapes`) and each grade names
--   its set and one letter per rule. lib/trades/history.ts puts them back together, exactly as graded
--   (non-negotiable 3); a snapshot it can't read is still told apart from a good one.
-- - history_balances: only the columns balances, limits and headline figures read, oldest first.
-- - history_fills: the fills of the same trades as history_trades, for the drawdown taken fill by fill.
--
-- All are `security invoker` and select-only: row-level security on trades, trade_legs, trade_reviews and
-- trade_tags decides what comes back, as for any read. They return one jsonb value, so the API's 1,000-row cap can't
-- cut a history short; one more trade than asked for is sent as `more: true`, never silently dropped.

create function public.history_trades(p_accounts uuid[], p_session uuid default null, p_limit integer default 20000)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with picked as materialized (
    select t.* from public.trades t
    where t.account_id = any (p_accounts) and (p_session is null or t.backtest_session_id = p_session)
      and t.archived_at is null and t.trade_type = 'live' and t.closed_at is not null and t.net is not null
    order by t.closed_at desc, t.id
    limit least(greatest(coalesce(p_limit, 20000), 1), 20000) + 1
  ), kept as materialized (
    select p.*, pg_catalog.row_number() over (order by p.closed_at desc, p.id) as n from picked p
    order by p.closed_at desc, p.id
    limit least(greatest(coalesce(p_limit, 20000), 1), 20000)
  ), graded as materialized (
    -- Each trade looks up its own grade and tags by index: joining the lists afterwards made the planner
    -- compare every trade with every grade (17 s at 5,000 trades).
    select k.*, r.trade_id is not null as has_grade, r.verdict, r.a_plus, r.discretionary as g_discretionary, r.model_id as g_model_id, r.graded_at, r.emotion,
      r.execution_stars, r.snapshot, c.shape, c.codes,
      (select coalesce(pg_catalog.jsonb_agg(x.tag_id order by x.tag_id), '[]') from public.trade_tags x where x.trade_id = k.id) as tag_ids
    from kept k
    left join lateral (select v.* from public.trade_reviews v where v.trade_id = k.id limit 1) r on true
    left join lateral (
      -- The rules without their results, as JSON text (so no wording can imitate another), and the results.
      select pg_catalog.md5(pg_catalog.string_agg(g.shape, ',' order by g.o)) as shape, pg_catalog.string_agg(g.codes, '' order by g.o) as codes
      from (
        select e.ordinality as o,
          pg_catalog.concat_ws(':', coalesce((e.value -> 'id')::text, '-'), coalesce((e.value -> 'title')::text, '-'), coalesce((e.value -> 'graded')::text, '-'),
            coalesce(pg_catalog.jsonb_typeof(e.value -> 'rules'), '-'), '[' || coalesce(x.shape, '') || ']') as shape,
          coalesce(x.codes, '') as codes
        from pg_catalog.jsonb_array_elements(case when pg_catalog.jsonb_typeof(r.snapshot -> 'groups') = 'array' then r.snapshot -> 'groups' else '[]' end) with ordinality e
        cross join lateral (
          select
            pg_catalog.string_agg(pg_catalog.concat_ws(':', coalesce((u.value -> 'id')::text, '-'), coalesce((u.value -> 'text')::text, '-'), coalesce((u.value -> 'kind')::text, '-')), ',' order by u.ordinality) as shape,
            pg_catalog.string_agg(case u.value ->> 'result' when 'met' then 'm' when 'missed' then 'x' when 'na' then 'n' when 'undecided' then 'u' else '?' end, '' order by u.ordinality) as codes
          from pg_catalog.jsonb_array_elements(case when pg_catalog.jsonb_typeof(e.value -> 'rules') = 'array' then e.value -> 'rules' else '[]' end) with ordinality u
        ) x
      ) g
    ) c on true
  ), numbered as materialized (
    -- Each distinct set of rules numbered from 0, on the trade itself: no join, so many wordings stay quick.
    select g.*, case when g.shape is not null then pg_catalog.dense_rank() over (order by g.shape) - 1 end as i from graded g
  ), sets as materialized (
    select distinct on (g.i) g.i, g.snapshot from numbered g where g.i is not null order by g.i, g.n
  )
  select pg_catalog.jsonb_build_object(
    'more', (select count(*) from picked) > (select count(*) from kept),
    'shapes', (
      select coalesce(pg_catalog.jsonb_agg((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(e.value -> 'id', e.value -> 'title', e.value -> 'graded',
          case when pg_catalog.jsonb_typeof(e.value -> 'rules') = 'array' then (
            select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(u.value -> 'id', u.value -> 'text', u.value -> 'kind') order by u.ordinality), '[]')
            from pg_catalog.jsonb_array_elements(e.value -> 'rules') with ordinality u) end) order by e.ordinality)
        from pg_catalog.jsonb_array_elements(s.snapshot -> 'groups') with ordinality e) order by s.i), '[]')
      from sets s),
    'trades', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(
        g.id, g.account_id, g.backtest_session_id, g.instrument_id, g.symbol, g.opened_at, g.closed_at, g.net, g.gross, g.commission, g.swap, g.r, g.risk,
        g.lots, g.pips, g.direction, g.planned_r, g.model_id, g.discretionary, g.session, g."window", g.exit_reason, g.entry, g.stop, g.stop_source,
        g.mae, g.mfe, g.r_status, g.result, g.tag_ids,
        case when g.has_grade then pg_catalog.jsonb_build_array(
          g.verdict, g.a_plus, g.g_discretionary, g.g_model_id, g.graded_at, g.emotion, g.execution_stars,
          g.snapshot -> 'schema', g.snapshot -> 'r', g.snapshot -> 'riskPct', g.snapshot -> 'riskCapPct',
          g.snapshot -> 'score' -> 'passed', g.snapshot -> 'score' -> 'total', g.snapshot -> 'model' -> 'id', g.snapshot -> 'model' -> 'passMark',
          case when pg_catalog.jsonb_typeof(g.snapshot -> 'groups') = 'array' then coalesce(g.i, -1) end, g.codes) end
      ) order by g.n), '[]')
      from numbered g)
  )
$$;

create function public.history_balances(p_accounts uuid[], p_limit integer default 20000)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with picked as materialized (
    select t.* from public.trades t
    where t.account_id = any (p_accounts) and t.archived_at is null and t.trade_type = 'live' and t.closed_at is not null and t.net is not null
    order by t.closed_at, t.id
    limit least(greatest(coalesce(p_limit, 20000), 1), 20000) + 1
  )
  select pg_catalog.jsonb_build_object(
    'more', (select count(*) from picked) > least(greatest(coalesce(p_limit, 20000), 1), 20000),
    'trades', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(
        p.id, p.account_id, p.opened_at, p.closed_at, p.net, p.gross, p.commission, p.swap, p.r, p.risk, p.lots, p.pips, p.direction, p.planned_r
      ) order by p.closed_at, p.id), '[]')
      from picked p)
  )
$$;

-- Each trade: its id, then its fills in time order as [side, at, price, lots, sort].
create function public.history_fills(p_accounts uuid[], p_session uuid default null, p_limit integer default 20000)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with picked as materialized (
    select t.id, t.closed_at from public.trades t
    where t.account_id = any (p_accounts) and (p_session is null or t.backtest_session_id = p_session)
      and t.archived_at is null and t.trade_type = 'live' and t.closed_at is not null and t.net is not null
    order by t.closed_at desc, t.id
    limit least(greatest(coalesce(p_limit, 20000), 1), 20000) + 1
  ), kept as materialized (
    select p.* from picked p order by p.closed_at desc, p.id limit least(greatest(coalesce(p_limit, 20000), 1), 20000)
  )
  select pg_catalog.jsonb_build_object(
    'more', (select count(*) from picked) > (select count(*) from kept),
    'trades', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(k.id, (
        select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(l.side, l.at, l.price, l.lots, l.sort) order by l.at, l.sort, l.id), '[]')
        from public.trade_legs l where l.trade_id = k.id)) order by k.closed_at desc, k.id), '[]')
      from kept k)
  )
$$;

revoke execute on function public.history_trades(uuid[], uuid, integer) from public, anon;
revoke execute on function public.history_balances(uuid[], integer) from public, anon;
revoke execute on function public.history_fills(uuid[], uuid, integer) from public, anon;
grant execute on function public.history_trades(uuid[], uuid, integer) to authenticated;
grant execute on function public.history_balances(uuid[], integer) to authenticated;
grant execute on function public.history_fills(uuid[], uuid, integer) to authenticated;
