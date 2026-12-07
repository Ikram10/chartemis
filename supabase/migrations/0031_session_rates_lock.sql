-- 0031: a session's rates hold under a race, and never name the account's own currency (V1.2 P0-4,
-- PR 2; from the 0030 security review).
--
-- - trade_owner_problem (0027): a new typed session trade sends `fxRates`, the rates it was costed on;
--   they are compared with the session's under a share lock on the session row. save_backtest_session
--   (0030) locks that row for update before it checks for trades, so the two run one after the other:
--   a trade saved first makes the rates locked; a rate change saved first refuses the stale trade.
--   Imports are not affected (they keep the file's P&L, Q115, and already lock the session for share).
-- - backtest_sessions: a rate keyed on the account's own currency is refused (a trigger, so every
--   write path is covered).
--
-- A session's rates must match even when the trade's pair doesn't use them: an open Add trade form is
-- refused after any rate change on an unused session (simpler and safe; accepted).
--
-- Messages are in core's words (backtest/session.ts SESSION_PROBLEMS; drift tests). No grant changes.

-- 1. A session trade names its rates ---------------------------------------------------------------

-- trade_owner_problem (0027) is now volatile: it takes a row lock.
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
    -- 0031: a new typed trade (no Position ID: imports keep their file's P&L, Q115) names the rates it
    -- was costed on, and they must still be the session's.
    if not v_known and not (p ? 'positionId') then
      if not (p ? 'fxRates') or not public.backtest_rates_ok(p -> 'fxRates') then
        raise exception 'Bad payload' using errcode = '22023';
      end if;
      if (p -> 'fxRates') is distinct from s.fx_rates then
        return 'This session''s currency rates changed. Reload the page.';
      end if;
    end if;
  end if;
  return null;
end;
$$;

-- 2. A rate is for another currency than the account's -------------------------------------------

create function public.backtest_session_rates_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_currency text;
begin
  select currency into v_currency from public.accounts where id = new.account_id;
  -- Fails closed: an account that can't be read is refused, never let through unchecked.
  if not found then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if new.fx_rates ? v_currency then
    raise exception 'A rate is for another currency than the account''s.' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Rows saved before this trigger (0030 alone) must already keep the rule, or nothing is installed.
do $$
begin
  if exists (select 1 from public.backtest_sessions s join public.accounts a on a.id = s.account_id where s.fx_rates ? a.currency) then
    raise exception '0031: a session holds a rate on its account''s own currency; fix it before installing';
  end if;
end $$;

create trigger backtest_sessions_rates_guard before insert or update of fx_rates, account_id on public.backtest_sessions
  for each row execute function public.backtest_session_rates_guard();

revoke execute on function public.backtest_session_rates_guard() from public, anon, authenticated;
