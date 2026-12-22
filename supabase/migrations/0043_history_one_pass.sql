-- 0043 The history reads take grades, tags and fills in one pass (readiness plan 3.2, 22 Dec 2026).
--
-- 0042's speed check took 4.2 s for 5,000 trades on staging, against 0.6 s on a new database. Each trade
-- looked up its own grade, tags and fills. While a table's statistics still say it holds next to nothing,
-- the planner answers such a lookup by reading everything of the user's: 5,000 grades, 5,000 times.
-- Statistics catch up some time after a large import or grading session, so the reads must not depend on
-- them:
-- - grades, tags and fills are joined to the trades instead, and with enable_nestloop off the planner
--   matches them by hash or merge, reading each once (the rules inside a grade still unfold trade by
--   trade, the only way they can);
-- - jit off: that setting inflates the planner's cost, which would start a compile longer than the read;
-- - work_mem 16MB for history_trades: its sorts carry each grade, and spilled to disk at the default. It
--   counts per sort, so it stays modest for a small server.
-- The settings hold only while a function runs. What the functions return is unchanged.
--
-- history_balances reads one table and stays as 0042 wrote it, apart from who may call it (end of file).

create or replace function public.history_trades(p_accounts uuid[], p_session uuid default null, p_limit integer default 20000)
returns jsonb
language sql
stable
security invoker
set search_path = ''
set enable_nestloop = off
set jit = off
set work_mem = '16MB'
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
  ), tagged as materialized (
    select x.trade_id, pg_catalog.jsonb_agg(x.tag_id order by x.tag_id) as tag_ids from public.trade_tags x join kept k on k.id = x.trade_id group by x.trade_id
  ), graded as materialized (
    select k.*, r.trade_id is not null as has_grade, r.verdict, r.a_plus, r.discretionary as g_discretionary, r.model_id as g_model_id, r.graded_at, r.emotion,
      r.execution_stars, r.snapshot, c.shape, c.codes,
      coalesce(x.tag_ids, '[]') as tag_ids
    from kept k
    left join public.trade_reviews r on r.trade_id = k.id
    left join tagged x on x.trade_id = k.id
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

create or replace function public.history_fills(p_accounts uuid[], p_session uuid default null, p_limit integer default 20000)
returns jsonb
language sql
stable
security invoker
set search_path = ''
set enable_nestloop = off
set jit = off
as $$
  with picked as materialized (
    select t.id, t.closed_at from public.trades t
    where t.account_id = any (p_accounts) and (p_session is null or t.backtest_session_id = p_session)
      and t.archived_at is null and t.trade_type = 'live' and t.closed_at is not null and t.net is not null
    order by t.closed_at desc, t.id
    limit least(greatest(coalesce(p_limit, 20000), 1), 20000) + 1
  ), kept as materialized (
    select p.* from picked p order by p.closed_at desc, p.id limit least(greatest(coalesce(p_limit, 20000), 1), 20000)
  ), filled as materialized (
    select l.trade_id, pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(l.side, l.at, l.price, l.lots, l.sort) order by l.at, l.sort, l.id) as fills
    from public.trade_legs l join kept k on k.id = l.trade_id group by l.trade_id
  )
  select pg_catalog.jsonb_build_object(
    'more', (select count(*) from picked) > (select count(*) from kept),
    'trades', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(k.id, coalesce(f.fills, '[]')) order by k.closed_at desc, k.id), '[]')
      from kept k left join filled f on f.trade_id = k.id)
  )
$$;

-- Signed-in users only. Supabase grants every new function to service_role as well, which 0042 left in
-- place; that role skips row-level security, and nothing of ours calls these reads with it.
revoke execute on function public.history_trades(uuid[], uuid, integer) from public, anon, service_role;
revoke execute on function public.history_balances(uuid[], integer) from public, anon, service_role;
revoke execute on function public.history_fills(uuid[], uuid, integer) from public, anon, service_role;
grant execute on function public.history_trades(uuid[], uuid, integer) to authenticated;
grant execute on function public.history_balances(uuid[], integer) to authenticated;
grant execute on function public.history_fills(uuid[], uuid, integer) to authenticated;
