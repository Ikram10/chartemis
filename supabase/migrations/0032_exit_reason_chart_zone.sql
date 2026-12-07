-- 0032: how a backtest trade closed, and the chart's time zone per session (V1.2 P1, PR A).
--
-- - trades.exit_reason: at target, at stop, at entry, or by hand. Only a typed trade names it
--   (trade_write writes it for source 'manual', never a missed trade; a table check holds it); an
--   import leaves it null, a save that doesn't send it keeps the one stored, null clears it, and a
--   trade turned missed drops it. trade_shape_ok refuses any other value.
-- - backtest_sessions.chart_zone: the time zone the replay chart shows, so the workbench reads the
--   row's times in it (null = your own). Not locked once the session has trades: stored instants
--   don't change, only how new times are read. A named zone (0006's pattern) the server knows.
--
-- Messages are in core's words (backtest/session.ts SESSION_PROBLEMS; drift tests). Every function
-- keeps its signature, so its grants stay as they were.

-- 1. Columns -----------------------------------------------------------------------------------------

alter table public.trades
  add column exit_reason text null
  constraint trades_exit_reason_check check (exit_reason in ('target', 'stop', 'entry', 'manual')),
  -- Only a typed trade that was taken names how it closed (every existing row is null, so it installs).
  add constraint trades_exit_reason_typed_check check (exit_reason is null or (source = 'manual' and trade_type <> 'missed'));

alter table public.backtest_sessions
  add column chart_zone text null
  constraint backtest_sessions_chart_zone_check check (chart_zone is null or char_length(chart_zone) between 1 and 64);

-- 2. The trade save path (replaced) -------------------------------------------------------------------

-- trade_shape_ok (0018): plus an optional exitReason.
create or replace function public.trade_shape_ok(p jsonb)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_typeof(p) = 'object'
    and p ?& array['id', 'accountId', 'instrumentId', 'modelId', 'discretionary', 'direction', 'tradeType', 'noStop', 'stop', 'target',
                   'entry', 'openedAt', 'gross', 'net', 'risk', 'r', 'rStatus', 'plannedR', 'pips', 'session', 'window', 'legs']
    and coalesce(p ->> 'id', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and coalesce(p ->> 'accountId', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and coalesce(p ->> 'instrumentId', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and (pg_catalog.jsonb_typeof(p -> 'modelId') = 'null' or coalesce(p ->> 'modelId', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    and pg_catalog.jsonb_typeof(p -> 'discretionary') = 'boolean'
    and pg_catalog.jsonb_typeof(p -> 'noStop') = 'boolean'
    and coalesce(p ->> 'direction', '') in ('long', 'short')
    and coalesce(p ->> 'tradeType', '') in ('live', 'missed', 'sample')
    and coalesce(p ->> 'rStatus', '') in ('ok', 'no-stop', 'invalid-stop', 'no-pip-value', 'missed')
    and public.trade_num_ok(p -> 'stop') and public.trade_num_ok(p -> 'target')
    and public.trade_num_ok(p -> 'entry') and public.trade_num_ok(p -> 'gross') and public.trade_num_ok(p -> 'net')
    and public.trade_num_ok(p -> 'risk') and public.trade_num_ok(p -> 'r') and public.trade_num_ok(p -> 'plannedR')
    and public.trade_num_ok(p -> 'pips')
    and coalesce((p ->> 'plannedR')::numeric > 0, true) and coalesce((p ->> 'risk')::numeric > 0, true)
    and (pg_catalog.jsonb_typeof(p -> 'openedAt') = 'null' or public.trade_ts(p -> 'openedAt') is not null)
    and (pg_catalog.jsonb_typeof(p -> 'session') = 'null' or (pg_catalog.jsonb_typeof(p -> 'session') = 'string' and char_length(p ->> 'session') <= 40 and (p ->> 'session') !~ '[\r\n\v\f\u0085\u2028\u2029]'))
    and (pg_catalog.jsonb_typeof(p -> 'window') = 'null' or (pg_catalog.jsonb_typeof(p -> 'window') = 'string' and char_length(p ->> 'window') <= 40 and (p ->> 'window') !~ '[\r\n\v\f\u0085\u2028\u2029]'))
    and (not p ? 'exitReason' or pg_catalog.jsonb_typeof(p -> 'exitReason') = 'null' or coalesce(p ->> 'exitReason', '') in ('target', 'stop', 'entry', 'manual'))
    and pg_catalog.jsonb_typeof(p -> 'legs') = 'array' and pg_catalog.jsonb_array_length(p -> 'legs') <= 50
    and not exists (select 1 from pg_catalog.jsonb_array_elements(p -> 'legs') e where not public.trade_leg_shape_ok(e.value)), false)
$$;


-- trade_write (0027): writes exit_reason on a typed trade; an update without it keeps the stored one.
create or replace function public.trade_write(me uuid, p jsonb, p_source text, p_import uuid, p_position text, p_leg_imports jsonb, p_hash text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid := (p ->> 'id')::uuid;
  v_account uuid := (p ->> 'accountId')::uuid;
  missed boolean := p ->> 'tradeType' = 'missed';
  open_side text := case when p ->> 'direction' = 'long' then 'buy' else 'sell' end;
  v_open timestamptz;
  v_close timestamptz;
  v_entry numeric;
  v_exit numeric;
  v_lots numeric;
  v_comm numeric;
  v_swap numeric;
  v_be numeric;
  -- R worked out here (net ÷ risk), so the result is decided on it, not on the payload's rounding.
  v_r numeric := case when p ->> 'rStatus' = 'ok' then public.settings_num(p -> 'net') / public.settings_num(p -> 'risk') end;
  v_symbol text;
begin
  select symbol into v_symbol from public.instruments where id = (p ->> 'instrumentId')::uuid and user_id = me;
  select breakeven_r into v_be from public.accounts where id = v_account and user_id = me;
  if missed then
    v_open := public.trade_ts(p -> 'openedAt');
    v_entry := public.settings_num(p -> 'entry');
    v_comm := 0;
    v_swap := 0;
  else
    select min(public.trade_ts(e.value -> 'at')), max(public.trade_ts(e.value -> 'at')),
           sum((e.value ->> 'price')::numeric * (e.value ->> 'lots')::numeric) filter (where e.value ->> 'side' = open_side)
             / sum((e.value ->> 'lots')::numeric) filter (where e.value ->> 'side' = open_side),
           sum((e.value ->> 'price')::numeric * (e.value ->> 'lots')::numeric) filter (where e.value ->> 'side' <> open_side)
             / sum((e.value ->> 'lots')::numeric) filter (where e.value ->> 'side' <> open_side),
           sum((e.value ->> 'lots')::numeric) filter (where e.value ->> 'side' = open_side),
           sum((e.value ->> 'commission')::numeric), sum((e.value ->> 'swap')::numeric)
    into v_open, v_close, v_entry, v_exit, v_lots, v_comm, v_swap
    from pg_catalog.jsonb_array_elements(p -> 'legs') e;
  end if;

  insert into public.trades as t (
    id, user_id, account_id, instrument_id, symbol, model_id, discretionary, direction, trade_type,
    opened_at, closed_at, entry, exit, lots, stop, target, no_stop, risk, gross, commission, swap, net, r, r_status,
    result, pips, planned_r, session, "window", source, import_id, position_id, save_hash, backtest_session_id, exit_reason
  ) values (
    v_id, me, v_account, (p ->> 'instrumentId')::uuid, v_symbol, (p ->> 'modelId')::uuid, (p -> 'discretionary')::boolean,
    p ->> 'direction', p ->> 'tradeType', v_open, v_close, v_entry, v_exit, v_lots,
    case when (p -> 'noStop')::boolean then null else public.settings_num(p -> 'stop') end, public.settings_num(p -> 'target'),
    (p -> 'noStop')::boolean, public.settings_num(p -> 'risk'), public.settings_num(p -> 'gross'), v_comm, v_swap,
    public.settings_num(p -> 'net'), v_r, p ->> 'rStatus',
    case when v_r is null then null when abs(v_r) <= v_be + 1e-9 then 'breakeven' when v_r > 0 then 'win' else 'loss' end,
    public.settings_num(p -> 'pips'), public.settings_num(p -> 'plannedR'), p ->> 'session', p ->> 'window',
    p_source, p_import, p_position, p_hash, (p ->> 'backtestSessionId')::uuid,
    -- 0032: only a typed trade names how it closed; an import never does.
    case when p_source = 'manual' and not missed then p ->> 'exitReason' end
  )
  on conflict (id) do update set
    account_id = excluded.account_id, instrument_id = excluded.instrument_id, symbol = excluded.symbol,
    model_id = excluded.model_id, discretionary = excluded.discretionary, direction = excluded.direction,
    trade_type = excluded.trade_type, opened_at = excluded.opened_at, closed_at = excluded.closed_at,
    entry = excluded.entry, exit = excluded.exit, lots = excluded.lots, stop = excluded.stop, target = excluded.target,
    no_stop = excluded.no_stop, risk = excluded.risk, gross = excluded.gross, commission = excluded.commission,
    swap = excluded.swap, net = excluded.net, r = excluded.r, r_status = excluded.r_status, result = excluded.result,
    pips = excluded.pips, planned_r = excluded.planned_r, session = excluded.session, "window" = excluded."window",
    -- 0032: a missed trade has none; null clears it; a save that names none (an import's merge, an
    -- older form) keeps the one stored.
    exit_reason = case when excluded.trade_type = 'missed' then null
                       when p_source = 'manual' and p ? 'exitReason' then excluded.exit_reason
                       else t.exit_reason end,
    rev = t.rev + 1, updated_at = now()
  where t.user_id = me;

  delete from public.trade_legs where trade_id = v_id and user_id = me;
  insert into public.trade_legs (user_id, trade_id, account_id, side, at, price, lots, commission, swap, dedupe_key, import_id, sort)
  select me, v_id, v_account, e.value ->> 'side', public.trade_ts(e.value -> 'at'), (e.value ->> 'price')::numeric,
         (e.value ->> 'lots')::numeric, (e.value ->> 'commission')::numeric, (e.value ->> 'swap')::numeric,
         nullif(e.value ->> 'dedupeKey', ''),
         -- A close already in keeps the import that brought it; a new one carries this import.
         coalesce((p_leg_imports ->> (e.value ->> 'dedupeKey'))::uuid, p_import), e.ordinality
  from pg_catalog.jsonb_array_elements(p -> 'legs') with ordinality e;
end;
$$;


-- 3. Sessions (replaced) -------------------------------------------------------------------------------

-- backtest_session_problem (0030): plus the chart zone, last.
create or replace function public.backtest_session_problem(p jsonb)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_name text := case when pg_catalog.jsonb_typeof(p -> 'name') = 'string' then public.settings_trim(p ->> 'name') else '' end;
  uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if char_length(v_name) < 1 or char_length(v_name) > 80 or v_name ~ '[\r\n\v\f\u0085  ]' then
    return 'Give the session a name of up to 80 characters, on one line.';
  end if;
  if pg_catalog.jsonb_typeof(p -> 'account_id') is distinct from 'string' or (p ->> 'account_id') !~* uuid_re then
    return 'Choose a backtest account.';
  end if;
  if pg_catalog.jsonb_typeof(p -> 'model_id') is distinct from 'string' or (p ->> 'model_id') !~* uuid_re then
    return 'Choose a model.';
  end if;
  if not (public.backtest_date_ok(p -> 'studied_on') and public.backtest_date_ok(p -> 'range_from') and public.backtest_date_ok(p -> 'range_to')) then
    return 'Dates must be real days between 2000 and 2100.';
  end if;
  if (p ->> 'range_to')::date < (p ->> 'range_from')::date then
    return 'The market range must end on or after its start.';
  end if;
  if pg_catalog.jsonb_typeof(p -> 'symbol') is distinct from 'null'
     and not (pg_catalog.jsonb_typeof(p -> 'symbol') = 'string' and (p ->> 'symbol') ~ '^[A-Za-z0-9._-]{1,20}$') then
    return 'A symbol is up to 20 letters or digits, with no spaces.';
  end if;
  if pg_catalog.jsonb_typeof(p -> 'risk_pct') is distinct from 'null' and not public.backtest_num_ok(p -> 'risk_pct', 0, 100, true) then
    return 'Risk per trade must be more than 0% and at most 100%, with at most 2 decimals.';
  end if;
  if not public.instrument_num_ok(p -> 'commission_per_lot', 0, 1000, 4) then
    return 'Cost per unit must be from 0 to 1,000, with at most 4 decimals.';
  end if;
  if not public.backtest_rates_ok(p -> 'fx_rates') then
    return 'Each rate is a currency like USD and a number above 0, at most 1,000,000 with at most 6 decimals; at most 10 rates.';
  end if;
  if pg_catalog.jsonb_typeof(p -> 'target_trades') is distinct from 'null'
     and not (pg_catalog.jsonb_typeof(p -> 'target_trades') = 'number'
              and (p ->> 'target_trades')::numeric = trunc((p ->> 'target_trades')::numeric)
              and (p ->> 'target_trades')::numeric between 1 and 10000) then
    return 'The sample goal is a whole number of trades from 1 to 10,000.';
  end if;
  if pg_catalog.jsonb_typeof(p -> 'chart_zone') is distinct from 'null'
     and not (pg_catalog.jsonb_typeof(p -> 'chart_zone') = 'string'
              and char_length(p ->> 'chart_zone') <= 64
              and (p ->> 'chart_zone') ~ '^(UTC|(Africa|America|Antarctica|Asia|Atlantic|Australia|Europe|Indian|Pacific)/[A-Za-z0-9_+-]+(/[A-Za-z0-9_+-]+)*)$'
              and exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p ->> 'chart_zone')) then
    return 'Pick the chart''s time zone from the list, or leave it blank for your own.';
  end if;
  return null;
end;
$$;


-- save_backtest_session (0030): takes and stores chart_zone.
create or replace function public.save_backtest_session(p_id uuid, p jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  keys constant text[] := array['name', 'account_id', 'model_id', 'studied_on', 'range_from', 'range_to', 'symbol', 'risk_pct', 'commission_per_lot', 'fx_rates', 'target_trades', 'chart_zone'];
  cur public.backtest_sessions;
  problem text;
  v_account uuid;
  v_model uuid;
  v_status text;
  v_bt boolean;
  v_model_archived timestamptz;
  v_used boolean;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_rev is null or p_rev < 0 or pg_catalog.jsonb_typeof(p) is distinct from 'object'
     or not (p ?& keys)
     or exists (select 1 from pg_catalog.jsonb_object_keys(p) k where k <> all (keys))
     or pg_catalog.jsonb_typeof(p -> 'name') <> 'string'
     or pg_catalog.jsonb_typeof(p -> 'account_id') <> 'string' or pg_catalog.jsonb_typeof(p -> 'model_id') <> 'string'
     or pg_catalog.jsonb_typeof(p -> 'studied_on') <> 'string' or pg_catalog.jsonb_typeof(p -> 'range_from') <> 'string'
     or pg_catalog.jsonb_typeof(p -> 'range_to') <> 'string'
     or pg_catalog.jsonb_typeof(p -> 'symbol') not in ('null', 'string')
     or pg_catalog.jsonb_typeof(p -> 'risk_pct') not in ('null', 'number')
     or pg_catalog.jsonb_typeof(p -> 'commission_per_lot') not in ('null', 'number')
     or pg_catalog.jsonb_typeof(p -> 'fx_rates') <> 'object'
     or pg_catalog.jsonb_typeof(p -> 'target_trades') not in ('null', 'number')
     or pg_catalog.jsonb_typeof(p -> 'chart_zone') not in ('null', 'string') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  problem := public.backtest_session_problem(p);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  v_account := (p ->> 'account_id')::uuid;
  v_model := (p ->> 'model_id')::uuid;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('backtest:' || me::text, 0));
  select a.status into v_status from public.accounts a where a.id = v_account and a.user_id = me for share;
  if not found then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform 1 from public.account_types ty join public.accounts a on a.account_type_id = ty.id where a.id = v_account for share of ty;
  v_bt := public.is_backtest_account(me, v_account);
  select archived_at into v_model_archived from public.models where id = v_model and user_id = me;
  if not found then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if not v_bt then
    raise exception 'Choose a backtest account.' using errcode = '23514';
  end if;
  select * into cur from public.backtest_sessions where id = p_id and user_id = me for update;
  if coalesce(cur.rev, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if p_rev > 0 and cur.archived_at is not null then
    raise exception 'This session is archived. Restore it to change it.' using errcode = '23514';
  end if;
  v_used := p_rev > 0 and (exists (select 1 from public.trades t where t.backtest_session_id = p_id)
                           or exists (select 1 from public.imports i where i.backtest_session_id = p_id));
  -- Guardrails 3 and 4: a session with trades (or imports) keeps its account and model.
  if v_used and (cur.account_id, cur.model_id) is distinct from (v_account, v_model) then
    raise exception 'A session with trades keeps its account and model.' using errcode = '23514';
  end if;
  -- V1.2 P0-4: its trades were sized and costed on these rates, so they stay.
  if v_used and cur.fx_rates is distinct from (p -> 'fx_rates') then
    raise exception 'A session with trades keeps its currency rates.' using errcode = '23514';
  end if;
  if v_status <> 'active' and (p_rev = 0 or cur.account_id <> v_account) then
    raise exception 'This account is archived. Restore it to add sessions.' using errcode = '23514';
  end if;
  if v_model_archived is not null and (p_rev = 0 or cur.model_id <> v_model) then
    raise exception 'This model is archived. Restore it, or pick another model.' using errcode = '23514';
  end if;
  if p_rev = 0 then
    if exists (select 1 from public.backtest_sessions where id = p_id) then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    if (select count(*) from public.backtest_sessions where user_id = me) >= 1000 then
      raise exception 'You have 1,000 sessions, the most there can be.' using errcode = '23514';
    end if;
    insert into public.backtest_sessions (id, user_id, account_id, model_id, name, studied_on, range_from, range_to, symbol,
                                          risk_pct, commission_per_lot, fx_rates, target_trades, chart_zone)
    values (p_id, me, v_account, v_model, public.settings_trim(p ->> 'name'), (p ->> 'studied_on')::date, (p ->> 'range_from')::date,
            (p ->> 'range_to')::date, p ->> 'symbol', (p ->> 'risk_pct')::numeric, (p ->> 'commission_per_lot')::numeric,
            p -> 'fx_rates', (p ->> 'target_trades')::integer, p ->> 'chart_zone')
    returning rev into v_rev;
    return v_rev;
  end if;
  update public.backtest_sessions set account_id = v_account, model_id = v_model, name = public.settings_trim(p ->> 'name'),
         studied_on = (p ->> 'studied_on')::date, range_from = (p ->> 'range_from')::date, range_to = (p ->> 'range_to')::date,
         symbol = p ->> 'symbol', risk_pct = (p ->> 'risk_pct')::numeric, commission_per_lot = (p ->> 'commission_per_lot')::numeric,
         fx_rates = p -> 'fx_rates', target_trades = (p ->> 'target_trades')::integer, chart_zone = p ->> 'chart_zone', rev = rev + 1, updated_at = pg_catalog.now()
  where id = p_id and user_id = me
  returning rev into v_rev;
  return v_rev;
end;
$$;
