-- 0018: trades, their fills and imports (Phase 4B, docs/phases/phase-4.md).
--
-- Shape:
-- - trades: one row per trade (a cTrader position, a typed trade, or a missed trade). The figures
--   that need the instrument's pip value (gross, risk, R, pips, planned R) come from core
--   `deriveEntry` and are checked here, never recomputed from rates the database doesn't have. What
--   the fills decide (open and close times, weighted entry and exit, lots, commission, swap) is
--   recomputed here from the fills, so it can't disagree with them.
-- - trade_legs: the fills. A cTrader close carries its de-dupe key (Position ID + close instant +
--   volume, core `parseExport`), unique per account, so a re-import adds nothing.
-- - imports: one row per import; only the newest not-undone one can be undone. An import that added
--   closes to trades already in the journal keeps those trades as they were (`restore`), so Undo puts
--   them back.
-- - instruments.pip_value_currency: the currency a pip value is in (Q115). The settings pages keep
--   writing USD until Settings -> Instruments offers the field.
--
-- R is nullable (CLAUDE.md non-negotiable 2): a trade with no usable stop, or priced in another
-- currency than its account's (Q115), has no R and no result, never 0R. The result is decided here
-- on R with the account's breakeven (default +/-0.1R, boundary included).
--
-- Writes go only through the `security definer` functions below, as in 0015-0017: each checks
-- auth.uid() and touches only the caller's rows. `trade_problem` returns the first problem in core's
-- words (packages/core/src/trade/save.ts `tradeProblems`; a PGlite test keeps them in step).

-- 1. Columns and tables -------------------------------------------------------------------------

alter table public.instruments
  add column pip_value_currency text not null default 'USD' check (pip_value_currency ~ '^[A-Z]{3}$');

create table public.imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  source text not null check (source in ('ctrader')),
  file_name text not null check (char_length(file_name) between 1 and 200 and file_name !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  trades_added integer not null default 0 check (trades_added >= 0),
  closes_added integer not null default 0 check (closes_added >= 0),
  skipped integer not null default 0 check (skipped >= 0),
  blocked integer not null default 0 check (blocked >= 0),
  -- Trades this import added closes to, as they were before it (to_jsonb of the row), for Undo.
  restore jsonb not null default '[]' check (pg_catalog.jsonb_typeof(restore) = 'array'),
  created_at timestamptz not null default now(),
  -- The order imports were made in (two can share a created_at), for "newest". Not for users.
  seq bigint generated always as identity,
  undone_at timestamptz,
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);
create index imports_user_idx on public.imports (user_id, seq desc);
revoke all on sequence public.imports_seq_seq from anon, authenticated;

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  instrument_id uuid not null,
  -- The instrument's symbol when saved, so the trade still reads right if the instrument changes.
  symbol text not null check (symbol ~ '^[A-Za-z0-9._/-]{1,20}$'),
  model_id uuid,
  discretionary boolean not null default false,
  direction text not null check (direction in ('long', 'short')),
  trade_type text not null default 'live' check (trade_type in ('live', 'missed', 'sample')),
  opened_at timestamptz not null,
  closed_at timestamptz,
  entry numeric not null check (entry <> 'NaN' and entry > 0),
  exit numeric check (exit is null or (exit <> 'NaN' and exit > 0)),
  lots numeric check (lots is null or (lots <> 'NaN' and lots > 0)),
  stop numeric check (stop is null or (stop <> 'NaN' and stop > 0)),
  target numeric check (target is null or (target <> 'NaN' and target > 0)),
  no_stop boolean not null default false,
  risk numeric check (risk is null or (risk <> 'NaN' and risk > 0)),
  gross numeric check (gross is null or gross <> 'NaN'),
  commission numeric not null default 0 check (commission <> 'NaN' and commission >= 0),
  swap numeric not null default 0 check (swap <> 'NaN'),
  net numeric check (net is null or net <> 'NaN'),
  r numeric check (r is null or r <> 'NaN'),
  r_status text not null check (r_status in ('ok', 'no-stop', 'invalid-stop', 'no-pip-value', 'missed')),
  result text check (result in ('win', 'breakeven', 'loss')),
  pips numeric check (pips is null or pips <> 'NaN'),
  planned_r numeric check (planned_r is null or (planned_r <> 'NaN' and planned_r > 0)),
  session text check (session is null or (char_length(session) <= 40 and session !~ '[\r\n\v\f\u0085\u2028\u2029]')),
  "window" text check ("window" is null or (char_length("window") <= 40 and "window" !~ '[\r\n\v\f\u0085\u2028\u2029]')),
  -- Entered by hand (no price data in Phase 4); checked against entry and exit in the app (Q6).
  mae numeric check (mae is null or (mae <> 'NaN' and mae > 0)),
  mfe numeric check (mfe is null or (mfe <> 'NaN' and mfe > 0)),
  source text not null default 'manual' check (source in ('manual', 'ctrader')),
  import_id uuid,
  -- Changed by hand through save_trade (an imported trade's stop typed in, say): Undo then refuses to
  -- remove it, and a later import keeps its stop and target.
  hand_edited boolean not null default false,
  -- The payload a typed trade was first saved with, so a retried first save is recognised (save_trade).
  save_hash text check (save_hash is null or save_hash ~ '^[0-9a-f]{32}$'),
  position_id text check (position_id is null or position_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  archived_at timestamptz,
  rev integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  -- `no action` (checked at the end of the statement), so removing a whole user still cascades.
  foreign key (instrument_id, user_id) references public.instruments (id, user_id) on delete no action,
  -- A model that trades use can't be deleted (delete_model refuses it first, in plain words).
  foreign key (model_id, user_id) references public.models (id, user_id) on delete no action,
  foreign key (import_id, user_id) references public.imports (id, user_id) on delete set null (import_id),
  -- No R means no result; an R always has one.
  check ((r is null) = (result is null)),
  -- Only a discretionary trade may name no model (Q101).
  check (model_id is not null or discretionary),
  -- No stop ticked means no R for that reason (a missed trade has none anyway).
  check (trade_type = 'missed' or no_stop = (r_status = 'no-stop')),
  check ((r is null) = (r_status <> 'ok')),
  -- A missed trade was never taken: no fills, no money.
  check (trade_type <> 'missed' or (closed_at is null and gross is null and net is null and r_status = 'missed')),
  check (trade_type = 'missed' or (closed_at is not null and net is not null and gross is not null and lots is not null))
);
create index trades_user_opened_idx on public.trades (user_id, opened_at desc);
create index trades_account_idx on public.trades (account_id, opened_at desc);
create unique index trades_account_position on public.trades (account_id, position_id) where position_id is not null;

create table public.trade_legs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trade_id uuid not null,
  account_id uuid not null,
  side text not null check (side in ('buy', 'sell')),
  at timestamptz not null,
  price numeric not null check (price <> 'NaN' and price > 0),
  lots numeric not null check (lots <> 'NaN' and lots > 0),
  -- Positive charges; a swap credit is negative.
  commission numeric not null default 0 check (commission <> 'NaN' and commission >= 0),
  swap numeric not null default 0 check (swap <> 'NaN'),
  dedupe_key text check (dedupe_key is null or (char_length(dedupe_key) <= 200 and dedupe_key !~ '[\r\n\v\f\u0085\u2028\u2029]')),
  import_id uuid,
  sort integer not null default 0,
  foreign key (trade_id, user_id) references public.trades (id, user_id) on delete cascade,
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  foreign key (import_id, user_id) references public.imports (id, user_id) on delete set null (import_id)
);
create index trade_legs_trade_idx on public.trade_legs (trade_id, sort);
create unique index trade_legs_account_key on public.trade_legs (account_id, dedupe_key) where dedupe_key is not null;

alter table public.trades enable row level security;
alter table public.trade_legs enable row level security;
alter table public.imports enable row level security;

revoke all on table public.trades, public.trade_legs, public.imports from anon, authenticated;
grant select on table public.trades, public.trade_legs, public.imports to authenticated;

create policy "Users read their own trades" on public.trades for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own fills" on public.trade_legs for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own imports" on public.imports for select to authenticated using (user_id = (select auth.uid()));

-- 2. Helpers (not callable by users) --------------------------------------------------------------

-- An ISO instant with its offset ("2026-11-19T08:42:00.000Z"), finite, or null when it isn't one.
-- Text like 'now', 'infinity' or a time with no zone is refused.
create function public.trade_ts(p jsonb)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  v timestamptz;
begin
  if p is null or pg_catalog.jsonb_typeof(p) <> 'string'
    or (p #>> '{}') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$' then
    return null;
  end if;
  v := (p #>> '{}')::timestamptz;
  return case when pg_catalog.isfinite(v) then v else null end;
exception when others then
  return null;
end;
$$;

-- A number below 1e12 in size, or null (or the key left out).
create function public.trade_num_ok(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or pg_catalog.jsonb_typeof(p) = 'null' or (pg_catalog.jsonb_typeof(p) = 'number' and abs((p #>> '{}')::numeric) < 1e12)
$$;

-- A positive number (a price or lots), or null.
create function public.trade_pos(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_typeof(p) = 'number' and (p #>> '{}')::numeric > 0 and (p #>> '{}')::numeric < 1e12
$$;

-- One fill's shape: {side, at, price, lots, commission, swap, dedupeKey?}. Never null: a missing key
-- is false.
create function public.trade_leg_shape_ok(p jsonb)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_typeof(p) = 'object'
    and p ?& array['side', 'at', 'price', 'lots', 'commission', 'swap']
    and coalesce(p ->> 'side', '') in ('buy', 'sell')
    and public.trade_ts(p -> 'at') is not null
    and public.trade_pos(p -> 'price') and public.trade_pos(p -> 'lots')
    and pg_catalog.jsonb_typeof(p -> 'commission') = 'number' and (p ->> 'commission')::numeric >= 0 and (p ->> 'commission')::numeric < 1e12
    and pg_catalog.jsonb_typeof(p -> 'swap') = 'number' and abs((p ->> 'swap')::numeric) < 1e12
    and (not p ? 'dedupeKey' or pg_catalog.jsonb_typeof(p -> 'dedupeKey') = 'null'
         or (pg_catalog.jsonb_typeof(p -> 'dedupeKey') = 'string' and char_length(p ->> 'dedupeKey') between 1 and 200
             and (p ->> 'dedupeKey') !~ '[\r\n\v\f\u0085\u2028\u2029]')), false)
$$;

-- A trade's shape (core TradePayload). A wrong type or a missing key is a bad payload (22023), never a
-- "problem": the app only sends what it has parsed. Never null: anything unknown is false.
create function public.trade_shape_ok(p jsonb)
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
    and pg_catalog.jsonb_typeof(p -> 'legs') = 'array' and pg_catalog.jsonb_array_length(p -> 'legs') <= 50
    and not exists (select 1 from pg_catalog.jsonb_array_elements(p -> 'legs') e where not public.trade_leg_shape_ok(e.value)), false)
$$;

-- The first problem core tradeProblems would list; null = fine. Keep the words and the order in
-- step with packages/core/src/trade/save.ts.
create function public.trade_problem(p jsonb)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  missed boolean := p ->> 'tradeType' = 'missed';
  open_side text := case when p ->> 'direction' = 'long' then 'buy' else 'sell' end;
  n_open integer;
  n_close integer;
  open_lots numeric;
  close_lots numeric;
  entry numeric;
  stop numeric := public.settings_num(p -> 'stop');
  target numeric := public.settings_num(p -> 'target');
  sign integer := case when p ->> 'direction' = 'long' then 1 else -1 end;
  first_side text;
  costs numeric;
  gross numeric := public.settings_num(p -> 'gross');
  net numeric := public.settings_num(p -> 'net');
  risk numeric := public.settings_num(p -> 'risk');
  r numeric := public.settings_num(p -> 'r');
begin
  if pg_catalog.jsonb_typeof(p -> 'modelId') = 'null' and not (p -> 'discretionary')::boolean then
    return 'Pick a model, or mark the trade discretionary.';
  end if;
  if missed then
    if pg_catalog.jsonb_array_length(p -> 'legs') > 0 then
      return 'A missed trade has no fills.';
    end if;
    if public.settings_num(p -> 'entry') is null or public.settings_num(p -> 'entry') <= 0 or public.trade_ts(p -> 'openedAt') is null then
      return 'A missed trade needs its planned entry and time.';
    end if;
    entry := public.settings_num(p -> 'entry');
  else
    select e.value ->> 'side' into first_side
    from pg_catalog.jsonb_array_elements(p -> 'legs') with ordinality e
    order by public.trade_ts(e.value -> 'at'), e.ordinality limit 1;
    select count(*) filter (where e.value ->> 'side' = open_side), count(*) filter (where e.value ->> 'side' <> open_side),
           coalesce(sum((e.value ->> 'lots')::numeric) filter (where e.value ->> 'side' = open_side), 0),
           coalesce(sum((e.value ->> 'lots')::numeric) filter (where e.value ->> 'side' <> open_side), 0),
           sum((e.value ->> 'price')::numeric * (e.value ->> 'lots')::numeric) filter (where e.value ->> 'side' = open_side)
             / nullif(sum((e.value ->> 'lots')::numeric) filter (where e.value ->> 'side' = open_side), 0)
    into n_open, n_close, open_lots, close_lots, entry
    from pg_catalog.jsonb_array_elements(p -> 'legs') e;
    if n_open = 0 or n_close = 0 or first_side is distinct from open_side then
      return 'A trade needs an entry fill and an exit fill, the entry first.';
    end if;
    if abs(open_lots - close_lots) > 1e-9 then
      return 'Exit lots must equal entry lots.';
    end if;
  end if;
  if not (p -> 'noStop')::boolean then
    if stop is null then
      return 'Enter a stop, or tick No stop.';
    end if;
    if (entry - stop) * sign <= 1e-9 then
      return 'The stop must be on the loss side of the entry.';
    end if;
  end if;
  if target is not null and (target - entry) * sign <= 1e-9 then
    return 'The target must be on the profit side of the entry.';
  end if;
  if missed then
    if gross is not null or net is not null or r is not null or risk is not null or public.settings_num(p -> 'pips') is not null or p ->> 'rStatus' <> 'missed' then
      return 'A missed trade has no result.';
    end if;
    return null;
  end if;
  if (p -> 'noStop')::boolean <> (p ->> 'rStatus' = 'no-stop') or p ->> 'rStatus' in ('invalid-stop', 'missed') then
    return 'The R status must match the stop.';
  end if;
  select coalesce(sum((e.value ->> 'commission')::numeric + (e.value ->> 'swap')::numeric), 0) into costs
  from pg_catalog.jsonb_array_elements(p -> 'legs') e;
  if gross is null or net is null or abs(net - (gross - costs)) > 0.005 then
    return 'Net must equal gross minus commission and swap.';
  end if;
  if p ->> 'rStatus' = 'ok' then
    if risk is null or risk <= 0 or r is null or abs(r - net / risk) > 1e-6 then
      return 'R must equal net ÷ risk.';
    end if;
  elsif r is not null or risk is not null then
    return 'A trade with no usable stop has no R.';
  end if;
  return null;
end;
$$;

-- Write one trade and its fills (insert or replace). The fills decide the times, the weighted entry
-- and exit, the lots and the costs. Called only after the shape, ownership and problems are checked.
create function public.trade_write(me uuid, p jsonb, p_source text, p_import uuid, p_position text, p_leg_imports jsonb, p_hash text)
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
    result, pips, planned_r, session, "window", source, import_id, position_id, save_hash
  ) values (
    v_id, me, v_account, (p ->> 'instrumentId')::uuid, v_symbol, (p ->> 'modelId')::uuid, (p -> 'discretionary')::boolean,
    p ->> 'direction', p ->> 'tradeType', v_open, v_close, v_entry, v_exit, v_lots,
    case when (p -> 'noStop')::boolean then null else public.settings_num(p -> 'stop') end, public.settings_num(p -> 'target'),
    (p -> 'noStop')::boolean, public.settings_num(p -> 'risk'), public.settings_num(p -> 'gross'), v_comm, v_swap,
    public.settings_num(p -> 'net'), v_r, p ->> 'rStatus',
    case when v_r is null then null when abs(v_r) <= v_be + 1e-9 then 'breakeven' when v_r > 0 then 'win' else 'loss' end,
    public.settings_num(p -> 'pips'), public.settings_num(p -> 'plannedR'), p ->> 'session', p ->> 'window',
    p_source, p_import, p_position, p_hash
  )
  on conflict (id) do update set
    account_id = excluded.account_id, instrument_id = excluded.instrument_id, symbol = excluded.symbol,
    model_id = excluded.model_id, discretionary = excluded.discretionary, direction = excluded.direction,
    trade_type = excluded.trade_type, opened_at = excluded.opened_at, closed_at = excluded.closed_at,
    entry = excluded.entry, exit = excluded.exit, lots = excluded.lots, stop = excluded.stop, target = excluded.target,
    no_stop = excluded.no_stop, risk = excluded.risk, gross = excluded.gross, commission = excluded.commission,
    swap = excluded.swap, net = excluded.net, r = excluded.r, r_status = excluded.r_status, result = excluded.result,
    pips = excluded.pips, planned_r = excluded.planned_r, session = excluded.session, "window" = excluded."window",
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

-- The account, instrument and model a trade names are the caller's (a bad payload otherwise); the
-- account is active and the model not archived (problems, in core's words).
create function public.trade_owner_problem(me uuid, p jsonb, p_existing_model uuid, p_existing_instrument uuid)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_status text;
  v_currency text;
  v_model_archived timestamptz;
  i public.instruments;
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
  return null;
end;
$$;

revoke execute on function
  public.trade_ts(jsonb),
  public.trade_pos(jsonb),
  public.trade_leg_shape_ok(jsonb),
  public.trade_shape_ok(jsonb),
  public.trade_problem(jsonb),
  public.trade_write(uuid, jsonb, text, uuid, text, jsonb, text),
  public.trade_owner_problem(uuid, jsonb, uuid, uuid),
  public.trade_num_ok(jsonb)
from public, anon, authenticated;

-- 3. Functions for signed-in users -----------------------------------------------------------------

-- Save one typed trade: insert, or update at p_rev (0 for a new trade). Idempotent: saving the same
-- new trade twice (a double click, a retry) returns the same rev without a second row. Returns the
-- trade's rev.
create function public.save_trade(p_trade jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  t public.trades;
  problem text;
  v_rev integer;
  v_hash text;
  v_leg_imports jsonb := '{}';
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_rev is null or p_rev < 0 or public.trade_shape_ok(p_trade) is not true
    or exists (select 1 from pg_catalog.jsonb_array_elements(p_trade -> 'legs') e where e.value ? 'importId') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  v_hash := pg_catalog.md5(p_trade::text);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trades:' || me::text, 0));
  select * into t from public.trades where id = (p_trade ->> 'id')::uuid;
  if found and t.user_id <> me then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if not found and p_rev <> 0 then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if found then
    -- The same new trade sent twice (a retry after a lost answer): nothing more to do. A different
    -- first save under the same id is a conflict, never silently dropped.
    if p_rev = 0 and t.rev = 1 and t.save_hash = v_hash then
      return t.rev;
    end if;
    if t.rev <> p_rev then
      raise exception 'Changed elsewhere' using errcode = '40001';
    end if;
    if t.archived_at is not null then
      raise exception 'This trade is archived. Restore it to change it.' using errcode = '23514';
    end if;
    -- A trade stays in its account: moving one would break its account's de-dupe keys and guards.
    if (p_trade ->> 'accountId')::uuid <> t.account_id then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    -- An imported trade keeps its closes: their de-dupe keys stop a re-import adding them again.
    if t.source = 'ctrader' and (
      select coalesce(pg_catalog.array_agg(dedupe_key order by dedupe_key), '{}') from public.trade_legs where trade_id = t.id and dedupe_key is not null
    ) is distinct from (
      select coalesce(pg_catalog.array_agg(e.value ->> 'dedupeKey' order by e.value ->> 'dedupeKey'), '{}')
      from pg_catalog.jsonb_array_elements(p_trade -> 'legs') e where e.value ->> 'dedupeKey' is not null
    ) then
      raise exception 'An imported trade keeps the closes from its file.' using errcode = '23514';
    end if;
  end if;
  -- Keys come only with an import: a typed trade never carries one.
  if coalesce(t.source, 'manual') = 'manual' and pg_catalog.jsonb_path_exists(p_trade, '$.legs[*].dedupeKey ? (@ != null)') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  -- An imported trade's closes keep the import that brought each one.
  select coalesce(pg_catalog.jsonb_object_agg(k.dedupe_key, k.import_id), '{}') into v_leg_imports
  from public.trade_legs k where k.trade_id = t.id and k.dedupe_key is not null and k.import_id is not null;
  problem := public.trade_owner_problem(me, p_trade, t.model_id, t.instrument_id);
  if problem is null then
    problem := public.trade_problem(p_trade);
  end if;
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  perform public.trade_write(me, p_trade, coalesce(t.source, 'manual'), t.import_id, t.position_id, v_leg_imports,
                            case when t.id is null then v_hash else t.save_hash end);
  if t.id is not null then
    update public.trades set hand_edited = true where id = t.id;
  end if;
  select rev into v_rev from public.trades where id = (p_trade ->> 'id')::uuid;
  return v_rev;
end;
$$;

-- Archive or restore a trade. Trades are never deleted by hand (reviews arrive in 4C); an import's
-- trades go with Undo.
create function public.set_trade_archived(p_id uuid, p_archived boolean, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  t public.trades;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_archived is null or p_rev is null then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trades:' || me::text, 0));
  select * into t from public.trades where id = p_id and user_id = me for update;
  if not found then
    raise exception 'Trade not found' using errcode = 'P0002';
  end if;
  if t.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if (t.archived_at is not null) = p_archived then
    return t.rev;
  end if;
  if not exists (select 1 from public.accounts where id = t.account_id and user_id = me and status = 'active') then
    raise exception 'This account is archived. Restore it to add or change its trades.' using errcode = '23514';
  end if;
  update public.trades set archived_at = case when p_archived then now() else null end, rev = rev + 1, updated_at = now()
  where id = p_id returning rev into v_rev;
  return v_rev;
end;
$$;

-- Import a parsed cTrader file into one account, in one transaction:
-- {accountId, fileName, blocked, trades: [TradePayload + positionId, legs with dedupeKey]}.
-- - A position not in the journal is a new trade.
-- - A position already in the journal gets the closes it lacks, and its figures become the
--   payload's (core recomputes them from all its closes); it is kept as it was for Undo.
-- - A close whose key is already in the account is skipped; a position whose closes are all in is
--   skipped whole. Returns the import's id.
create function public.import_trades(p_import jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_account uuid;
  v_import uuid := gen_random_uuid();
  x record;
  existing public.trades;
  is_known boolean;
  problem text;
  n_new_legs integer;
  n_added integer := 0;
  n_closes integer := 0;
  n_skipped integer := 0;
  v_restore jsonb := '[]';
  v_legs jsonb;
  v_status text;
  v_leg_imports jsonb;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if pg_catalog.jsonb_typeof(p_import) <> 'object'
    or coalesce(p_import ->> 'accountId', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or pg_catalog.jsonb_typeof(p_import -> 'fileName') <> 'string'
    or char_length(public.settings_trim(p_import ->> 'fileName')) not between 1 and 200 or (p_import ->> 'fileName') ~ '[\r\n\v\f\u0085\u2028\u2029]'
    or pg_catalog.jsonb_typeof(p_import -> 'blocked') <> 'number' or (p_import ->> 'blocked') !~ '^\d{1,6}$'
    or pg_catalog.jsonb_typeof(p_import -> 'trades') <> 'array' or pg_catalog.jsonb_array_length(p_import -> 'trades') > 500
    or exists (
      select 1 from pg_catalog.jsonb_array_elements(p_import -> 'trades') e
      where public.trade_shape_ok(e.value) is not true or e.value ->> 'accountId' <> p_import ->> 'accountId'
        or exists (select 1 from pg_catalog.jsonb_array_elements(e.value -> 'legs') l where l.value ? 'importId')
        or coalesce(e.value ->> 'positionId', '') !~ '^[A-Za-z0-9_-]{1,40}$'
        or e.value ->> 'tradeType' = 'missed'
        or exists (select 1 from pg_catalog.jsonb_array_elements(e.value -> 'legs') l where l.value ->> 'side' <> case when e.value ->> 'direction' = 'long' then 'buy' else 'sell' end and coalesce(l.value ->> 'dedupeKey', '') = '')
    )
    or (select count(distinct e.value ->> 'positionId') from pg_catalog.jsonb_array_elements(p_import -> 'trades') e) <> pg_catalog.jsonb_array_length(p_import -> 'trades')
    -- A close appears once in the file.
    or (select count(*) <> count(distinct l.value ->> 'dedupeKey') from pg_catalog.jsonb_array_elements(p_import -> 'trades') e,
          pg_catalog.jsonb_array_elements(e.value -> 'legs') l where l.value ->> 'dedupeKey' is not null) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  v_account := (p_import ->> 'accountId')::uuid;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trades:' || me::text, 0));
  select status into v_status from public.accounts where id = v_account and user_id = me;
  if not found then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if v_status <> 'active' then
    raise exception 'This account is archived. Restore it to add or change its trades.' using errcode = '23514';
  end if;
  insert into public.imports (id, user_id, account_id, source, file_name)
  values (v_import, me, v_account, 'ctrader', left(public.settings_trim(p_import ->> 'fileName'), 200));

  for x in select value v from pg_catalog.jsonb_array_elements(p_import -> 'trades') loop
    select * into existing from public.trades where account_id = v_account and position_id = x.v ->> 'positionId' and user_id = me;
    is_known := found;
    -- The closes this file adds (an entry fill carries no key and comes with every close set).
    select count(*) into n_new_legs from pg_catalog.jsonb_array_elements(x.v -> 'legs') l
    where l.value ->> 'dedupeKey' is not null
      and not exists (select 1 from public.trade_legs k where k.account_id = v_account and k.dedupe_key = l.value ->> 'dedupeKey');
    if n_new_legs = 0 then
      n_skipped := n_skipped + 1;
      continue;
    end if;
    if is_known then
      if existing.archived_at is not null then
        raise exception 'This trade is archived. Restore it to change it.' using errcode = '23514';
      end if;
      -- Every close already in the journal must be in the file too (a history export lists them all).
      if exists (select 1 from public.trade_legs k where k.trade_id = existing.id and k.dedupe_key is not null
                 and not exists (select 1 from pg_catalog.jsonb_array_elements(x.v -> 'legs') l where l.value ->> 'dedupeKey' = k.dedupe_key)) then
        raise exception 'Position % already has closes this file doesn''t list.', x.v ->> 'positionId' using errcode = '23514';
      end if;
      -- A position is the same trade: its pair, side and type never change with a new close.
      if (x.v ->> 'instrumentId')::uuid <> existing.instrument_id or x.v ->> 'direction' <> existing.direction or x.v ->> 'tradeType' <> existing.trade_type then
        raise exception 'Bad payload' using errcode = '22023';
      end if;
      -- A stop set by hand (an initial stop the file didn't have) is kept: the caller sends it back.
      if existing.hand_edited and ((x.v -> 'noStop')::boolean, public.settings_num(x.v -> 'stop'), public.settings_num(x.v -> 'target'))
                             is distinct from (existing.no_stop, existing.stop, existing.target) then
        raise exception 'Position %: keep the stop and target set on it.', x.v ->> 'positionId' using errcode = '23514';
      end if;
      v_restore := v_restore || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
        'trade', pg_catalog.to_jsonb(existing),
        'legs', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(k) order by k.sort), '[]') from public.trade_legs k where k.trade_id = existing.id)));
      -- Keep the existing trade's id, model and discretionary flag; the closes already in keep their import.
      x.v := x.v || pg_catalog.jsonb_build_object('id', existing.id, 'modelId', existing.model_id, 'discretionary', existing.discretionary);
      n_closes := n_closes + n_new_legs;
    else
      if exists (select 1 from public.trades where id = (x.v ->> 'id')::uuid) then
        raise exception 'Bad payload' using errcode = '22023';
      end if;
      n_added := n_added + 1;
    end if;
    problem := public.trade_owner_problem(me, x.v, existing.model_id, existing.instrument_id);
    if problem is null then
      problem := public.trade_problem(x.v);
    end if;
    if problem is not null then
      raise exception 'Position %: %', x.v ->> 'positionId', problem using errcode = '23514';
    end if;
    -- New closes carry this import; the closes already in, and the trade, keep theirs.
    select coalesce(pg_catalog.jsonb_object_agg(k.dedupe_key, k.import_id), '{}') into v_leg_imports
    from public.trade_legs k where k.trade_id = existing.id and k.dedupe_key is not null and k.import_id is not null;
    perform public.trade_write(me, x.v, 'ctrader', v_import, x.v ->> 'positionId', v_leg_imports, null);
  end loop;

  update public.imports set trades_added = n_added, closes_added = n_closes, skipped = n_skipped,
    blocked = (p_import ->> 'blocked')::integer, restore = v_restore
  where id = v_import;
  return v_import;
end;
$$;

-- Undo the newest import that isn't undone: its new trades go, and the trades it added closes to are
-- put back as they were. Refused when one of those trades was changed after the import.
create function public.undo_import(p_import_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  imp public.imports;
  x record;
  prev public.trades;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trades:' || me::text, 0));
  select * into imp from public.imports where id = p_import_id and user_id = me for update;
  if not found then
    raise exception 'Import not found' using errcode = 'P0002';
  end if;
  if imp.undone_at is not null then
    raise exception 'This import is already undone.' using errcode = '23514';
  end if;
  if exists (select 1 from public.imports where user_id = me and undone_at is null and seq > imp.seq) then
    raise exception 'Only the newest import can be undone.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.accounts where id = imp.account_id and user_id = me and status = 'active') then
    raise exception 'This account is archived. Restore it to add or change its trades.' using errcode = '23514';
  end if;
  -- A trade the import created and you changed since (a stop typed in, say) would be lost.
  if exists (select 1 from public.trades where import_id = imp.id and user_id = me and hand_edited
             and id not in (select (e.value -> 'trade' ->> 'id')::uuid from pg_catalog.jsonb_array_elements(imp.restore) e)) then
    raise exception 'A trade from this import was changed since. Undo isn''t possible.' using errcode = '23514';
  end if;
  for x in select value v from pg_catalog.jsonb_array_elements(imp.restore) loop
    prev := pg_catalog.jsonb_populate_record(null::public.trades, x.v -> 'trade');
    if (select rev from public.trades where id = prev.id) is distinct from prev.rev + 1 then
      raise exception 'A trade this import added closes to was changed since. Undo isn''t possible.' using errcode = '23514';
    end if;
  end loop;
  -- Trades it created (and their fills) go.
  delete from public.trades where import_id = imp.id and user_id = me and id not in (
    select (e.value -> 'trade' ->> 'id')::uuid from pg_catalog.jsonb_array_elements(imp.restore) e);
  -- Trades it added closes to are put back, fills and all.
  for x in select value v from pg_catalog.jsonb_array_elements(imp.restore) loop
    prev := pg_catalog.jsonb_populate_record(null::public.trades, x.v -> 'trade');
    delete from public.trade_legs where trade_id = prev.id and user_id = me;
    update public.trades t set
      instrument_id = prev.instrument_id, symbol = prev.symbol, model_id = prev.model_id, discretionary = prev.discretionary,
      direction = prev.direction, trade_type = prev.trade_type,
      opened_at = prev.opened_at, closed_at = prev.closed_at, entry = prev.entry, exit = prev.exit, lots = prev.lots,
      stop = prev.stop, target = prev.target, no_stop = prev.no_stop, risk = prev.risk, gross = prev.gross,
      commission = prev.commission, swap = prev.swap, net = prev.net, r = prev.r, r_status = prev.r_status,
      result = prev.result, pips = prev.pips, planned_r = prev.planned_r, session = prev.session, "window" = prev."window",
      rev = t.rev + 1, updated_at = now()
    where t.id = prev.id and t.user_id = me;
    insert into public.trade_legs (id, user_id, trade_id, account_id, side, at, price, lots, commission, swap, dedupe_key, import_id, sort)
    select l.id, me, l.trade_id, l.account_id, l.side, l.at, l.price, l.lots, l.commission, l.swap, l.dedupe_key, l.import_id, l.sort
    from pg_catalog.jsonb_populate_recordset(null::public.trade_legs, x.v -> 'legs') l;
  end loop;
  update public.imports set undone_at = now() where id = imp.id;
end;
$$;

-- A trade's result follows its account's breakeven threshold: when save_breakevens (0009) changes
-- it, every trade with an R in that account is decided again (old trades follow the new threshold;
-- graded rules keep their snapshots, but the threshold is an account setting, not a rule).
create function public.trades_rebreak()
returns trigger
language plpgsql
-- Users can't write trades; the trigger touches only the changed account's own rows.
security definer
set search_path = ''
as $$
begin
  update public.trades t set
    result = case when abs(t.r) <= new.breakeven_r + 1e-9 then 'breakeven' when t.r > 0 then 'win' else 'loss' end
  where t.account_id = new.id and t.user_id = new.user_id and t.r is not null;
  return new;
end;
$$;
revoke execute on function public.trades_rebreak() from public, anon, authenticated;
create trigger accounts_breakeven_results after update of breakeven_r on public.accounts
  for each row when (old.breakeven_r is distinct from new.breakeven_r) execute function public.trades_rebreak();

-- delete_model (0015) now refuses a model that trades use, in plain words, before the foreign key does.
create or replace function public.delete_model(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  m public.models;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('models:' || me::text, 0));
  select * into m from public.models where id = p_id and user_id = me for update;
  if not found then
    raise exception 'Model not found' using errcode = 'P0002';
  end if;
  if m.archived_at is null then
    raise exception 'Archive the model before deleting it.' using errcode = '23514';
  end if;
  if exists (select 1 from public.trades where model_id = p_id and user_id = me) then
    raise exception 'Trades use this model, so it stays archived. Its trades keep it.' using errcode = '23514';
  end if;
  -- No scope rows means every model, so a tag or category that applied only to this model would
  -- apply to all of them once its rows go with the model. It is archived instead.
  if exists (
    select 1 from public.tag_categories c
    where c.user_id = me and c.kind = 'mistakes'
      and exists (select 1 from public.tag_category_models x where x.category_id = c.id and x.model_id = p_id)
      and not exists (select 1 from public.tag_category_models x where x.category_id = c.id and x.model_id <> p_id)
  ) then
    raise exception 'Your Mistakes category applies only to this model. Change its models first.' using errcode = '23514';
  end if;
  update public.tags t set archived_at = now(), rev = t.rev + 1
  where t.user_id = me and t.archived_at is null
    and exists (select 1 from public.tag_models x where x.tag_id = t.id and x.model_id = p_id)
    and not exists (select 1 from public.tag_models x where x.tag_id = t.id and x.model_id <> p_id);
  update public.tag_categories c set archived_at = now(), rev = c.rev + 1
  where c.user_id = me and c.archived_at is null and c.kind <> 'mistakes'
    and exists (select 1 from public.tag_category_models x where x.category_id = c.id and x.model_id = p_id)
    and not exists (select 1 from public.tag_category_models x where x.category_id = c.id and x.model_id <> p_id);
  delete from public.models where id = p_id and user_id = me;
end;
$$;

revoke execute on function
  public.save_trade(jsonb, integer),
  public.set_trade_archived(uuid, boolean, integer),
  public.import_trades(jsonb),
  public.undo_import(uuid),
  public.delete_model(uuid)
from public, anon;
grant execute on function
  public.save_trade(jsonb, integer),
  public.set_trade_archived(uuid, boolean, integer),
  public.import_trades(jsonb),
  public.undo_import(uuid),
  public.delete_model(uuid)
to authenticated;
