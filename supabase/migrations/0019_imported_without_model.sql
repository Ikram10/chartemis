-- 0019: a trade from an import may wait for its model until it is graded (Phase 4B-ii).
--
-- 0018 required every trade to name a model or be marked discretionary. A cTrader file names no
-- model, and "discretionary" means a trade partly outside its model's rules (Q101), so marking
-- imports discretionary would mislabel them. An imported trade (source 'ctrader', it carries its
-- Position ID) may have no model until grading (4C) gives it one; a typed trade still needs one.
-- core tradeProblems says the same (packages/core/src/trade/save.ts), and the PGlite drift test
-- checks it. A typed trade can't claim to be an import: save_trade refuses a positionId.

do $c$
declare
  v_names text[];
begin
  select pg_catalog.array_agg(c.conname) into v_names
  from pg_catalog.pg_constraint c
  where c.conrelid = 'public.trades'::regclass and c.contype = 'c'
    and c.conname <> 'trades_model_or_discretionary_or_imported'
    and pg_catalog.pg_get_constraintdef(c.oid) ilike '%model_id IS NOT NULL%discretionary%';
  if coalesce(pg_catalog.array_length(v_names, 1), 0) <> 1 then
    raise exception '0019: expected exactly one 0018 model check, found %', coalesce(pg_catalog.array_length(v_names, 1), 0);
  end if;
  execute pg_catalog.format('alter table public.trades drop constraint %I', v_names[1]);
end;
$c$;

alter table public.trades
  add constraint trades_model_or_discretionary_or_imported check (model_id is not null or discretionary or (source = 'ctrader' and position_id is not null));

create or replace function public.trade_problem(p jsonb)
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
  -- An imported trade (it carries its position) may wait for its model until it is graded (4C).
  if pg_catalog.jsonb_typeof(p -> 'modelId') = 'null' and not (p -> 'discretionary')::boolean and not p ? 'positionId' then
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

create or replace function public.save_trade(p_trade jsonb, p_rev integer)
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
  if p_rev is null or p_rev < 0 or public.trade_shape_ok(p_trade) is not true or p_trade ? 'positionId'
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
    -- An imported trade is checked as one (its model may wait for grading).
    if t.source = 'ctrader' then
      p_trade := p_trade || pg_catalog.jsonb_build_object('positionId', t.position_id);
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

revoke execute on function public.trade_problem(jsonb) from public, anon, authenticated;
revoke execute on function public.save_trade(jsonb, integer) from public, anon;
grant execute on function public.save_trade(jsonb, integer) to authenticated;
