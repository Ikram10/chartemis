-- 0004: trading accounts (docs/phases/phase-2.md, master-plan §4).
--
-- A firm's limits are account data entered by the user, never trading rules. The user's own risk
-- rules stay in docs/trading/risk_management.md and core RULES, so they are not stored here and no
-- account can loosen them.
--
-- Every table has user_id and row-level security. Composite foreign keys on (id, user_id) stop a
-- row from pointing at another user's account or type. Nothing is exposed by default in this
-- project, so each table grants only what the app uses. Accounts are archived, never deleted.
-- The no-action foreign keys still let a whole user be removed, because they are checked after the
-- cascade from auth.users has finished.

create table public.account_types (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 60),
  is_backtest boolean not null default false,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create unique index account_types_user_name_key on public.account_types (user_id, lower(name));

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_type_id uuid not null,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  firm text not null default '' check (char_length(firm) <= 80),
  stage text not null default '' check (char_length(stage) <= 80),
  currency text not null check (currency in ('USD', 'GBP', 'EUR')),
  initial_balance numeric(14, 2) not null check (initial_balance > 0),
  -- The balance every % firm limit is a % of. A scaling plan raises it; initial_balance stays.
  base_balance numeric(14, 2) not null check (base_balance > 0),
  start_date date not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  breakeven_r numeric(4, 3) not null default 0.1 check (breakeven_r between 0 and 1),
  -- A firm's news restriction warning only. The user's own news rules apply to every account.
  enforce_news_lockout boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_type_id, user_id) references public.account_types (id, user_id) on delete no action
);

create unique index accounts_user_name_key on public.accounts (user_id, lower(name));
create index accounts_type_idx on public.accounts (account_type_id, user_id);

-- One row per account. Every limit is optional: a % of base_balance or a fixed amount, never both.
create table public.account_rules (
  account_id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,

  daily_loss_pct numeric(5, 2) check (daily_loss_pct > 0 and daily_loss_pct <= 100),
  daily_loss_amount numeric(14, 2) check (daily_loss_amount > 0),
  daily_loss_basis text check (
    daily_loss_basis in ('start_of_day_balance', 'start_of_day_equity', 'higher_of_balance_or_equity', 'trailing_equity')
  ),
  daily_reset_time time(0),
  daily_reset_tz text check (char_length(daily_reset_tz) between 1 and 64),

  max_loss_pct numeric(5, 2) check (max_loss_pct > 0 and max_loss_pct <= 100),
  max_loss_amount numeric(14, 2) check (max_loss_amount > 0),
  max_loss_kind text check (max_loss_kind in ('static', 'trailing')),
  max_loss_trailing_base text check (max_loss_trailing_base in ('highest_balance', 'highest_equity')),

  profit_target_pct numeric(5, 2) check (profit_target_pct > 0 and profit_target_pct <= 100),
  profit_target_amount numeric(14, 2) check (profit_target_amount > 0),
  weekly_target_pct numeric(5, 2) check (weekly_target_pct > 0 and weekly_target_pct <= 100),
  weekly_target_amount numeric(14, 2) check (weekly_target_amount > 0),
  monthly_target_pct numeric(5, 2) check (monthly_target_pct > 0 and monthly_target_pct <= 100),
  monthly_target_amount numeric(14, 2) check (monthly_target_amount > 0),

  min_trading_days integer check (min_trading_days >= 0),
  payout_dates text check (char_length(payout_dates) <= 200),
  source text check (char_length(source) <= 200),

  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade,

  constraint daily_loss_one_form check (num_nonnulls(daily_loss_pct, daily_loss_amount) <= 1),
  constraint max_loss_one_form check (num_nonnulls(max_loss_pct, max_loss_amount) <= 1),
  constraint profit_target_one_form check (num_nonnulls(profit_target_pct, profit_target_amount) <= 1),
  constraint weekly_target_one_form check (num_nonnulls(weekly_target_pct, weekly_target_amount) <= 1),
  constraint monthly_target_one_form check (num_nonnulls(monthly_target_pct, monthly_target_amount) <= 1),
  -- A daily limit needs its basis and reset; with no limit, they stay empty.
  constraint daily_loss_complete check (
    (num_nonnulls(daily_loss_pct, daily_loss_amount) = 1 and num_nulls(daily_loss_basis, daily_reset_time, daily_reset_tz) = 0)
    or (num_nonnulls(daily_loss_pct, daily_loss_amount) = 0 and num_nonnulls(daily_loss_basis, daily_reset_time, daily_reset_tz) = 0)
  ),
  -- A max loss needs its kind, and only a trailing one has something to trail.
  constraint max_loss_complete check (
    (num_nonnulls(max_loss_pct, max_loss_amount) = 1 and max_loss_kind = 'static' and max_loss_trailing_base is null)
    or (num_nonnulls(max_loss_pct, max_loss_amount) = 1 and max_loss_kind = 'trailing' and max_loss_trailing_base is not null)
    or (num_nonnulls(max_loss_pct, max_loss_amount) = 0 and max_loss_kind is null and max_loss_trailing_base is null)
  )
);

-- Fees, resets and payouts, entered by hand. Recorded only: they do not change balances (Q81).
create table public.prop_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  kind text not null check (kind in ('fee', 'reset', 'payout')),
  amount numeric(14, 2) not null check (amount > 0),
  occurred_on date not null,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete no action
);

create index prop_transactions_account_idx on public.prop_transactions (account_id, user_id, occurred_on desc);

alter table public.account_types enable row level security;
alter table public.accounts enable row level security;
alter table public.account_rules enable row level security;
alter table public.prop_transactions enable row level security;

revoke all on table public.account_types, public.accounts, public.account_rules, public.prop_transactions from anon, authenticated;
grant select, insert, update on table public.account_types, public.accounts, public.account_rules to authenticated;
grant select, insert, update, delete on table public.prop_transactions to authenticated;

create policy "Users read their own account types" on public.account_types for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their own account types" on public.account_types for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their own account types" on public.account_types for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Users read their own accounts" on public.accounts for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their own accounts" on public.accounts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their own accounts" on public.accounts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Users read their own account rules" on public.account_rules for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their own account rules" on public.account_rules for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their own account rules" on public.account_rules for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Users read their own prop transactions" on public.prop_transactions for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their own prop transactions" on public.prop_transactions for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their own prop transactions" on public.prop_transactions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users remove their own prop transactions" on public.prop_transactions for delete to authenticated using (user_id = (select auth.uid()));

-- Adds the five default types the first time a user has none (Q14). Safe to call on every load:
-- once any type exists it does nothing, so a renamed default never comes back. Runs as the caller,
-- so row-level security applies.
create function public.seed_account_types()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  if exists (select 1 from public.account_types t where t.user_id = me) then
    return;
  end if;

  insert into public.account_types (user_id, name, is_backtest, sort)
  values
    (me, 'Evaluation', false, 1),
    (me, 'Funded', false, 2),
    (me, 'Personal', false, 3),
    (me, 'Demo', false, 4),
    (me, 'Backtest', true, 5)
  on conflict (user_id, lower(name)) do nothing;
end;
$$;

revoke execute on function public.seed_account_types() from public, anon;
grant execute on function public.seed_account_types() to authenticated;
