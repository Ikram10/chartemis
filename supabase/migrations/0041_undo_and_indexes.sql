-- 0041 Undo puts everything back, and six indexes (readiness plan 3.1, 22 Dec 2026).
--
-- - undo_import (0021) replaced. An import that adds a close to a trade already in keeps a copy of the
--   trade from before, and Undo puts that copy back. It restored the stop, risk and R but not the columns
--   added since: the ECB rate (0039), the session balance (0034) and the stop's source (0037). So an
--   undone trade could show a rate its R was not worked out with, or lose "Confirmed by you". The exit
--   reason (0032) needs nothing: only a typed trade has one, and an import never changes a typed trade.
--   Undo is also refused in two cases it let through (Codex review of #266): a trade it would remove has
--   a grade you started (0038's draft went with the trade), or the import's backtest session is archived
--   (0027 keeps those read-only). Its other checks and its grants are unchanged.
-- - Six indexes on columns that point at another table and had none: a model's or an instrument's
--   trades, an import's trades (Undo) and fills, and an account's or a session's imports.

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
  -- Held until this ends, so the session can't be archived meanwhile.
  perform 1 from public.backtest_sessions where id = imp.backtest_session_id and user_id = me for share;
  if exists (select 1 from public.backtest_sessions where id = imp.backtest_session_id and user_id = me and archived_at is not null) then
    raise exception 'This session is archived. Restore it to undo this import.' using errcode = '23514';
  end if;
  -- The trades it would remove, held first: save_grading_draft (0038) holds its trade too, so a draft is
  -- either here to be seen below or refused afterwards.
  perform 1 from public.trades where import_id = imp.id and user_id = me order by id for update;
  if exists (select 1 from public.grading_drafts d join public.trades t on t.id = d.trade_id where t.import_id = imp.id and t.user_id = me
             and t.id not in (select (e.value -> 'trade' ->> 'id')::uuid from pg_catalog.jsonb_array_elements(imp.restore) e)) then
    raise exception 'You started grading a trade from this import. Save or discard that draft first.' using errcode = '23514';
  end if;
  -- A trade the import created and you changed since (a stop typed in, MAE and MFE, 0020, or a grade, 0021) would be lost.
  if exists (select 1 from public.trades where import_id = imp.id and user_id = me and (hand_edited or mae is not null or mfe is not null or exists (select 1 from public.trade_reviews r where r.trade_id = trades.id))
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
      -- 0041: with the figures go the rate they were converted at (0039) and the session balance the
      -- trade was sized on (0034). A copy made before one of those existed names none, and reads as none.
      fx = prev.fx, sized_balance = prev.sized_balance,
      rev = t.rev + 1, updated_at = now()
    where t.id = prev.id and t.user_id = me;
    -- Moving the stop back makes the 0037 trigger call it inferred, so a stop you had confirmed is named
    -- again once it is back. The trigger keeps the stronger source, so a stop the import never moved
    -- keeps a confirmation made since.
    update public.trades t set stop_source = prev.stop_source
    where t.id = prev.id and t.user_id = me and prev.stop_source is not null and t.stop_source is distinct from prev.stop_source;
    insert into public.trade_legs (id, user_id, trade_id, account_id, side, at, price, lots, commission, swap, dedupe_key, import_id, sort)
    select l.id, me, l.trade_id, l.account_id, l.side, l.at, l.price, l.lots, l.commission, l.swap, l.dedupe_key, l.import_id, l.sort
    from pg_catalog.jsonb_populate_recordset(null::public.trade_legs, x.v -> 'legs') l;
  end loop;
  update public.imports set undone_at = now() where id = imp.id;
end;
$$;

create index trades_model_idx on public.trades (model_id) where model_id is not null;
create index trades_instrument_idx on public.trades (instrument_id);
create index trades_import_idx on public.trades (import_id) where import_id is not null;
create index trade_legs_import_idx on public.trade_legs (import_id) where import_id is not null;
create index imports_account_idx on public.imports (account_id);
create index imports_backtest_session_idx on public.imports (backtest_session_id) where backtest_session_id is not null;
