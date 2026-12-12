-- 0037 Stop provenance (12 Dec 2026; Codex trader review W1, approved by Ikram).
--
-- cTrader's history export gives the stop at each close, not the stop the trade opened with. One
-- closing row can show a tightened stop that still sits on the loss side, so its R can read twice
-- what it was. Every stop now says where it came from:
--
-- - typed:    the trader typed or confirmed it (Add trade, Edit, the import preview, grading, the
--             trade page's Confirm or Correct);
-- - broker:   the broker's own record of the opening stop (kept for the cTrader API, V2; nothing
--             writes it yet);
-- - inferred: read from a closing row of an export. Shown as unconfirmed, with a way to fix it;
-- - null:     no stop (unavailable).
--
-- - trades.stop_source, set by a trigger so every existing write path (save_trade, import_trades,
--   save_review's stop) needs no change: a new or changed stop is typed on a typed trade or a hand
--   edit, else inferred; a stop that doesn't change keeps the stronger source, so a re-import never
--   turns a confirmed stop back into an inferred one; a write that names a source keeps it.
-- - Backfill: only manual stops are known. A historical edit could have changed just the target.
-- - confirm_trade_stops(p_stops, p_import): marks your stops as typed (the import preview's typed initial stops,
--   and Confirm on the trade page). It changes no figure, so no rev.
-- - set_trade_stop(p, rev): corrects an imported trade's stop, with risk and R worked out by core as
--   save_review's stop is (R = net ÷ risk checked here). A graded trade keeps its grade and its
--   snapshot (non-negotiable 3); the trade page then says it changed since it was graded (Q134).

alter table public.trades
  add column stop_source text check (stop_source is null or stop_source in ('typed', 'broker', 'inferred'));

update public.trades set stop_source = case when stop is null then null when source = 'manual' then 'typed' else 'inferred' end;

alter table public.trades add constraint trades_stop_source_needs_stop check (stop is not null or stop_source is null);

create function public.trades_stop_source()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  rank_old integer;
  rank_new integer;
begin
  if new.stop is null then
    new.stop_source := null;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.stop_source is null then
      new.stop_source := case when coalesce(new.source, 'manual') = 'manual' or new.hand_edited then 'typed' else 'inferred' end;
    end if;
    return new;
  end if;
  if new.stop is not distinct from old.stop then
    -- The same stop keeps the stronger source: a re-import never undoes a confirmation.
    rank_old := case old.stop_source when 'typed' then 3 when 'broker' then 2 when 'inferred' then 1 else 0 end;
    rank_new := case new.stop_source when 'typed' then 3 when 'broker' then 2 when 'inferred' then 1 else 0 end;
    if rank_old > rank_new then
      new.stop_source := old.stop_source;
    elsif new.stop_source is null then
      new.stop_source := case when coalesce(new.source, 'manual') = 'manual' or new.hand_edited then 'typed' else 'inferred' end;
    end if;
    return new;
  end if;
  -- A new stop: the source the write names, else typed on a typed trade or a hand edit, else inferred.
  if new.stop_source is not distinct from old.stop_source or new.stop_source is null then
    new.stop_source := case when coalesce(new.source, 'manual') = 'manual' or new.hand_edited then 'typed' else 'inferred' end;
  end if;
  return new;
end;
$$;
create trigger trades_stop_source before insert or update of stop, stop_source, hand_edited on public.trades
  for each row execute function public.trades_stop_source();

-- Confirm the displayed revision, or a preview price on a position this import actually wrote.
create function public.confirm_trade_stops(p_stops jsonb, p_import uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  n integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if pg_catalog.jsonb_typeof(p_stops) is distinct from 'array' then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_array_length(p_stops) not between 1 and 500 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trades:' || me::text, 0));
  -- Only a usable stop on a live trade of an active account, outside an archived session: an
  -- invalid stop never reads as confirmed, and an archived account or session keeps its trades.
  update public.trades t set stop_source = 'typed', updated_at = now()
  from pg_catalog.jsonb_to_recordset(p_stops) as expected(id uuid, rev integer, position_id text, stop numeric)
  where t.user_id = me and t.source = 'ctrader' and t.stop is not null and t.r_status = 'ok' and t.trade_type = 'live'
    and t.archived_at is null and t.stop_source = 'inferred'
    and (
      (p_import is null and t.id = expected.id and t.rev = expected.rev)
      or (p_import is not null and t.position_id = expected.position_id and t.stop = expected.stop
          and exists (select 1 from public.trade_legs l where l.trade_id = t.id and l.user_id = me
                      and l.import_id = p_import and l.dedupe_key is not null))
    )
    and exists (select 1 from public.accounts a where a.id = t.account_id and a.user_id = me and a.status = 'active')
    and not exists (select 1 from public.backtest_sessions s where s.id = t.backtest_session_id and s.archived_at is not null);
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Correct an imported trade's stop. p = {tradeId, stop, risk, r, plannedR}: risk and R from core.
-- Returns the trade's new rev.
create function public.set_trade_stop(p jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  t public.trades;
  v_be numeric;
  v_stop numeric;
  v_risk numeric;
  v_r numeric;
  v_planned numeric;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p is null or p_rev is null or pg_catalog.jsonb_typeof(p) is distinct from 'object'
     or coalesce(p ->> 'tradeId', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or pg_catalog.jsonb_typeof(p -> 'stop') is distinct from 'number' or pg_catalog.jsonb_typeof(p -> 'risk') is distinct from 'number'
     or pg_catalog.jsonb_typeof(p -> 'r') is distinct from 'number' or coalesce(pg_catalog.jsonb_typeof(p -> 'plannedR'), '') not in ('null', 'number') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  v_stop := (p ->> 'stop')::numeric;
  v_risk := (p ->> 'risk')::numeric;
  v_r := (p ->> 'r')::numeric;
  v_planned := case when pg_catalog.jsonb_typeof(p -> 'plannedR') = 'number' then (p ->> 'plannedR')::numeric end;
  if v_stop <= 0 or v_risk <= 0 or v_stop >= 1000000000 or v_risk >= 1000000000 or pg_catalog.abs(v_r) >= 1000000
     or (v_planned is not null and (v_planned <= 0 or v_planned >= 1000000)) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trades:' || me::text, 0));
  select * into t from public.trades where id = (p ->> 'tradeId')::uuid and user_id = me for update;
  if not found then
    raise exception 'Trade not found' using errcode = 'P0002';
  end if;
  if t.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if t.archived_at is not null then
    raise exception 'This trade is archived. Restore it to change it.' using errcode = '23514';
  end if;
  if coalesce(t.source, 'manual') = 'manual' then
    raise exception 'Change a trade you typed with Edit.' using errcode = '23514';
  end if;
  if t.trade_type <> 'live' or t.net is null then
    raise exception 'Only a live trade has a stop to correct.' using errcode = '23514';
  end if;
  select breakeven_r into v_be from public.accounts where id = t.account_id and user_id = me and status = 'active';
  if not found then
    raise exception 'This account is archived. Restore it to add or change its trades.' using errcode = '23514';
  end if;
  if t.backtest_session_id is not null and exists (
    select 1 from public.backtest_sessions s where s.id = t.backtest_session_id and s.archived_at is not null
  ) then
    raise exception 'This session is archived. Restore it to change its trades.' using errcode = '23514';
  end if;
  if (t.direction = 'long' and v_stop >= t.entry) or (t.direction = 'short' and v_stop <= t.entry) then
    raise exception 'The stop must be on the loss side of the entry.' using errcode = '23514';
  end if;
  if pg_catalog.abs(v_r - t.net / v_risk) > 0.000001 * greatest(1, pg_catalog.abs(v_r)) then
    raise exception 'R must equal net ÷ risk.' using errcode = '23514';
  end if;
  if v_planned is not null and (t.target is null or (t.direction = 'long' and t.target <= t.entry) or (t.direction = 'short' and t.target >= t.entry)) then
    raise exception 'Planned R needs a target on the profit side.' using errcode = '23514';
  end if;
  update public.trades set
    stop = v_stop, no_stop = false, risk = v_risk, r = v_r, r_status = 'ok', planned_r = v_planned,
    result = case when pg_catalog.abs(v_r) <= v_be + 1e-9 then 'breakeven' when v_r > 0 then 'win' else 'loss' end,
    stop_source = 'typed', hand_edited = true, rev = rev + 1, updated_at = now()
  where id = t.id
  returning rev into v_rev;
  return v_rev;
end;
$$;

revoke execute on function public.trades_stop_source() from public, anon, authenticated;
revoke execute on function public.confirm_trade_stops(jsonb, uuid), public.set_trade_stop(jsonb, integer) from public, anon;
grant execute on function public.confirm_trade_stops(jsonb, uuid), public.set_trade_stop(jsonb, integer) to authenticated;
