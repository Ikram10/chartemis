-- 0017: account blueprints, type categories and Promote (Phase 3R-ii-b-3, docs/phases/phase-3r.md).
--
-- - account_types.category: what kind of account a type is (prop_challenge, prop_funded, personal,
--   demo, backtest, custom), so a blueprint can pick your type. Existing types are backfilled from
--   their name and backtest flag (core categoryOfType): any backtest type stays backtest; a renamed
--   seeded type is custom.
-- - accounts.promoted_from_id: the account this one was promoted from (D2). Set only by
--   promote_account.
-- - account_blueprints: a starting point saved from an account (Q-A): its category, firm, currency,
--   size, breakeven band and firm limits; never its name, dates, payout dates or source. Limits are
--   stored in the shape of an account_rules row, which is what save_account takes.
--   The system blueprints are core constants (SYSTEM_BLUEPRINTS), not rows.
--
-- Writes to blueprints and Promote go through `security definer` functions with their own caller
-- check, as in 0015 and 0016; the blueprints table is select-only. Account money and limits are
-- still written only by save_account and its account_rules checks.

-- 1. Type categories --------------------------------------------------------------------------

alter table public.account_types
  add column category text not null default 'custom'
    check (category in ('prop_challenge', 'prop_funded', 'personal', 'demo', 'backtest', 'custom'));

-- Names are trimmed of all white space, as JS trim() in core categoryOfType.
update public.account_types set category = case
  when is_backtest then 'backtest'
  else case lower(pg_catalog.regexp_replace(name, '^[\s\u00a0\ufeff\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+|[\s\u00a0\ufeff\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+$', '', 'g'))
    when 'evaluation' then 'prop_challenge'
    when 'funded' then 'prop_funded'
    when 'personal' then 'personal'
    when 'demo' then 'demo'
    else 'custom'
  end
end;

-- A backtest type is always the backtest category, so backtests never mix with live (Phase 6).
alter table public.account_types
  add constraint account_types_backtest_category check ((category = 'backtest') = is_backtest);

-- New types you add are custom (or backtest); users may not set the category themselves.
create or replace function public.account_types_category()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Only seed_account_types (security definer, so not a signed-in role) sets a category itself.
  if tg_op = 'INSERT' and current_user in ('authenticated', 'anon') then
    new.category := case when new.is_backtest then 'backtest' else 'custom' end;
  elsif tg_op = 'UPDATE' and new.is_backtest is distinct from old.is_backtest then
    new.category := case when new.is_backtest then 'backtest' else 'custom' end;
  end if;
  return new;
end;
$$;
revoke execute on function public.account_types_category() from public, anon, authenticated;
create trigger account_types_category before insert or update of is_backtest on public.account_types
  for each row execute function public.account_types_category();

-- The defaults (Q14), now with their categories. Same names and order as 0004. Definer, because
-- users can't write the category column; it checks the caller and writes only the caller's rows.
create or replace function public.seed_account_types()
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
  -- Two first visits at once (two tabs, a layout and its page) seed once.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_types:' || me::text, 0));
  if exists (select 1 from public.account_types where user_id = me) then
    return;
  end if;
  insert into public.account_types (user_id, name, is_backtest, sort, category) values
    (me, 'Evaluation', false, 1, 'prop_challenge'),
    (me, 'Funded', false, 2, 'prop_funded'),
    (me, 'Personal', false, 3, 'personal'),
    (me, 'Demo', false, 4, 'demo'),
    (me, 'Backtest', true, 5, 'backtest')
  on conflict (user_id, lower(name)) do nothing;
end;
$$;

-- 2. Promoted from -----------------------------------------------------------------------------

alter table public.accounts add column promoted_from_id uuid;
alter table public.accounts
  add constraint accounts_promoted_from_fk foreign key (promoted_from_id, user_id) references public.accounts (id, user_id) on delete no action;
-- An account is promoted once: restoring it and promoting it again is refused.
create unique index accounts_promoted_from_idx on public.accounts (promoted_from_id) where promoted_from_id is not null;
alter table public.accounts add constraint accounts_promoted_from_self check (promoted_from_id is distinct from id);

-- 3. Blueprints --------------------------------------------------------------------------------

create table public.account_blueprints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80 and name !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  category text not null check (category in ('prop_challenge', 'prop_funded', 'personal', 'demo', 'backtest', 'custom')),
  firm text not null default '' check (char_length(firm) <= 80 and firm !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  currency text not null check (currency in ('USD', 'GBP', 'EUR')),
  size numeric(14, 2) not null check (size > 0 and size <> 'NaN'),
  breakeven_r numeric(4, 3) not null default 0.1 check (breakeven_r between 0 and 1),
  -- The firm's limits, in the shape of an account_rules row (no payout dates or source).
  rules jsonb not null default '{}' check (pg_catalog.jsonb_typeof(rules) = 'object'),
  from_account_id uuid,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (from_account_id, user_id) references public.accounts (id, user_id) on delete no action
);
create unique index account_blueprints_user_name on public.account_blueprints (user_id, lower(name));
create index account_blueprints_from_idx on public.account_blueprints (from_account_id) where from_account_id is not null;

alter table public.account_blueprints enable row level security;
revoke all on table public.account_blueprints from anon, authenticated;
grant select on table public.account_blueprints to authenticated;
create policy "Users read their own blueprints" on public.account_blueprints for select to authenticated using (user_id = (select auth.uid()));

-- One limit, in core blueprintProblems' (the account form's) words; null when fine. A loss limit
-- in money can't be more than the size, which becomes the account's base balance.
create function public.blueprint_limit_problem(p_label text, p_pct jsonb, p_amount jsonb, p_size numeric, p_loss boolean)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v numeric;
begin
  if pg_catalog.jsonb_typeof(p_pct) = 'number' then
    v := (p_pct #>> '{}')::numeric;
    if not (v > 0) then return p_label || ' must be more than 0.'; end if;
    if v > 100 then return p_label || ' can''t be more than 100%.'; end if;
    if v <> round(v, 2) then return p_label || ' can have at most 2 decimal places.'; end if;
  elsif pg_catalog.jsonb_typeof(p_amount) = 'number' then
    v := (p_amount #>> '{}')::numeric;
    if not (v > 0) then return p_label || ' must be more than 0.'; end if;
    if v > 999999999999.99 then return p_label || ' is too large.'; end if;
    if v <> round(v, 2) then return p_label || ' can have at most 2 decimal places.'; end if;
    if p_loss and p_size is not null and v > p_size then return p_label || ' can''t be more than the base balance.'; end if;
  end if;
  return null;
end;
$$;
revoke execute on function public.blueprint_limit_problem(text, jsonb, jsonb, numeric, boolean) from public, anon, authenticated;

-- What makes a blueprint's limits unusable, as account_rules would refuse them; null when fine.
-- The first problem core blueprintProblems gives, in the same words (lab/blueprint-sql.test.ts).
create function public.blueprint_rules_problem(p jsonb, p_size numeric)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  k text;
  allowed text[] := array[
    'daily_loss_pct', 'daily_loss_amount', 'daily_loss_basis', 'daily_reset_time', 'daily_reset_tz',
    'max_loss_pct', 'max_loss_amount', 'max_loss_kind', 'max_loss_trailing_base',
    'profit_target_pct', 'profit_target_amount', 'weekly_target_pct', 'weekly_target_amount',
    'monthly_target_pct', 'monthly_target_amount', 'min_trading_days'
  ];
  number_keys text[] := array['daily_loss_pct', 'daily_loss_amount', 'max_loss_pct', 'max_loss_amount', 'profit_target_pct',
    'profit_target_amount', 'weekly_target_pct', 'weekly_target_amount', 'monthly_target_pct', 'monthly_target_amount', 'min_trading_days'];
  text_keys text[] := array['daily_loss_basis', 'daily_reset_time', 'daily_reset_tz', 'max_loss_kind', 'max_loss_trailing_base'];
  pairs text[] := array['daily_loss', 'max_loss', 'profit_target', 'weekly_target', 'monthly_target'];
  problem text;
  v numeric;
  tz text;
  kind text;
  base text;
begin
  if pg_catalog.jsonb_typeof(p) is distinct from 'object' then return 'Blueprint rules must be an object.'; end if;
  for k in select pg_catalog.jsonb_object_keys(p) loop
    if not (k = any (allowed)) then return 'Unknown blueprint rule.'; end if;
  end loop;
  foreach k in array number_keys loop
    if coalesce(pg_catalog.jsonb_typeof(p -> k), 'null') not in ('number', 'null') then return 'A blueprint limit must be a number.'; end if;
  end loop;
  foreach k in array text_keys loop
    if coalesce(pg_catalog.jsonb_typeof(p -> k), 'null') not in ('string', 'null') then return 'A blueprint setting must be text.'; end if;
  end loop;
  foreach k in array pairs loop
    if pg_catalog.jsonb_typeof(p -> (k || '_pct')) = 'number' and pg_catalog.jsonb_typeof(p -> (k || '_amount')) = 'number' then
      return 'A limit is a % or an amount, not both.';
    end if;
  end loop;
  -- A daily limit needs its basis, reset time and zone; without one, they stay empty (account_rules).
  if coalesce(p ->> 'daily_loss_pct', p ->> 'daily_loss_amount') is not null then
    problem := public.blueprint_limit_problem('Daily loss', p -> 'daily_loss_pct', p -> 'daily_loss_amount', p_size, true);
    if problem is not null then return problem; end if;
    if coalesce(p ->> 'daily_loss_basis', '') not in ('start_of_day_balance', 'start_of_day_equity', 'higher_of_balance_or_equity', 'trailing_equity') then return 'Daily loss: unknown basis.'; end if;
    if coalesce(p ->> 'daily_reset_time', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:00)?$' then return 'Enter a reset time.'; end if;
    tz := p ->> 'daily_reset_tz';
    if tz is null or tz !~ '^(UTC|(Africa|America|Antarctica|Asia|Atlantic|Australia|Europe|Indian|Pacific)/[A-Za-z0-9_+-]+(/[A-Za-z0-9_+-]+)*)$'
      or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = tz) then
      return 'Choose a time zone.';
    end if;
  elsif coalesce(p ->> 'daily_loss_basis', p ->> 'daily_reset_time', p ->> 'daily_reset_tz') is not null then
    return 'Daily loss: a basis or reset without a limit.';
  end if;
  if coalesce(p ->> 'max_loss_pct', p ->> 'max_loss_amount') is not null then
    problem := public.blueprint_limit_problem('Max loss', p -> 'max_loss_pct', p -> 'max_loss_amount', p_size, true);
    if problem is not null then return problem; end if;
    kind := p ->> 'max_loss_kind';
    base := p ->> 'max_loss_trailing_base';
    if coalesce(kind, '') not in ('static', 'trailing') then return 'Max loss: unknown kind.'; end if;
    if kind = 'trailing' and base is null then return 'A trailing max loss needs what it trails: highest balance or highest equity.'; end if;
    if kind = 'static' and base is not null then return 'A static max loss doesn''t trail.'; end if;
    if base is not null and base not in ('highest_balance', 'highest_equity') then return 'Max loss: unknown trailing base.'; end if;
  elsif coalesce(p ->> 'max_loss_kind', p ->> 'max_loss_trailing_base') is not null then
    return 'Max loss: a kind without a limit.';
  end if;
  problem := coalesce(
    public.blueprint_limit_problem('Profit target', p -> 'profit_target_pct', p -> 'profit_target_amount', p_size, false),
    public.blueprint_limit_problem('Weekly target', p -> 'weekly_target_pct', p -> 'weekly_target_amount', p_size, false),
    public.blueprint_limit_problem('Monthly target', p -> 'monthly_target_pct', p -> 'monthly_target_amount', p_size, false));
  if problem is not null then return problem; end if;
  v := (p ->> 'min_trading_days')::numeric;
  if v is not null and not (v = trunc(v) and v >= 1 and v <= 2147483647) then return 'Minimum trading days must be a whole number, 1 or more.'; end if;
  return null;
end;
$$;
revoke execute on function public.blueprint_rules_problem(jsonb, numeric) from public, anon, authenticated;

-- Save a blueprint. Idempotent on p_id (a second click, or two tabs, saves one). Returns its id.
create function public.save_blueprint(p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  problem text;
  v_from uuid;
  v_name text;
  v_size numeric;
  v_be numeric;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or pg_catalog.jsonb_typeof(p) is distinct from 'object'
    or exists (select 1 from pg_catalog.jsonb_object_keys(p) k where k <> all (array['name', 'category', 'firm', 'currency', 'size', 'breakeven_r', 'rules', 'from_account_id']))
    or pg_catalog.jsonb_typeof(p -> 'name') is distinct from 'string'
    or pg_catalog.jsonb_typeof(p -> 'size') is distinct from 'number'
    or pg_catalog.jsonb_typeof(p -> 'breakeven_r') is distinct from 'number'
    or coalesce(pg_catalog.jsonb_typeof(p -> 'from_account_id'), 'null') not in ('string', 'null') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('blueprints:' || me::text, 0));
  if exists (select 1 from public.account_blueprints where id = p_id and user_id = me) then
    return p_id;
  end if;
  if exists (select 1 from public.account_blueprints where id = p_id) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  -- Each field in plain words (the server builds the payload, but the function can be called directly).
  v_name := pg_catalog.btrim(p ->> 'name');
  if char_length(v_name) not between 1 and 80 or v_name ~ '[\r\n\v\f\u0085\u2028\u2029]' then
    raise exception 'Give the blueprint a name of up to 80 characters, on one line.' using errcode = '23514';
  end if;
  if coalesce(p ->> 'category', '') not in ('prop_challenge', 'prop_funded', 'personal', 'demo', 'backtest', 'custom') then
    raise exception 'Unknown account category.' using errcode = '23514';
  end if;
  if coalesce(p ->> 'currency', '') not in ('USD', 'GBP', 'EUR') then
    raise exception 'Choose a currency: USD, GBP or EUR.' using errcode = '23514';
  end if;
  if coalesce(pg_catalog.jsonb_typeof(p -> 'firm'), 'null') not in ('string', 'null')
    or char_length(coalesce(p ->> 'firm', '')) > 80 or coalesce(p ->> 'firm', '') ~ '[\r\n\v\f\u0085\u2028\u2029]' then
    raise exception 'A firm name is up to 80 characters, on one line.' using errcode = '23514';
  end if;
  v_size := (p ->> 'size')::numeric;
  if not (v_size > 0 and v_size <= 999999999999.99 and v_size = round(v_size, 2)) then
    raise exception 'The size must be more than 0, with at most 2 decimal places.' using errcode = '23514';
  end if;
  v_be := (p ->> 'breakeven_r')::numeric;
  if not (v_be between 0 and 1 and v_be = round(v_be, 3)) then
    raise exception 'Breakeven must be between 0 and 1R, with at most 3 decimals.' using errcode = '23514';
  end if;
  if p ->> 'from_account_id' is not null and p ->> 'from_account_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if (select count(*) from public.account_blueprints where user_id = me) >= 200 then
    raise exception 'You can keep up to 200 blueprints. Delete one first.' using errcode = '23514';
  end if;
  problem := public.blueprint_rules_problem(coalesce(p -> 'rules', '{}'::jsonb), v_size);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  if exists (select 1 from public.account_blueprints where user_id = me and lower(name) = lower(v_name)) then
    raise exception 'You already have a blueprint with this name.' using errcode = '23514';
  end if;
  v_from := (p ->> 'from_account_id')::uuid;
  if v_from is not null and not exists (select 1 from public.accounts where id = v_from and user_id = me) then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;
  insert into public.account_blueprints (id, user_id, name, category, firm, currency, size, breakeven_r, rules, from_account_id)
  values (p_id, me, v_name, p ->> 'category', btrim(coalesce(p ->> 'firm', '')), p ->> 'currency',
          v_size, v_be, coalesce(p -> 'rules', '{}'::jsonb), v_from);
  return p_id;
end;
$$;

create function public.rename_blueprint(p_id uuid, p_name text)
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
  if char_length(pg_catalog.btrim(coalesce(p_name, ''))) not between 1 and 80 or p_name ~ '[\r\n\v\f\u0085\u2028\u2029]' then
    raise exception 'Give the blueprint a name of up to 80 characters, on one line.' using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('blueprints:' || me::text, 0));
  if exists (select 1 from public.account_blueprints where user_id = me and id <> p_id and lower(name) = lower(btrim(p_name))) then
    raise exception 'You already have a blueprint with this name.' using errcode = '23514';
  end if;
  update public.account_blueprints set name = btrim(p_name) where id = p_id and user_id = me;
  if not found then
    raise exception 'Blueprint not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Only the blueprint goes: accounts made from it keep their rules.
create function public.delete_blueprint(p_id uuid)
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
  delete from public.account_blueprints where id = p_id and user_id = me;
end;
$$;

-- 4. Promote (D2) ------------------------------------------------------------------------------

-- Creates the next account and archives the old one in one step. The new account is written by
-- save_account (its own checks and account_rules), then linked to the old one. The old account
-- is archived first, so the new one may reuse its name (names are unique among active accounts).
-- Prop accounts only (prop_challenge or prop_funded), never into a backtest type. A retry after it
-- worked (a double submit) returns the account it made.
-- Note: save_account is security invoker, but called from here it runs with this function's owner
-- rights, so every write in save_account must keep `user_id = me` and the composite foreign keys.
create function public.promote_account(p_from uuid, p_account jsonb, p_rules jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_status text;
  v_currency text;
  v_category text;
  v_next_backtest boolean;
  saved uuid;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('accounts:' || me::text, 0));
  select a.status, a.currency, t.category into v_status, v_currency, v_category
    from public.accounts a join public.account_types t on t.id = a.account_type_id and t.user_id = a.user_id
    where a.id = p_from and a.user_id = me for update of a;
  if v_status is null then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;
  select id into saved from public.accounts where promoted_from_id = p_from and user_id = me;
  if saved is not null then
    return saved;
  end if;
  if v_category not in ('prop_challenge', 'prop_funded') then
    raise exception 'Only prop accounts can be promoted.' using errcode = '23514';
  end if;
  if v_status <> 'active' then
    raise exception 'This account is archived, so it can''t be promoted.' using errcode = '23514';
  end if;
  -- The currency is set once (Q90) and carries over to the next stage.
  if p_account ->> 'currency' is distinct from v_currency then
    raise exception 'The next stage keeps the account''s currency.' using errcode = '23514';
  end if;
  select is_backtest into v_next_backtest from public.account_types
    where id = (p_account ->> 'account_type_id')::uuid and user_id = me;
  if v_next_backtest then
    raise exception 'A prop account can''t become a backtest account.' using errcode = '23514';
  end if;
  update public.accounts set status = 'archived' where id = p_from and user_id = me;
  saved := public.save_account(p_account, p_rules, null);
  update public.accounts set promoted_from_id = p_from where id = saved and user_id = me;
  return saved;
end;
$$;

revoke execute on function
  public.save_blueprint(uuid, jsonb),
  public.rename_blueprint(uuid, text),
  public.delete_blueprint(uuid),
  public.promote_account(uuid, jsonb, jsonb)
from public, anon;
grant execute on function
  public.save_blueprint(uuid, jsonb),
  public.rename_blueprint(uuid, text),
  public.delete_blueprint(uuid),
  public.promote_account(uuid, jsonb, jsonb)
to authenticated;
