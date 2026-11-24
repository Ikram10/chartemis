-- 0008: save an account and its firm rules in one transaction (Phase 2B).
--
-- Runs as the caller, so row-level security and the column grants still apply. The account's id,
-- owner and created date are never taken from the payload. Status and the breakeven threshold of
-- an existing account have their own controls, so a form save doesn't overwrite them.

create function public.save_account(p_account jsonb, p_rules jsonb, p_id uuid default null)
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
      currency = p_account ->> 'currency',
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

revoke execute on function public.save_account(jsonb, jsonb, uuid) from public, anon;
grant execute on function public.save_account(jsonb, jsonb, uuid) to authenticated;
