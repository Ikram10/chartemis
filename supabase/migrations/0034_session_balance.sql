-- 0034: a backtest session sizes on its own balance, and its imports use its rates (Ikram, 9 Dec 2026).
--
-- - Q190: trades.sized_balance, the session's running balance a trade was sized on (the account's
--   starting balance plus the net of that session's trades closed before it opened; other sessions,
--   payouts and resets don't count). Sent by quick entry, Add trade and import into a session;
--   stored once (a merge, an edit or a retry keeps it), so grading checks the risk cap on the same
--   figure (Q183). Session trades only (a table check, and trade_owner_problem refuses it elsewhere).
--   SQL can't check the figure itself, as with gross: a direct call can only misstate your own trade.
-- - Q199: an import into a session costs a foreign pip value on the session's rates, so every new
--   session trade, imported ones too, now names its rates and they are compared under the session's
--   lock (0031's check, widened).
-- - Q200: save_backtest_session refuses a change to risk_pct or commission_per_lot once the session
--   has trades or imports, as it already does for its rates.
--
-- Messages are in core's words (backtest/session.ts SESSION_PROBLEMS; drift tests). Every function
-- keeps its signature, so its grants stay as they were.

-- 1. Column --------------------------------------------------------------------------------------------

alter table public.trades
  add column sized_balance numeric null
  constraint trades_sized_balance_check check (sized_balance is null or (sized_balance >= 0.01 and sized_balance < 1e12 and backtest_session_id is not null));

-- 2. The trade save path (replaced) ---------------------------------------------------------------------

-- trade_shape_ok (0032): plus an optional sizedBalance.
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
    -- 0034 (Q190): the session balance the trade was sized on, at least a cent when sent.
    and (not p ? 'sizedBalance' or (pg_catalog.jsonb_typeof(p -> 'sizedBalance') = 'number'
         and (p ->> 'sizedBalance')::numeric >= 0.01 and (p ->> 'sizedBalance')::numeric < 1e12))
    and pg_catalog.jsonb_typeof(p -> 'legs') = 'array' and pg_catalog.jsonb_array_length(p -> 'legs') <= 50
    and not exists (select 1 from pg_catalog.jsonb_array_elements(p -> 'legs') e where not public.trade_leg_shape_ok(e.value)), false)
$$;


-- trade_write (0032): stores sized_balance once.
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
    result, pips, planned_r, session, "window", source, import_id, position_id, save_hash, backtest_session_id, exit_reason, sized_balance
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
    case when p_source = 'manual' and not missed then p ->> 'exitReason' end,
    -- 0034 (Q190): the session balance it was sized on (trade_owner_problem allows it on session trades only).
    case when p ? 'sizedBalance' then (p ->> 'sizedBalance')::numeric end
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
    -- 0034: stored once. A merge, an edit or a retry keeps the balance the trade was first sized on,
    -- so its grade never moves; an older session trade with none takes the first one sent.
    sized_balance = coalesce(t.sized_balance, excluded.sized_balance),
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


-- trade_owner_problem (0031): every new session trade names its rates; sizedBalance on session trades only.
create or replace function public.trade_owner_problem(me uuid, p jsonb, p_existing_model uuid, p_existing_instrument uuid)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_status text;
  v_currency text;
  v_model_archived timestamptz;
  i public.instruments;
  v_session uuid;
  v_existing_session uuid;
  v_known boolean;
  s public.backtest_sessions;
begin
  select status, currency into v_status, v_currency from public.accounts where id = (p ->> 'accountId')::uuid and user_id = me;
  if not found then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  select * into i from public.instruments where id = (p ->> 'instrumentId')::uuid and user_id = me;
  if not found then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if v_status <> 'active' then
    return 'This account is archived. Restore it to add or change its trades.';
  end if;
  -- A trade may keep the archived instrument it was saved with; it can't be moved to one.
  if i.archived_at is not null and i.id is distinct from p_existing_instrument then
    return 'This pair is archived. Restore it in Settings → Instruments, or pick another.';
  end if;
  -- No R for a pip value in another currency (Q115) only when the currencies really differ.
  if p ->> 'rStatus' = 'no-pip-value' and i.pip_value_currency = v_currency then
    return 'This pair''s pip value is in the account''s currency, so the trade has an R.';
  end if;
  if pg_catalog.jsonb_typeof(p -> 'modelId') = 'string' then
    select archived_at into v_model_archived from public.models where id = (p ->> 'modelId')::uuid and user_id = me;
    if not found then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    -- A trade may keep the archived model it was saved with; it can't be moved to one.
    if v_model_archived is not null and (p ->> 'modelId')::uuid is distinct from p_existing_model then
      return 'This model is archived. Restore it, or pick another model.';
    end if;
  end if;
  -- 0027: backtest sessions (Q181, guardrails 5 and 6). An optional key: absent or null = no session.
  if p ? 'backtestSessionId' and not (pg_catalog.jsonb_typeof(p -> 'backtestSessionId') = 'null'
     or (pg_catalog.jsonb_typeof(p -> 'backtestSessionId') = 'string' and (p ->> 'backtestSessionId') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  v_session := (p ->> 'backtestSessionId')::uuid;
  select t.backtest_session_id into v_existing_session from public.trades t where t.id = (p ->> 'id')::uuid and t.user_id = me;
  v_known := found;
  if v_known then
    -- A trade keeps its session (an older backtest trade keeps none).
    if v_session is not null and v_session is distinct from v_existing_session then
      return 'A trade stays in its session.';
    end if;
    v_session := v_existing_session;
  elsif public.is_backtest_account(me, (p ->> 'accountId')::uuid) then
    if v_session is null then
      return 'Choose a backtest session for this trade.';
    end if;
  elsif v_session is not null then
    return 'Only a backtest account''s trades belong to a session.';
  end if;
  if v_session is not null then
    -- 0031: locked for share, so a rate change (save_backtest_session locks the row for update, then
    -- checks for trades) and this trade's save happen one after the other, never across each other.
    select * into s from public.backtest_sessions where id = v_session and user_id = me for share;
    if not found then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    if s.account_id <> (p ->> 'accountId')::uuid then
      return 'This session belongs to another account.';
    end if;
    if not v_known and s.archived_at is not null then
      return 'This session is archived. Restore it to add trades.';
    end if;
    if not v_known and exists (select 1 from public.models m where m.id = s.model_id and m.archived_at is not null) then
      return 'This session''s model is archived. Restore it to add trades.';
    end if;
    if pg_catalog.jsonb_typeof(p -> 'modelId') = 'string' and (p ->> 'modelId')::uuid <> s.model_id then
      return 'A session''s trades use its model.';
    end if;
    -- 0031, widened in 0034 (Q199): every new session trade, typed or imported, names the rates it
    -- was costed on, and they must still be the session's (an import's R now uses them too).
    if not v_known then
      if not (p ? 'fxRates') or not public.backtest_rates_ok(p -> 'fxRates') then
        raise exception 'Bad payload' using errcode = '22023';
      end if;
      if (p -> 'fxRates') is distinct from s.fx_rates then
        return 'This session''s currency rates changed. Reload the page.';
      end if;
    end if;
  end if;
  -- 0034 (Q190): only a session trade carries the balance it was sized on.
  if p ? 'sizedBalance' and v_session is null then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  return null;
end;
$$;


-- 3. Sessions (replaced) -------------------------------------------------------------------------------

-- save_backtest_session (0032): risk % and cost per unit lock once the session has trades (Q200).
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
  -- 0034 (Q200): its trades were sized on this risk % and costed on this cost per unit, so they stay.
  if v_used and (cur.risk_pct, cur.commission_per_lot) is distinct from ((p ->> 'risk_pct')::numeric, (p ->> 'commission_per_lot')::numeric) then
    raise exception 'A session with trades keeps its risk per trade and cost per unit.' using errcode = '23514';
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
