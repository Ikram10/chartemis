-- 0009: Ikram's answers of 23 Nov 2026, and an all-or-nothing breakeven save.
--
--   Q89: an archived account can only be renamed or restored.
--   Q90: an account's currency is set once, when it is added.
--   Breakeven thresholds save together, or not at all (rules audit).

revoke update (currency) on table public.accounts from authenticated;

create or replace function public.save_account(p_account jsonb, p_rules jsonb, p_id uuid default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  saved uuid;
  r public.account_rules;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  if p_id is null then
    insert into public.accounts (
      user_id, account_type_id, name, firm, stage, currency,
      initial_balance, base_balance, start_date, breakeven_r, enforce_news_lockout
    )
    values (
      me,
      (p_account ->> 'account_type_id')::uuid,
      p_account ->> 'name',
      coalesce(p_account ->> 'firm', ''),
      coalesce(p_account ->> 'stage', ''),
      p_account ->> 'currency',
      (p_account ->> 'initial_balance')::numeric,
      (p_account ->> 'base_balance')::numeric,
      (p_account ->> 'start_date')::date,
      coalesce((p_account ->> 'breakeven_r')::numeric, 0.1),
      coalesce((p_account ->> 'enforce_news_lockout')::boolean, false)
    )
    returning id into saved;
  else
    update public.accounts a
    set
      account_type_id = (p_account ->> 'account_type_id')::uuid,
      name = p_account ->> 'name',
      firm = coalesce(p_account ->> 'firm', ''),
      stage = coalesce(p_account ->> 'stage', ''),
      initial_balance = (p_account ->> 'initial_balance')::numeric,
      base_balance = (p_account ->> 'base_balance')::numeric,
      start_date = (p_account ->> 'start_date')::date,
      enforce_news_lockout = coalesce((p_account ->> 'enforce_news_lockout')::boolean, false)
    where a.id = p_id and a.user_id = me
    returning a.id into saved;

    if saved is null then
      raise exception 'Account not found' using errcode = 'P0002';
    end if;
  end if;

  r := jsonb_populate_record(null::public.account_rules, p_rules);

  insert into public.account_rules (
    account_id, user_id,
    daily_loss_pct, daily_loss_amount, daily_loss_basis, daily_reset_time, daily_reset_tz,
    max_loss_pct, max_loss_amount, max_loss_kind, max_loss_trailing_base,
    profit_target_pct, profit_target_amount, weekly_target_pct, weekly_target_amount,
    monthly_target_pct, monthly_target_amount, min_trading_days, payout_dates, source
  )
  values (
    saved, me,
    r.daily_loss_pct, r.daily_loss_amount, r.daily_loss_basis, r.daily_reset_time, r.daily_reset_tz,
    r.max_loss_pct, r.max_loss_amount, r.max_loss_kind, r.max_loss_trailing_base,
    r.profit_target_pct, r.profit_target_amount, r.weekly_target_pct, r.weekly_target_amount,
    r.monthly_target_pct, r.monthly_target_amount, r.min_trading_days, r.payout_dates, r.source
  )
  on conflict (account_id, user_id) do update set
    daily_loss_pct = excluded.daily_loss_pct,
    daily_loss_amount = excluded.daily_loss_amount,
    daily_loss_basis = excluded.daily_loss_basis,
    daily_reset_time = excluded.daily_reset_time,
    daily_reset_tz = excluded.daily_reset_tz,
    max_loss_pct = excluded.max_loss_pct,
    max_loss_amount = excluded.max_loss_amount,
    max_loss_kind = excluded.max_loss_kind,
    max_loss_trailing_base = excluded.max_loss_trailing_base,
    profit_target_pct = excluded.profit_target_pct,
    profit_target_amount = excluded.profit_target_amount,
    weekly_target_pct = excluded.weekly_target_pct,
    weekly_target_amount = excluded.weekly_target_amount,
    monthly_target_pct = excluded.monthly_target_pct,
    monthly_target_amount = excluded.monthly_target_amount,
    min_trading_days = excluded.min_trading_days,
    payout_dates = excluded.payout_dates,
    source = excluded.source;

  return saved;
end;
$$;

create function public.guard_archived_account()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.status = 'archived'
     and (new.account_type_id, new.firm, new.stage, new.currency, new.initial_balance, new.base_balance,
          new.start_date, new.breakeven_r, new.enforce_news_lockout)
         is distinct from
         (old.account_type_id, old.firm, old.stage, old.currency, old.initial_balance, old.base_balance,
          old.start_date, old.breakeven_r, old.enforce_news_lockout) then
    raise exception 'Archived account' using errcode = '23514';
  end if;
  return new;
end;
$$;

create function public.guard_archived_rules()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists (select 1 from public.accounts a where a.id = new.account_id and a.user_id = new.user_id and a.status = 'archived') then
    raise exception 'Archived account' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_archived_account() from public, anon, authenticated;
revoke execute on function public.guard_archived_rules() from public, anon, authenticated;

create trigger accounts_guard_archived before update on public.accounts
  for each row execute function public.guard_archived_account();
create trigger account_rules_guard_archived before insert or update on public.account_rules
  for each row execute function public.guard_archived_rules();

-- Runs as the caller. Any row that isn't the caller's, or is refused, undoes the whole save.
create function public.save_breakevens(p_rows jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  row_item jsonb;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  for row_item in select value from jsonb_array_elements(p_rows) loop
    update public.accounts a
    set breakeven_r = (row_item ->> 'breakeven_r')::numeric
    where a.id = (row_item ->> 'id')::uuid and a.user_id = me;
    if not found then
      raise exception 'Account not found' using errcode = 'P0002';
    end if;
  end loop;
end;
$$;

revoke execute on function public.save_breakevens(jsonb) from public, anon;
grant execute on function public.save_breakevens(jsonb) to authenticated;
