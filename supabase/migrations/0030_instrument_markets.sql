-- 0030: any market, its own costs, a session's fixed rate (V1.2 P0-2 to P0-4, Ikram 6 Dec 2026).
--
-- - instruments: the contract spec keeps the pip model and names it. `unit` (lot, share, contract,
--   coin, unit), `step_name` (pip, tick, point), `size_step` and `min_size`; asset classes `stock` and
--   `future`; the instrument's own costs (`commission_per_unit` round turn, `fee_per_trade`,
--   `notional_pct` on the entry and the exit). `pip_value_currency` (0018) is now written from the
--   payload. Defaults keep every row as it was: a lot in pips, 0.01 step, no costs.
-- - backtest_sessions: `commission_per_lot` becomes an optional override with up to 4 decimals (null =
--   each instrument's own costs; sessions saved before keep their figure), and `fx_rates` holds one
--   fixed rate per foreign currency into the account's, locked once the session has trades or imports.
--
-- Problems are in core's words and order (packages/core/src/settings/problems.ts `instrumentIssues`,
-- backtest/session.ts `sessionProblems`; drift tests run both). No change to trades, R or grants.

-- 1. Columns ------------------------------------------------------------------------------------

alter table public.instruments drop constraint instruments_asset_class_check;
alter table public.instruments
  add constraint instruments_asset_class_check check (asset_class in ('forex', 'index', 'commodity', 'crypto', 'stock', 'future', 'other')),
  add column unit text not null default 'lot' check (unit in ('lot', 'share', 'contract', 'coin', 'unit')),
  add column step_name text not null default 'pip' check (step_name in ('pip', 'tick', 'point')),
  add column size_step numeric not null default 0.01 check (size_step <> 'NaN' and size_step >= 0.00000001 and size_step <= 1000000 and size_step = round(size_step, 8)),
  add column min_size numeric not null default 0.01 check (min_size <> 'NaN' and min_size <= 1000000 and min_size = round(min_size, 8)),
  add column commission_per_unit numeric check (commission_per_unit is null or (commission_per_unit <> 'NaN' and commission_per_unit >= 0 and commission_per_unit <= 10000 and commission_per_unit = round(commission_per_unit, 4))),
  add column fee_per_trade numeric check (fee_per_trade is null or (fee_per_trade <> 'NaN' and fee_per_trade >= 0 and fee_per_trade <= 10000 and fee_per_trade = round(fee_per_trade, 2))),
  add column notional_pct numeric check (notional_pct is null or (notional_pct <> 'NaN' and notional_pct >= 0 and notional_pct <= 10 and notional_pct = round(notional_pct, 4))),
  add constraint instruments_min_size_step_check check (min_size >= size_step and mod(min_size, size_step) = 0);

alter table public.backtest_sessions drop constraint backtest_sessions_commission_per_lot_check;
alter table public.backtest_sessions
  alter column commission_per_lot drop not null,
  alter column commission_per_lot drop default,
  add constraint backtest_sessions_commission_per_lot_check check (commission_per_lot is null or (commission_per_lot <> 'NaN' and commission_per_lot >= 0 and commission_per_lot <= 1000 and commission_per_lot = round(commission_per_lot, 4))),
  add column fx_rates jsonb not null default '{}'::jsonb;

-- 2. Helpers (not callable from outside) --------------------------------------------------------

-- At most 10 rates: each a three-letter currency (a check constraint calls this: never replace it in
-- place with a stricter rule, since old rows aren't re-checked; add a new function and constraint
-- `not valid`, then validate it). and a number in (0, 1,000,000] with 6 decimals at most.
create function public.backtest_rates_ok(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_typeof(p) = 'object'
    and (select count(*) from pg_catalog.jsonb_object_keys(p)) <= 10
    and not exists (
      select 1 from pg_catalog.jsonb_each(p) e
      where e.key !~ '^[A-Z]{3}$'
         or pg_catalog.jsonb_typeof(e.value) <> 'number'
         or (e.value #>> '{}')::numeric <= 0
         or (e.value #>> '{}')::numeric > 1000000
         or (e.value #>> '{}')::numeric <> round((e.value #>> '{}')::numeric, 6)
    )
$$;

alter table public.backtest_sessions add constraint backtest_sessions_fx_rates_check check (public.backtest_rates_ok(fx_rates));

-- A JSON number in [p_min, p_max] with at most p_dec decimals, or null when absent or JSON null.
create function public.instrument_num_ok(p jsonb, p_min numeric, p_max numeric, p_dec integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or pg_catalog.jsonb_typeof(p) = 'null'
    or (pg_catalog.jsonb_typeof(p) = 'number'
        and (p #>> '{}')::numeric >= p_min and (p #>> '{}')::numeric <= p_max
        and (p #>> '{}')::numeric = round((p #>> '{}')::numeric, p_dec))
$$;

-- The 0016 shape, with the new asset classes and the optional spec, currency and cost keys.
create or replace function public.instrument_shape_ok(p jsonb, p_need_id boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_typeof(p) = 'object'
    and (not p_need_id or (pg_catalog.jsonb_typeof(p -> 'id') = 'string' and (p ->> 'id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
    and pg_catalog.jsonb_typeof(p -> 'symbol') = 'string' and char_length(p ->> 'symbol') <= 200
    and pg_catalog.jsonb_typeof(p -> 'label') = 'string' and char_length(p ->> 'label') <= 200
    and pg_catalog.jsonb_typeof(p -> 'assetClass') = 'string' and char_length(p ->> 'assetClass') <= 40
    and pg_catalog.jsonb_typeof(p -> 'pipSize') = 'number'
    and pg_catalog.jsonb_typeof(p -> 'pipValue') = 'object'
    and coalesce(p -> 'pipValue' ->> 'kind', '') in ('fixed', 'quoteDivided')
    and pg_catalog.jsonb_typeof(p -> 'pipValue' -> 'amount') = 'number'
    and (not (p -> 'pipValue') ? 'currency' or (pg_catalog.jsonb_typeof(p -> 'pipValue' -> 'currency') = 'string' and char_length(p -> 'pipValue' ->> 'currency') <= 10))
    and (not p ? 'unit' or (pg_catalog.jsonb_typeof(p -> 'unit') = 'string' and char_length(p ->> 'unit') <= 40))
    and (not p ? 'stepName' or (pg_catalog.jsonb_typeof(p -> 'stepName') = 'string' and char_length(p ->> 'stepName') <= 40))
    and (not p ? 'sizeStep' or pg_catalog.jsonb_typeof(p -> 'sizeStep') = 'number')
    and (not p ? 'minSize' or pg_catalog.jsonb_typeof(p -> 'minSize') = 'number')
    and (not p ? 'costs' or (pg_catalog.jsonb_typeof(p -> 'costs') = 'object'
         and coalesce(pg_catalog.jsonb_typeof(p -> 'costs' -> 'commissionPerUnit'), 'null') in ('null', 'number')
         and coalesce(pg_catalog.jsonb_typeof(p -> 'costs' -> 'feePerTrade'), 'null') in ('null', 'number')
         and coalesce(pg_catalog.jsonb_typeof(p -> 'costs' -> 'notionalPct'), 'null') in ('null', 'number')))
    and (not p ? 'archived' or pg_catalog.jsonb_typeof(p -> 'archived') = 'boolean')
$$;

-- The first problem core instrumentIssues would list for these (active) instruments; null = fine.
create or replace function public.instrument_problem(p_rows jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  x record;
  w text;
  sym text;
  seen text[] := '{}';
  problem text;
  v_step numeric;
begin
  if pg_catalog.jsonb_array_length(p_rows) > 100 then return 'At most 100 instruments.'; end if;
  for x in select value v, ordinality i from pg_catalog.jsonb_array_elements(p_rows) with ordinality loop
    sym := public.settings_trim(x.v ->> 'symbol');
    w := coalesce(nullif(sym, ''), 'Instrument ' || x.i);
    if sym !~ '^[A-Za-z0-9._/-]{1,20}$' then return w || ': a symbol is 1–20 letters, digits or . _ / -.'; end if;
    if pg_catalog.upper(sym) = any (seen) then return w || ' is listed twice.'; end if;
    seen := seen || pg_catalog.upper(sym);
    problem := public.settings_label_problem(w, x.v ->> 'label');
    if problem is not null then return problem; end if;
    if not (public.settings_num(x.v -> 'pipSize') > 0 and public.settings_num(x.v -> 'pipSize') <= 1000) then return w || ': the pip size must be above 0.'; end if;
    if not (public.settings_num(x.v -> 'pipValue' -> 'amount') > 0 and public.settings_num(x.v -> 'pipValue' -> 'amount') <= 1000000) then
      return w || ': the pip value must be above 0.';
    end if;
    if x.v ? 'assetClass' and coalesce(x.v ->> 'assetClass', '') not in ('forex', 'index', 'commodity', 'crypto', 'stock', 'future', 'other') then
      return w || ': choose an asset class.';
    end if;
    if x.v ? 'unit' and coalesce(x.v ->> 'unit', '') not in ('lot', 'share', 'contract', 'coin', 'unit') then return w || ': choose a unit.'; end if;
    if x.v ? 'stepName' and coalesce(x.v ->> 'stepName', '') not in ('pip', 'tick', 'point') then return w || ': choose pip, tick or point.'; end if;
    if (x.v -> 'pipValue') ? 'currency' and coalesce(x.v -> 'pipValue' ->> 'currency', '') !~ '^[A-Z]{3}$' then
      return w || ': a currency is three capital letters, like USD.';
    end if;
    if x.v ? 'sizeStep' and not (public.instrument_num_ok(x.v -> 'sizeStep', 0.00000001, 1000000, 8)) then
      return w || ': the size step must be from 0.00000001 to 1,000,000.';
    end if;
    v_step := coalesce(public.settings_num(x.v -> 'sizeStep'), 0.01);
    if x.v ? 'minSize' and not (public.instrument_num_ok(x.v -> 'minSize', v_step, 1000000, 8)
                                and mod(public.settings_num(x.v -> 'minSize'), v_step) = 0) then
      return w || ': the smallest size must be a whole number of size steps, from one step to 1,000,000.';
    end if;
    if not public.instrument_num_ok(x.v -> 'costs' -> 'commissionPerUnit', 0, 10000, 4) then
      return w || ': commission per unit must be from 0 to 10,000, with at most 4 decimals.';
    end if;
    if not public.instrument_num_ok(x.v -> 'costs' -> 'feePerTrade', 0, 10000, 2) then
      return w || ': the fee per trade must be from 0 to 10,000, with at most 2 decimals.';
    end if;
    if not public.instrument_num_ok(x.v -> 'costs' -> 'notionalPct', 0, 10, 4) then
      return w || ': the % of notional must be from 0 to 10, with at most 4 decimals.';
    end if;
  end loop;
  return null;
end;
$$;

-- One instrument row's stored values from a checked payload row (defaults written out).
create function public.instrument_values(p jsonb)
returns table (
  symbol text, label text, asset_class text, pip_size numeric, pip_value_kind text, pip_value_amount numeric, pip_value_currency text,
  unit text, step_name text, size_step numeric, min_size numeric, commission_per_unit numeric, fee_per_trade numeric, notional_pct numeric
)
language sql
immutable
set search_path = ''
as $$
  select public.settings_trim(p ->> 'symbol'), public.settings_trim(p ->> 'label'), p ->> 'assetClass',
         public.settings_num(p -> 'pipSize'), p -> 'pipValue' ->> 'kind', public.settings_num(p -> 'pipValue' -> 'amount'),
         coalesce(p -> 'pipValue' ->> 'currency', 'USD'),
         coalesce(p ->> 'unit', 'lot'), coalesce(p ->> 'stepName', 'pip'),
         coalesce(public.settings_num(p -> 'sizeStep'), 0.01),
         coalesce(public.settings_num(p -> 'minSize'), public.settings_num(p -> 'sizeStep'), 0.01),
         public.settings_num(p -> 'costs' -> 'commissionPerUnit'), public.settings_num(p -> 'costs' -> 'feePerTrade'),
         public.settings_num(p -> 'costs' -> 'notionalPct')
$$;

-- The first problem core sessionProblems would list; null = fine. Same words, same order.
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
  return null;
end;
$$;

revoke execute on function
  public.backtest_rates_ok(jsonb),
  public.instrument_num_ok(jsonb, numeric, numeric, integer),
  public.instrument_values(jsonb)
from public, anon, authenticated;

-- 3. Functions for signed-in users (replaced) ---------------------------------------------------

-- 0016's save_instruments, writing the spec, currency and costs.
create or replace function public.save_instruments(p_rows jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  current_rev integer;
  active jsonb;
  problem text;
  x record;
  n record;
  v_id uuid;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_rev is null or p_rev < 0 or pg_catalog.jsonb_typeof(p_rows) is distinct from 'array' or pg_catalog.jsonb_array_length(p_rows) > 500
    or exists (select 1 from pg_catalog.jsonb_array_elements(p_rows) e where not public.instrument_shape_ok(e.value, true))
    or (select count(distinct e.value ->> 'id') from pg_catalog.jsonb_array_elements(p_rows) e) <> pg_catalog.jsonb_array_length(p_rows) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('settings:' || me::text, 0));
  select instruments_rev into current_rev from public.trading_settings where user_id = me for update;
  if coalesce(current_rev, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if current_rev is null then
    insert into public.trading_settings (user_id, time_zone, rev, instruments_rev) values (me, 'UTC', 0, 0);
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_rows) e
    join public.instruments i on i.id = (e.value ->> 'id')::uuid
    where i.user_id <> me
  ) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.instruments i
    where i.user_id = me
      and not exists (select 1 from pg_catalog.jsonb_array_elements(p_rows) e where (e.value ->> 'id')::uuid = i.id)
  ) then
    raise exception 'An instrument is missing from the list, and instruments are archived, never removed' using errcode = '23514';
  end if;
  select coalesce(pg_catalog.jsonb_agg(e.value order by e.ordinality), '[]') into active
  from pg_catalog.jsonb_array_elements(p_rows) with ordinality e
  where not coalesce((e.value -> 'archived')::boolean, false);
  problem := public.instrument_problem(active);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;

  for x in select value v, ordinality i from pg_catalog.jsonb_array_elements(p_rows) with ordinality loop
    v_id := (x.v ->> 'id')::uuid;
    if coalesce((x.v -> 'archived')::boolean, false) then
      update public.instruments set archived_at = coalesce(archived_at, now()), sort = x.i,
        rev = rev + case when archived_at is null then 1 else 0 end
      where id = v_id and user_id = me;
      continue;
    end if;
    select * into n from public.instrument_values(x.v);
    if exists (select 1 from public.instruments where id = v_id and user_id = me) then
      update public.instruments i set
        symbol = n.symbol, label = n.label, asset_class = n.asset_class, pip_size = n.pip_size, pip_value_kind = n.pip_value_kind,
        pip_value_amount = n.pip_value_amount, pip_value_currency = n.pip_value_currency, unit = n.unit, step_name = n.step_name,
        size_step = n.size_step, min_size = n.min_size, commission_per_unit = n.commission_per_unit, fee_per_trade = n.fee_per_trade,
        notional_pct = n.notional_pct, sort = x.i, archived_at = null,
        -- The row's own rev moves only when its values do (not for a reorder).
        rev = i.rev + case when (i.symbol, i.label, i.asset_class, i.pip_size, i.pip_value_kind, i.pip_value_amount, i.pip_value_currency,
                                 i.unit, i.step_name, i.size_step, i.min_size, i.commission_per_unit, i.fee_per_trade, i.notional_pct,
                                 i.archived_at is null)
                                is distinct from (n.symbol, n.label, n.asset_class, n.pip_size, n.pip_value_kind, n.pip_value_amount,
                                                  n.pip_value_currency, n.unit, n.step_name, n.size_step, n.min_size, n.commission_per_unit,
                                                  n.fee_per_trade, n.notional_pct, true)
                           then 1 else 0 end
      where i.id = v_id and i.user_id = me;
    else
      insert into public.instruments (id, user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount, pip_value_currency,
                                      unit, step_name, size_step, min_size, commission_per_unit, fee_per_trade, notional_pct, sort)
      values (v_id, me, n.symbol, n.label, n.asset_class, n.pip_size, n.pip_value_kind, n.pip_value_amount, n.pip_value_currency,
              n.unit, n.step_name, n.size_step, n.min_size, n.commission_per_unit, n.fee_per_trade, n.notional_pct, x.i);
    end if;
  end loop;

  update public.trading_settings set instruments_rev = instruments_rev + 1, updated_at = now() where user_id = me returning instruments_rev into v_rev;
  return v_rev;
end;
$$;

-- 0016's apply_setup, inserting the spec, currency and costs of a template's instruments.
create or replace function public.apply_setup(p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  m jsonb;
  v_slug text;
  first_slug text;
  trading jsonb := p_payload -> 'trading';
  settings_rev integer;
  next_sort integer;
  added boolean := false;
  problem text;
  i jsonb;
  n record;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if pg_catalog.jsonb_typeof(p_payload -> 'models') is distinct from 'array' or pg_catalog.jsonb_array_length(p_payload -> 'models') > 10
    or coalesce(p_payload ->> 'key', '') !~ '^[a-z0-9-]{1,40}$'
    or exists (
      select 1 from pg_catalog.jsonb_array_elements(p_payload -> 'models') x
      where coalesce(x.value ->> 'templateKey', '') !~ '^[a-z0-9-]{1,40}$'
    )
    or (trading is not null and (
      pg_catalog.jsonb_typeof(trading) is distinct from 'object'
      or coalesce(trading ->> 'templateKey', '') !~ '^[a-z0-9-]{1,40}$'
      or not public.settings_shape_ok(trading -> 'settings')
      or pg_catalog.jsonb_typeof(trading -> 'instruments') is distinct from 'array' or pg_catalog.jsonb_array_length(trading -> 'instruments') > 100
      or exists (select 1 from pg_catalog.jsonb_array_elements(trading -> 'instruments') e where not public.instrument_shape_ok(e.value, false))
    )) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('models:' || me::text, 0));
  for m in select value from pg_catalog.jsonb_array_elements(p_payload -> 'models') loop
    v_slug := null;
    select slug into v_slug from public.models
    where user_id = me and template_key = m ->> 'templateKey' and archived_at is null
    order by sort, id limit 1;
    if v_slug is null then
      v_slug := public.models_insert(me, gen_random_uuid(), m);
    end if;
    first_slug := coalesce(first_slug, v_slug);
  end loop;

  if trading is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('settings:' || me::text, 0));
    select rev into settings_rev from public.trading_settings where user_id = me for update;
    if coalesce(settings_rev, 0) = 0 then
      problem := public.settings_problem(trading -> 'settings');
      if problem is not null then
        raise exception '%', problem using errcode = '23514';
      end if;
      perform public.settings_write(me, trading -> 'settings', trading ->> 'templateKey');
    end if;

    -- The template's own instruments first, in core's words (never a table constraint's message).
    problem := public.instrument_problem(trading -> 'instruments');
    if problem is not null then
      raise exception '%', problem using errcode = '23514';
    end if;
    select coalesce(max(sort), 0) into next_sort from public.instruments where user_id = me;
    if (select count(*) from public.instruments where user_id = me) + pg_catalog.jsonb_array_length(trading -> 'instruments') > 500 then
      raise exception 'At most 500 instruments, archived ones included' using errcode = '23514';
    end if;
    for i in select value from pg_catalog.jsonb_array_elements(trading -> 'instruments') loop
      if not exists (
        select 1 from public.instruments
        where user_id = me and archived_at is null and pg_catalog.upper(symbol) = pg_catalog.upper(public.settings_trim(i ->> 'symbol'))
      ) then
        next_sort := next_sort + 1;
        select * into n from public.instrument_values(i);
        insert into public.instruments (user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount, pip_value_currency,
                                        unit, step_name, size_step, min_size, commission_per_unit, fee_per_trade, notional_pct, sort)
        values (me, n.symbol, n.label, n.asset_class, n.pip_size, n.pip_value_kind, n.pip_value_amount, n.pip_value_currency,
                n.unit, n.step_name, n.size_step, n.min_size, n.commission_per_unit, n.fee_per_trade, n.notional_pct, next_sort);
        added := true;
      end if;
    end loop;
    if added then
      problem := public.instrument_problem((
        select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                 'symbol', x.symbol, 'label', x.label, 'assetClass', x.asset_class, 'pipSize', x.pip_size,
                 'pipValue', pg_catalog.jsonb_build_object('kind', x.pip_value_kind, 'amount', x.pip_value_amount, 'currency', x.pip_value_currency),
                 'unit', x.unit, 'stepName', x.step_name, 'sizeStep', x.size_step, 'minSize', x.min_size,
                 'costs', pg_catalog.jsonb_build_object('commissionPerUnit', x.commission_per_unit, 'feePerTrade', x.fee_per_trade, 'notionalPct', x.notional_pct))
                 order by x.sort, x.id), '[]')
        from public.instruments x where x.user_id = me and x.archived_at is null
      ));
      if problem is not null then
        raise exception '%', problem using errcode = '23514';
      end if;
      update public.trading_settings set instruments_rev = instruments_rev + 1, updated_at = now() where user_id = me;
    end if;
  end if;
  return first_slug;
end;
$$;

-- 0027's save_backtest_session, with the optional cost override and the fixed rates.
create or replace function public.save_backtest_session(p_id uuid, p jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  keys constant text[] := array['name', 'account_id', 'model_id', 'studied_on', 'range_from', 'range_to', 'symbol', 'risk_pct', 'commission_per_lot', 'fx_rates', 'target_trades'];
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
     or pg_catalog.jsonb_typeof(p -> 'target_trades') not in ('null', 'number') then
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
                                          risk_pct, commission_per_lot, fx_rates, target_trades)
    values (p_id, me, v_account, v_model, public.settings_trim(p ->> 'name'), (p ->> 'studied_on')::date, (p ->> 'range_from')::date,
            (p ->> 'range_to')::date, p ->> 'symbol', (p ->> 'risk_pct')::numeric, (p ->> 'commission_per_lot')::numeric,
            p -> 'fx_rates', (p ->> 'target_trades')::integer)
    returning rev into v_rev;
    return v_rev;
  end if;
  update public.backtest_sessions set account_id = v_account, model_id = v_model, name = public.settings_trim(p ->> 'name'),
         studied_on = (p ->> 'studied_on')::date, range_from = (p ->> 'range_from')::date, range_to = (p ->> 'range_to')::date,
         symbol = p ->> 'symbol', risk_pct = (p ->> 'risk_pct')::numeric, commission_per_lot = (p ->> 'commission_per_lot')::numeric,
         fx_rates = p -> 'fx_rates', target_trades = (p ->> 'target_trades')::integer, rev = rev + 1, updated_at = pg_catalog.now()
  where id = p_id and user_id = me
  returning rev into v_rev;
  return v_rev;
end;
$$;
