-- 0005: tighten migration 0004 after the rules audit of 23 Nov 2026, and apply Ikram's answers.
--
--   1. A max loss must always say whether it is static or trailing.
--   2. A daily reset is a whole minute before 24:00, in a real time zone.
--   3. The rules key includes user_id, so another user's account can't be detected through it.
--   4. Users can't set or rewrite id, user_id, created_at or a row's parent account.
--   5. Account names are unique among active accounts, so an archived name can be reused (Q84).

alter table public.account_rules
  drop constraint max_loss_complete,
  add constraint max_loss_complete check (
    (num_nonnulls(max_loss_pct, max_loss_amount) = 1
      and max_loss_kind is not null
      and (max_loss_kind = 'trailing') = (max_loss_trailing_base is not null))
    or (num_nonnulls(max_loss_pct, max_loss_amount) = 0
      and max_loss_kind is null
      and max_loss_trailing_base is null)
  ),
  add constraint daily_reset_whole_minute check (
    daily_reset_time < time '24:00' and extract(second from daily_reset_time) = 0
  );

create function public.check_reset_zone()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.daily_reset_tz is not null
     and not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.daily_reset_tz) then
    raise exception 'Unknown time zone' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_reset_zone() from public, anon, authenticated;

create trigger account_rules_check_reset_zone
  before insert or update of daily_reset_tz on public.account_rules
  for each row execute function public.check_reset_zone();

alter table public.account_rules drop constraint account_rules_pkey;
alter table public.account_rules add primary key (account_id, user_id);

revoke insert, update on table public.account_types, public.accounts, public.account_rules, public.prop_transactions from authenticated;

grant insert (user_id, name, is_backtest, sort) on table public.account_types to authenticated;
grant update (name, is_backtest, sort) on table public.account_types to authenticated;

grant insert (user_id, account_type_id, name, firm, stage, currency, initial_balance, base_balance, start_date, status, breakeven_r, enforce_news_lockout)
  on table public.accounts to authenticated;
grant update (account_type_id, name, firm, stage, currency, initial_balance, base_balance, start_date, status, breakeven_r, enforce_news_lockout)
  on table public.accounts to authenticated;

grant insert (
  account_id, user_id,
  daily_loss_pct, daily_loss_amount, daily_loss_basis, daily_reset_time, daily_reset_tz,
  max_loss_pct, max_loss_amount, max_loss_kind, max_loss_trailing_base,
  profit_target_pct, profit_target_amount, weekly_target_pct, weekly_target_amount, monthly_target_pct, monthly_target_amount,
  min_trading_days, payout_dates, source
) on table public.account_rules to authenticated;
grant update (
  daily_loss_pct, daily_loss_amount, daily_loss_basis, daily_reset_time, daily_reset_tz,
  max_loss_pct, max_loss_amount, max_loss_kind, max_loss_trailing_base,
  profit_target_pct, profit_target_amount, weekly_target_pct, weekly_target_amount, monthly_target_pct, monthly_target_amount,
  min_trading_days, payout_dates, source
) on table public.account_rules to authenticated;

grant insert (user_id, account_id, kind, amount, occurred_on, note) on table public.prop_transactions to authenticated;
grant update (kind, amount, occurred_on, note) on table public.prop_transactions to authenticated;

drop index public.accounts_user_name_key;
create unique index accounts_user_active_name_key on public.accounts (user_id, lower(name)) where status = 'active';
