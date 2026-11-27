-- 0020: MAE and MFE typed by hand on the trade page (Phase 4B-iii-b).
--
-- Phase 4 has no price data, so MAE and MFE are entered by hand (0018 gave them columns and no
-- write path). set_trade_excursion stores both or clears both, and checks Q6 on every fill (Q129):
-- price traded at each fill, so for a long MFE is at or above the highest fill and MAE at or below
-- the lowest (reversed for shorts). The app refuses the same values first (core
-- checkExcursionFills, Q128); this keeps a direct call honest.
--
-- An import's Undo deleted the trades it created unless one was changed by hand. Typed MAE and MFE
-- are hand data too, so undo_import is replaced to refuse in that case as well. Merging new closes
-- (import_trades) and save_trade never write mae or mfe, so typed values survive them. A new close,
-- or a fill price edited through save_trade, can leave a stored value breaking Q6; the database
-- doesn't refuse that edit, and the trade page shows the Data quality flag until it is fixed.

create function public.set_trade_excursion(p_id uuid, p_mae numeric, p_mfe numeric, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  t public.trades;
  v_hi numeric;
  v_lo numeric;
  v_rev integer;
  -- Prices equal to within this are the same price (core SAME_PRICE).
  same constant numeric := 0.000000001;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_rev is null or ((p_mae is null) <> (p_mfe is null)) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if p_mae is not null and (p_mae = 'NaN' or p_mfe = 'NaN' or p_mae <= 0 or p_mfe <= 0 or p_mae >= 1000000000 or p_mfe >= 1000000000) then
    raise exception 'MAE and MFE must be prices above zero.' using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trades:' || me::text, 0));
  select * into t from public.trades where id = p_id and user_id = me for update;
  if not found then
    raise exception 'Trade not found' using errcode = 'P0002';
  end if;
  if t.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if t.archived_at is not null then
    raise exception 'This trade is archived. Restore it to change it.' using errcode = '23514';
  end if;
  if t.trade_type = 'missed' then
    raise exception 'A missed trade has no MAE or MFE.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.accounts where id = t.account_id and user_id = me and status = 'active') then
    raise exception 'This account is archived. Restore it to add or change its trades.' using errcode = '23514';
  end if;
  if p_mae is not null then
    select pg_catalog.max(price), pg_catalog.min(price) into v_hi, v_lo from public.trade_legs where trade_id = t.id and user_id = me;
    if v_hi is null then
      raise exception 'This trade has no fills to check MAE and MFE against.' using errcode = '23514';
    end if;
    if t.direction = 'long' and (p_mfe < v_hi - same or p_mae > v_lo + same) then
      raise exception 'MAE and MFE must reach every fill: MFE at or above %, MAE at or below %.', v_hi, v_lo using errcode = '23514';
    end if;
    if t.direction = 'short' and (p_mfe > v_lo + same or p_mae < v_hi - same) then
      raise exception 'MAE and MFE must reach every fill: MFE at or below %, MAE at or above %.', v_lo, v_hi using errcode = '23514';
    end if;
  end if;
  -- After the check, so the same values sent again after a new close still say when they break Q6.
  if (t.mae, t.mfe) is not distinct from (p_mae, p_mfe) then
    return t.rev;
  end if;
  update public.trades set mae = p_mae, mfe = p_mfe, rev = rev + 1, updated_at = now()
  where id = t.id returning rev into v_rev;
  return v_rev;
end;
$$;

create or replace function public.undo_import(p_import_id uuid)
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
  -- A trade the import created and you changed since (a stop typed in, or MAE and MFE, 0020) would be lost.
  if exists (select 1 from public.trades where import_id = imp.id and user_id = me and (hand_edited or mae is not null or mfe is not null)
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

revoke execute on function public.set_trade_excursion(uuid, numeric, numeric, integer), public.undo_import(uuid) from public, anon;
grant execute on function public.set_trade_excursion(uuid, numeric, numeric, integer), public.undo_import(uuid) to authenticated;
