-- 0039 live FX conversion (Q115 reopened by the Codex trader review; ECB reference rates chosen by
-- Ikram, 12 Dec 2026). A live trade on an instrument whose pip value is in another currency than its
-- account no longer goes without R: the app converts it at the ECB's euro reference rate from the last
-- reference day before the trade opened (core fx/ecb.ts) and stores that rate on the trade, so anyone
-- can check it against the ECB's published figure. A backtest session keeps its own fixed rates.
-- - trades.fx: {from, rate, date, source: "ecb"}, live trades only (a table check).
-- - trade_shape_ok and trade_write (0034) replaced: an optional `fx` key, stored; trade_write refuses it
--   on a session trade, or when it doesn't name the instrument's pip value currency, or names the account's.
-- As with gross (Q112 list), SQL can't check the rate against the ECB itself: a direct call misstates
-- only your own trade.

-- 1. The stored rate --------------------------------------------------------------------------------

create function public.trade_fx_ok(fx jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_typeof(fx) = 'object'
    and (select count(*) from pg_catalog.jsonb_object_keys(fx)) = 4
    and fx ?& array['from', 'rate', 'date', 'source']
    and pg_catalog.jsonb_typeof(fx -> 'from') = 'string' and (fx ->> 'from') ~ '^[A-Z]{3}$'
    and pg_catalog.jsonb_typeof(fx -> 'rate') = 'number' and (fx ->> 'rate')::numeric > 0 and (fx ->> 'rate')::numeric < 1e6
    and pg_catalog.jsonb_typeof(fx -> 'date') = 'string' and (fx ->> 'date') ~ '^\d{4}-\d{2}-\d{2}$'
    and fx ->> 'source' = 'ecb', false)
$$;

revoke execute on function public.trade_fx_ok(jsonb) from public, anon, authenticated;

alter table public.trades
  add column fx jsonb null
  constraint trades_fx_check check (fx is null or (public.trade_fx_ok(fx) and backtest_session_id is null));


-- 2. Saving it ---------------------------------------------------------------------------------------

-- trade_shape_ok (0034): plus an optional fx.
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
    -- 0039 (Q115): the ECB rate a live trade was converted at, when sent.
    and (not p ? 'fx' or public.trade_fx_ok(p -> 'fx'))
    and pg_catalog.jsonb_typeof(p -> 'legs') = 'array' and pg_catalog.jsonb_array_length(p -> 'legs') <= 50
    and not exists (select 1 from pg_catalog.jsonb_array_elements(p -> 'legs') e where not public.trade_leg_shape_ok(e.value)), false)
$$;


-- trade_write (0034): checks and stores fx.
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
  v_pip_currency text;
  v_currency text;
begin
  select symbol, pip_value_currency into v_symbol, v_pip_currency from public.instruments where id = (p ->> 'instrumentId')::uuid and user_id = me;
  select breakeven_r, currency into v_be, v_currency from public.accounts where id = v_account and user_id = me;
  -- 0039 (Q115): a rate only on a live trade (a session uses its own rates), from the instrument's pip
  -- value currency into another, the account's.
  -- A rate goes with a priced, taken trade only.
  if p ? 'fx' and (p ? 'backtestSessionId' and pg_catalog.jsonb_typeof(p -> 'backtestSessionId') = 'string'
                   or missed or p ->> 'rStatus' = 'no-pip-value'
                   or p -> 'fx' ->> 'from' is distinct from upper(v_pip_currency)
                   or p -> 'fx' ->> 'from' = upper(v_currency)) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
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
  -- 0039: the rate is the ECB's from a day before the trade opened (in Frankfurt), never after.
  if p ? 'fx' and (p -> 'fx' ->> 'date')::date >= (v_open at time zone 'Europe/Berlin')::date then
    raise exception 'Bad payload' using errcode = '22023';
  end if;

  insert into public.trades as t (
    id, user_id, account_id, instrument_id, symbol, model_id, discretionary, direction, trade_type,
    opened_at, closed_at, entry, exit, lots, stop, target, no_stop, risk, gross, commission, swap, net, r, r_status,
    result, pips, planned_r, session, "window", source, import_id, position_id, save_hash, backtest_session_id, exit_reason, sized_balance, fx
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
    case when p ? 'sizedBalance' then (p ->> 'sizedBalance')::numeric end,
    -- 0039 (Q115): the ECB rate the trade was converted at.
    p -> 'fx'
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
    -- 0039: each save works the trade out again, so it carries the rate it used. One that sends none
    -- keeps the rate stored only while it still fits (same account, same pip value currency); a
    -- trade moved to an instrument valued in the account's currency drops it.
    fx = case when p ? 'fx' then excluded.fx
              when t.account_id = excluded.account_id and t.fx ->> 'from' = upper(v_pip_currency) and excluded.r_status <> 'no-pip-value' then t.fx
              end,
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
