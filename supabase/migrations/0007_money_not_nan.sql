-- 0007: money columns can't hold NaN.
--
-- Postgres sorts NaN above every number, so `check (amount > 0)` lets it through, and a numeric
-- column can store it. Core treats it as invalid input (rules audit, 23 Nov 2026). The % and
-- breakeven columns already refuse it, because their upper bound fails for NaN.

alter table public.accounts
  add constraint accounts_initial_balance_not_nan check (initial_balance <> 'NaN'),
  add constraint accounts_base_balance_not_nan check (base_balance <> 'NaN');

alter table public.account_rules
  add constraint daily_loss_amount_not_nan check (daily_loss_amount <> 'NaN'),
  add constraint max_loss_amount_not_nan check (max_loss_amount <> 'NaN'),
  add constraint profit_target_amount_not_nan check (profit_target_amount <> 'NaN'),
  add constraint weekly_target_amount_not_nan check (weekly_target_amount <> 'NaN'),
  add constraint monthly_target_amount_not_nan check (monthly_target_amount <> 'NaN');

alter table public.prop_transactions
  add constraint prop_transactions_amount_not_nan check (amount <> 'NaN');
