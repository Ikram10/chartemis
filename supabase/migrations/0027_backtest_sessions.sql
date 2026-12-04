-- 0027: backtest sessions (Phase 6B, docs/phases/phase-6.md "Migration 0027").
--
-- - A session is one model on one backtest account: the market range replayed, the day you studied
--   it, and the quick-entry cost model (risk % and cost per lot). Never deleted: archived, which
--   closes it (no new trades or imports, no edits to the session); its trades can still be graded.
-- - Guardrail 3: a session's model is locked once it has trades or imports. Guardrail 4: so is its
--   account. Backtest never mixes with live: an account with trades or sessions can't change between
--   backtest and live (its type, or the type's flag).
-- - Q181 and guardrail 5, on every save path (`save_trade`, `import_trades`, through
--   `trade_owner_problem`): a NEW trade on a backtest account needs a live session on that account;
--   a live account's trade never carries one; a trade keeps its session. Older backtest trades keep
--   no session ("No session").
-- - Guardrail 6: a session trade's model is the session's. A trigger sets it on an imported trade
--   still waiting for its model, and refuses any other (save_review included).
-- - Notebook: a built-in "Backtesting" folder (kind backtest), one note per session.
-- - Refusals are 23514 in plain words; session problems in core `sessionProblems`' words and order
--   (packages/core/src/backtest/session.ts; a drift test runs both).
--
-- House style: the table is select-only; every write is a definer function that checks auth.uid().

-- ---------- Tables ----------

create table public.backtest_sessions (
  id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  model_id uuid not null,
  name text not null check (char_length(name) between 1 and 80 and name !~ '[\r\n\v\f\u0085  ]'),
  studied_on date not null check (studied_on between date '2000-01-01' and date '2100-12-31'),
  range_from date not null check (range_from between date '2000-01-01' and date '2100-12-31'),
  range_to date not null check (range_to between date '2000-01-01' and date '2100-12-31'),
  symbol text check (symbol is null or symbol ~ '^[A-Za-z0-9._-]{1,20}$'),
  risk_pct numeric check (risk_pct is null or (risk_pct > 0 and risk_pct <= 100 and risk_pct = round(risk_pct, 2))),
  commission_per_lot numeric not null default 0 check (commission_per_lot >= 0 and commission_per_lot <= 1000 and commission_per_lot = round(commission_per_lot, 2)),
  target_trades integer check (target_trades is null or target_trades between 1 and 10000),
  archived_at timestamptz,
  rev integer not null default 1 check (rev >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (id),
  unique (id, user_id),
  unique (id, account_id, user_id),
  check (range_to >= range_from),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  -- A model a session uses can't be deleted (delete_model refuses it first, in plain words).
  foreign key (model_id, user_id) references public.models (id, user_id) on delete no action
);
create index backtest_sessions_user_idx on public.backtest_sessions (user_id, created_at desc);
create index backtest_sessions_account_idx on public.backtest_sessions (account_id);
create index backtest_sessions_model_idx on public.backtest_sessions (model_id);

alter table public.backtest_sessions enable row level security;
revoke all on table public.backtest_sessions from anon, authenticated;
grant select on table public.backtest_sessions to authenticated;
create policy "Users read their own backtest sessions" on public.backtest_sessions for select to authenticated using (user_id = (select auth.uid()));

-- A trade's session is on the trade's own account (the composite key says so); `no action`, so
-- removing a whole user still cascades.
alter table public.trades add column backtest_session_id uuid;
alter table public.trades add constraint trades_backtest_session_fk
  foreign key (backtest_session_id, account_id, user_id) references public.backtest_sessions (id, account_id, user_id) on delete no action;
create index trades_backtest_session_idx on public.trades (backtest_session_id) where backtest_session_id is not null;

alter table public.imports add column backtest_session_id uuid;
alter table public.imports add constraint imports_backtest_session_fk
  foreign key (backtest_session_id, account_id, user_id) references public.backtest_sessions (id, account_id, user_id) on delete no action;

-- Notebook: the Backtesting folder, one note per session.
alter table public.note_folders drop constraint note_folders_kind_check;
alter table public.note_folders add constraint note_folders_kind_check check (kind in ('trade', 'day', 'recap', 'free', 'custom', 'backtest'));
alter table public.notes add column backtest_session_id uuid;
alter table public.notes add constraint notes_backtest_session_fk
  foreign key (backtest_session_id, user_id) references public.backtest_sessions (id, user_id) on delete cascade;
alter table public.notes add constraint notes_trade_or_session check (trade_id is null or backtest_session_id is null);
create unique index notes_one_per_session on public.notes (user_id, backtest_session_id) where backtest_session_id is not null;

-- ---------- Helpers (not callable by users) ----------

-- The account is the caller's and its type is a backtest type (0017 keeps is_backtest and category in step).
create function public.is_backtest_account(me uuid, p_account uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((
    select ty.is_backtest from public.accounts a
    join public.account_types ty on ty.id = a.account_type_id and ty.user_id = a.user_id
    where a.id = p_account and a.user_id = me), false)
$$;

-- A real day, written YYYY-MM-DD, from 2000-01-01 to 2100-12-31 (core isSessionDate).
create function public.backtest_date_ok(p jsonb)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  d date;
begin
  if pg_catalog.jsonb_typeof(p) is distinct from 'string' or (p #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$' then
    return false;
  end if;
  d := (p #>> '{}')::date;
  return d between date '2000-01-01' and date '2100-12-31' and pg_catalog.to_char(d, 'YYYY-MM-DD') = p #>> '{}';
exception when others then
  return false;
end;
$$;

-- A JSON number with at most 2 decimals, from p_min (inclusive unless p_open) to p_max.
create function public.backtest_num_ok(p jsonb, p_min numeric, p_max numeric, p_open boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_typeof(p) = 'number'
    and case when p_open then (p #>> '{}')::numeric > p_min else (p #>> '{}')::numeric >= p_min end
    and (p #>> '{}')::numeric <= p_max
    and (p #>> '{}')::numeric * 100 = trunc((p #>> '{}')::numeric * 100), false)
$$;

-- The first problem core sessionProblems would list; null = fine. Same words, same order.
create function public.backtest_session_problem(p jsonb)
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
  if not public.backtest_num_ok(p -> 'commission_per_lot', 0, 1000, false) then
    return 'Cost per lot must be from 0 to 1,000, with at most 2 decimals.';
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

-- Guardrail 6, and a trade keeps its session: on every write to a trade, whatever the path
-- (save_review included). The session row is share-locked, so a model change or an archive in
-- another tab waits for this save and then sees its trade (db-security, 3 Dec). Trades are written
-- only by definer functions, so this runs as their owner.
create function public.trades_backtest_session_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_model uuid;
  v_archived timestamptz;
begin
  if tg_op = 'UPDATE' and new.backtest_session_id is distinct from old.backtest_session_id then
    raise exception 'A trade stays in its session.' using errcode = '23514';
  end if;
  if new.backtest_session_id is not null then
    select model_id, archived_at into v_model, v_archived from public.backtest_sessions where id = new.backtest_session_id for share;
    if tg_op = 'INSERT' and v_archived is not null then
      raise exception 'This session is archived. Restore it to add trades.' using errcode = '23514';
    end if;
    -- An imported trade comes without a model and takes the session's; a grade can't take it away.
    if tg_op = 'INSERT' and new.model_id is null then
      new.model_id := v_model;
    elsif new.model_id is distinct from v_model then
      raise exception 'A session''s trades use its model.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger trades_backtest_session_guard before insert or update of backtest_session_id, model_id on public.trades
  for each row execute function public.trades_backtest_session_guard();

-- Guardrail 4, and backtest never mixes with live (the Phase 6 exit): an account with trades or
-- sessions keeps its side. Moving it to a type on the other side, or flipping its type's backtest
-- flag, is refused (db-security, 3 Dec). An account with neither may still change.
create function public.backtest_account_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'accounts' then
    if new.account_type_id is distinct from old.account_type_id
       and (select ty.is_backtest from public.account_types ty where ty.id = new.account_type_id)
           is distinct from (select ty.is_backtest from public.account_types ty where ty.id = old.account_type_id)
       and (exists (select 1 from public.trades t where t.account_id = new.id)
            or exists (select 1 from public.backtest_sessions s where s.account_id = new.id)) then
      raise exception 'This account has trades or sessions, so it stays a % account.', case when exists (select 1 from public.account_types ty where ty.id = old.account_type_id and ty.is_backtest) then 'backtest' else 'live' end
        using errcode = '23514';
    end if;
  elsif new.is_backtest is distinct from old.is_backtest
     and exists (select 1 from public.accounts a where a.account_type_id = new.id
                 and (exists (select 1 from public.trades t where t.account_id = a.id)
                      or exists (select 1 from public.backtest_sessions s where s.account_id = a.id))) then
    raise exception 'Accounts of this type have trades or sessions, so it stays a % type.', case when old.is_backtest then 'backtest' else 'live' end
      using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger accounts_backtest_guard before update of account_type_id on public.accounts
  for each row execute function public.backtest_account_guard();
create trigger account_types_backtest_guard before update of is_backtest on public.account_types
  for each row execute function public.backtest_account_guard();

revoke execute on function
  public.is_backtest_account(uuid, uuid),
  public.backtest_date_ok(jsonb),
  public.backtest_num_ok(jsonb, numeric, numeric, boolean),
  public.backtest_session_problem(jsonb),
  public.trades_backtest_session_guard(),
  public.backtest_account_guard()
from public, anon, authenticated;

-- ---------- Functions for signed-in users ----------

-- Save a session: exactly the keys of core BacktestSessionPayload. p_rev 0 creates it with p_id.
-- Returns the new rev.
create function public.save_backtest_session(p_id uuid, p jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  keys constant text[] := array['name', 'account_id', 'model_id', 'studied_on', 'range_from', 'range_to', 'symbol', 'risk_pct', 'commission_per_lot', 'target_trades'];
  cur public.backtest_sessions;
  problem text;
  v_account uuid;
  v_model uuid;
  v_status text;
  v_bt boolean;
  v_model_archived timestamptz;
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
     or pg_catalog.jsonb_typeof(p -> 'commission_per_lot') <> 'number'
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
  -- Share locks: a type change on the account (or its type's flag) can't slip past this save.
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
  -- Guardrails 3 and 4: a session with trades (or imports) keeps its account and model.
  if p_rev > 0 and (cur.account_id, cur.model_id) is distinct from (v_account, v_model)
     and (exists (select 1 from public.trades t where t.backtest_session_id = p_id)
          or exists (select 1 from public.imports i where i.backtest_session_id = p_id)) then
    raise exception 'A session with trades keeps its account and model.' using errcode = '23514';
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
                                          risk_pct, commission_per_lot, target_trades)
    values (p_id, me, v_account, v_model, public.settings_trim(p ->> 'name'), (p ->> 'studied_on')::date, (p ->> 'range_from')::date,
            (p ->> 'range_to')::date, p ->> 'symbol', (p ->> 'risk_pct')::numeric, (p ->> 'commission_per_lot')::numeric,
            (p ->> 'target_trades')::integer)
    returning rev into v_rev;
    return v_rev;
  end if;
  update public.backtest_sessions set account_id = v_account, model_id = v_model, name = public.settings_trim(p ->> 'name'),
         studied_on = (p ->> 'studied_on')::date, range_from = (p ->> 'range_from')::date, range_to = (p ->> 'range_to')::date,
         symbol = p ->> 'symbol', risk_pct = (p ->> 'risk_pct')::numeric, commission_per_lot = (p ->> 'commission_per_lot')::numeric,
         target_trades = (p ->> 'target_trades')::integer, rev = rev + 1, updated_at = pg_catalog.now()
  where id = p_id and user_id = me
  returning rev into v_rev;
  return v_rev;
end;
$$;

-- Archive a session (read only, no new trades) or restore it. Returns the new rev.
create function public.set_backtest_session_archived(p_id uuid, p_archived boolean, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.backtest_sessions;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_archived is null or p_rev is null or p_rev < 1 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('backtest:' || me::text, 0));
  select * into cur from public.backtest_sessions where id = p_id and user_id = me for update;
  if not found then
    raise exception 'Gone' using errcode = 'P0002';
  end if;
  if cur.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if (cur.archived_at is not null) = p_archived then
    return cur.rev;
  end if;
  update public.backtest_sessions
  set archived_at = case when p_archived then pg_catalog.now() end, rev = rev + 1, updated_at = pg_catalog.now()
  where id = p_id and user_id = me
  returning rev into v_rev;
  return v_rev;
end;
$$;

revoke execute on function
  public.save_backtest_session(uuid, jsonb, integer),
  public.set_backtest_session_archived(uuid, boolean, integer)
from public, anon;
grant execute on function
  public.save_backtest_session(uuid, jsonb, integer),
  public.set_backtest_session_archived(uuid, boolean, integer)
to authenticated;

-- ---------- Replaced: the trade save paths (same signatures, grants kept) ----------

-- trade_write (0018): also stores the trade's session on insert; an update keeps it (the trigger refuses a move).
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
    result, pips, planned_r, session, "window", source, import_id, position_id, save_hash, backtest_session_id
  ) values (
    v_id, me, v_account, (p ->> 'instrumentId')::uuid, v_symbol, (p ->> 'modelId')::uuid, (p -> 'discretionary')::boolean,
    p ->> 'direction', p ->> 'tradeType', v_open, v_close, v_entry, v_exit, v_lots,
    case when (p -> 'noStop')::boolean then null else public.settings_num(p -> 'stop') end, public.settings_num(p -> 'target'),
    (p -> 'noStop')::boolean, public.settings_num(p -> 'risk'), public.settings_num(p -> 'gross'), v_comm, v_swap,
    public.settings_num(p -> 'net'), v_r, p ->> 'rStatus',
    case when v_r is null then null when abs(v_r) <= v_be + 1e-9 then 'breakeven' when v_r > 0 then 'win' else 'loss' end,
    public.settings_num(p -> 'pips'), public.settings_num(p -> 'plannedR'), p ->> 'session', p ->> 'window',
    p_source, p_import, p_position, p_hash, (p ->> 'backtestSessionId')::uuid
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

-- trade_owner_problem (0018): plus the session checks, after the account, pair and model. An existing
-- trade in an archived session may still be saved (grading sets its stop through save_review).
create or replace function public.trade_owner_problem(me uuid, p jsonb, p_existing_model uuid, p_existing_instrument uuid)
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
    select * into s from public.backtest_sessions where id = v_session and user_id = me;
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
  end if;
  return null;
end;
$$;

-- import_trades (0021): into a session on a backtest account (Q181); the import records it.
create or replace function public.import_trades(p_import jsonb)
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
  v_session uuid;
  s public.backtest_sessions;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if pg_catalog.jsonb_typeof(p_import) <> 'object'
    or coalesce(p_import ->> 'accountId', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or pg_catalog.jsonb_typeof(p_import -> 'fileName') <> 'string'
    or char_length(public.settings_trim(p_import ->> 'fileName')) not between 1 and 200 or (p_import ->> 'fileName') ~ '[\r\n\v\f\u0085\u2028\u2029]'
    or pg_catalog.jsonb_typeof(p_import -> 'blocked') <> 'number' or (p_import ->> 'blocked') !~ '^\d{1,6}$'
    or (p_import ? 'backtestSessionId' and not (pg_catalog.jsonb_typeof(p_import -> 'backtestSessionId') = 'null'
        or (pg_catalog.jsonb_typeof(p_import -> 'backtestSessionId') = 'string' and (p_import ->> 'backtestSessionId') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')))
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
  -- 0027: a backtest account imports into one of its live sessions (Q181); a live account into none.
  v_session := (p_import ->> 'backtestSessionId')::uuid;
  if public.is_backtest_account(me, v_account) then
    if v_session is null then
      raise exception 'Choose a backtest session for this import.' using errcode = '23514';
    end if;
    select * into s from public.backtest_sessions where id = v_session and user_id = me for share;
    if not found then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    if s.account_id <> v_account then
      raise exception 'This session belongs to another account.' using errcode = '23514';
    end if;
    if s.archived_at is not null then
      raise exception 'This session is archived. Restore it to add trades.' using errcode = '23514';
    end if;
  elsif v_session is not null then
    raise exception 'Only a backtest account''s trades belong to a session.' using errcode = '23514';
  end if;
  insert into public.imports (id, user_id, account_id, source, file_name, backtest_session_id)
  values (v_import, me, v_account, 'ctrader', left(public.settings_trim(p_import ->> 'fileName'), 200), v_session);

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
      -- A stop set by hand (an initial stop the file didn't have), or the stop a trade was graded on
      -- (0021: a graded trade keeps its stop, Q135), is kept: the caller sends it back.
      if (existing.hand_edited or exists (select 1 from public.trade_reviews rv where rv.trade_id = existing.id and rv.user_id = me)) and ((x.v -> 'noStop')::boolean, public.settings_num(x.v -> 'stop'), public.settings_num(x.v -> 'target'))
                             is distinct from (existing.no_stop, existing.stop, existing.target) then
        raise exception 'Position %: keep the stop and target set on it.', x.v ->> 'positionId' using errcode = '23514';
      end if;
      v_restore := v_restore || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
        'trade', pg_catalog.to_jsonb(existing),
        'legs', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(k) order by k.sort), '[]') from public.trade_legs k where k.trade_id = existing.id)));
      -- Keep the existing trade's id, model and discretionary flag; the closes already in keep their import.
      -- 0027: and its session (an older backtest trade keeps none).
      x.v := x.v || pg_catalog.jsonb_build_object('id', existing.id, 'modelId', existing.model_id, 'discretionary', existing.discretionary,
                                                  'backtestSessionId', existing.backtest_session_id);
      -- 0027: a position joins only the session it is in (an older trade with no session, or one
      -- in another session, is refused by its Position ID).
      if existing.backtest_session_id is distinct from v_session then
        raise exception 'Position %: this position is in another session.', x.v ->> 'positionId' using errcode = '23514';
      end if;
      n_closes := n_closes + n_new_legs;
    else
      if exists (select 1 from public.trades where id = (x.v ->> 'id')::uuid) then
        raise exception 'Bad payload' using errcode = '22023';
      end if;
      -- 0027: a new trade joins the import's session (its model comes from it, guardrail 6).
      x.v := x.v || pg_catalog.jsonb_build_object('backtestSessionId', v_session);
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

-- ---------- Replaced: models and the Notebook ----------

-- delete_model (0018): also refuses a model a session uses.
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
  if exists (select 1 from public.backtest_sessions where model_id = p_id and user_id = me) then
    raise exception 'Backtest sessions use this model, so it stays archived.' using errcode = '23514';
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

-- ensure_notebook (0024): the five built-in folders, Backtesting added (an existing user gets it on the next visit).
create or replace function public.ensure_notebook()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  insert into public.note_folders (id, user_id, name, kind, sort)
  values (gen_random_uuid(), me, 'Trade Notes', 'trade', 1),
         (gen_random_uuid(), me, 'Daily Journal', 'day', 2),
         (gen_random_uuid(), me, 'Sessions Recap', 'recap', 3),
         (gen_random_uuid(), me, 'My notes', 'free', 4),
         (gen_random_uuid(), me, 'Backtesting', 'backtest', 5)
  on conflict (user_id, kind) where kind <> 'custom' do nothing;
end;
$$;

-- save_note (0024): an optional backtest_session_id key; a session note lives in Backtesting, one per session.
create or replace function public.save_note(p_id uuid, p jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.notes;
  f public.note_folders;
  v_trade uuid;
  v_session uuid;
  v_title text;
  problem text;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_rev is null or p_rev < 0 or pg_catalog.jsonb_typeof(p) is distinct from 'object'
     or not (p ?& array['folder_id', 'trade_id', 'title', 'body'])
     or exists (select 1 from pg_catalog.jsonb_object_keys(p) k where k not in ('folder_id', 'trade_id', 'title', 'body', 'backtest_session_id'))
     or coalesce(pg_catalog.jsonb_typeof(p -> 'backtest_session_id'), 'null') not in ('null', 'string')
     or (pg_catalog.jsonb_typeof(p -> 'backtest_session_id') = 'string' and (p ->> 'backtest_session_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
     or pg_catalog.jsonb_typeof(p -> 'folder_id') is distinct from 'string'
     or coalesce(pg_catalog.jsonb_typeof(p -> 'trade_id'), '') not in ('null', 'string')
     or pg_catalog.jsonb_typeof(p -> 'title') is distinct from 'string'
     or (p ->> 'folder_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or (pg_catalog.jsonb_typeof(p -> 'trade_id') = 'string' and (p ->> 'trade_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  v_title := p ->> 'title';
  v_trade := (p ->> 'trade_id')::uuid;
  v_session := (p ->> 'backtest_session_id')::uuid;
  problem := coalesce(public.note_title_problem(v_title), public.note_body_problem(p -> 'body'));
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  select * into f from public.note_folders where id = (p ->> 'folder_id')::uuid and user_id = me;
  if not found then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if f.kind in ('day', 'recap') then
    raise exception 'Daily Journal and Sessions Recap notes are written on Today.' using errcode = '23514';
  end if;
  if (f.kind = 'trade') <> (v_trade is not null) then
    raise exception 'A trade note lives in Trade Notes, and only trade notes do.' using errcode = '23514';
  end if;
  if (f.kind = 'backtest') <> (v_session is not null) then
    raise exception 'A session note lives in Backtesting, and only session notes do.' using errcode = '23514';
  end if;
  select * into cur from public.notes where id = p_id and user_id = me for update;
  if coalesce(cur.rev, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if p_rev = 0 then
    if exists (select 1 from public.notes where id = p_id) then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    -- Key-share locks the trade, so Undo import can't delete it while its note is created.
    if v_trade is not null then
      perform 1 from public.trades where id = v_trade and user_id = me for key share;
      if not found then
        raise exception 'Bad payload' using errcode = '22023';
      end if;
    end if;
    if v_session is not null then
      perform 1 from public.backtest_sessions where id = v_session and user_id = me for key share;
      if not found then
        raise exception 'Bad payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.notes where user_id = me and backtest_session_id = v_session and trashed_at is not null) then
        raise exception 'This session''s note is in the trash. Restore it there.' using errcode = '23514';
      end if;
      if exists (select 1 from public.notes where user_id = me and backtest_session_id = v_session) then
        raise exception 'This session already has a note. Reload to open it.' using errcode = '23514';
      end if;
    end if;
    if v_trade is not null and exists (select 1 from public.notes where user_id = me and trade_id = v_trade and trashed_at is not null) then
      raise exception 'This trade''s note is in the trash. Restore it there.' using errcode = '23514';
    end if;
    if v_trade is not null and exists (select 1 from public.notes where user_id = me and trade_id = v_trade) then
      raise exception 'This trade already has a note. Reload to open it.' using errcode = '23514';
    end if;
    if (select count(*) from public.notes where user_id = me) >= 10000 then
      raise exception 'You have 10,000 notes, the most there can be. Delete some from the trash first.' using errcode = '23514';
    end if;
    insert into public.notes (id, user_id, folder_id, trade_id, backtest_session_id, title, body, body_text)
    values (p_id, me, f.id, v_trade, v_session, v_title, p -> 'body', public.note_body_text(p -> 'body'))
    returning rev into v_rev;
    return v_rev;
  end if;
  if cur.trashed_at is not null then
    raise exception 'This note is in the trash. Restore it to change it.' using errcode = '23514';
  end if;
  if cur.trade_id is distinct from v_trade or cur.backtest_session_id is distinct from v_session then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if v_trade is not null then
    perform 1 from public.trades where id = v_trade and user_id = me for key share;
  end if;
  update public.notes set folder_id = f.id, title = v_title, body = p -> 'body', body_text = public.note_body_text(p -> 'body'),
         rev = rev + 1, updated_at = pg_catalog.now()
  where id = p_id and user_id = me
  returning rev into v_rev;
  return v_rev;
end;
$$;
