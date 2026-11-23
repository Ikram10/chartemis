-- Checks for migrations 0004 to 0007 (accounts). One DO block: it creates two throwaway users, runs every
-- check, then ALWAYS raises an exception, so Postgres rolls everything back and nothing is kept.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/accounts_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.
-- Any other message, including one starting FAILED:, is a failure.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  a_type uuid;
  b_type uuid;
  a_account uuid;
  a_bare_account uuid;
  a_tx uuid;
  b_account uuid;
  b_tx uuid;
  n integer;
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');

  -- User A ------------------------------------------------------------------------------------
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  perform public.seed_account_types();
  perform public.seed_account_types();
  select count(*) into n from public.account_types;
  if n <> 5 then raise exception 'FAILED: seeding should give 5 types once, got %', n; end if;

  -- A renamed default must not come back.
  update public.account_types set name = 'Challenge' where name = 'Evaluation';
  perform public.seed_account_types();
  select count(*) into n from public.account_types;
  if n <> 5 then raise exception 'FAILED: a renamed default came back, % types', n; end if;

  select id into a_type from public.account_types where name = 'Funded';
  insert into public.accounts (account_type_id, name, currency, initial_balance, base_balance, start_date)
  values (a_type, 'Check account', 'USD', 100000, 125000, '2026-11-23')
  returning id into a_account;

  -- A second account with no rules row, so the attach check below tests ownership alone.
  insert into public.accounts (account_type_id, name, currency, initial_balance, base_balance, start_date)
  values (a_type, 'Check account 2', 'USD', 100000, 100000, '2026-11-23')
  returning id into a_bare_account;

  insert into public.account_rules (account_id, daily_loss_pct, daily_loss_basis, daily_reset_time, daily_reset_tz, max_loss_pct, max_loss_kind)
  values (a_account, 5, 'start_of_day_balance', '00:00', 'Europe/Prague', 10, 'static');

  insert into public.prop_transactions (account_id, kind, amount, occurred_on)
  values (a_account, 'fee', 540, '2026-11-23')
  returning id into a_tx;

  -- Bad data is refused.
  begin
    update public.account_rules set daily_loss_amount = 1000 where account_id = a_account;
    raise exception 'FAILED: a limit took both a percentage and an amount';
  exception when check_violation then null; end;

  begin
    update public.account_rules set daily_loss_basis = null where account_id = a_account;
    raise exception 'FAILED: a daily limit was saved with no basis';
  exception when check_violation then null; end;

  begin
    update public.account_rules set max_loss_kind = 'trailing' where account_id = a_account;
    raise exception 'FAILED: a trailing max loss was saved with nothing to trail';
  exception when check_violation then null; end;

  begin
    update public.accounts set breakeven_r = 1.5 where id = a_account;
    raise exception 'FAILED: breakeven above 1R was saved';
  exception when check_violation then null; end;

  begin
    update public.accounts set currency = 'JPY' where id = a_account;
    raise exception 'FAILED: an unknown currency was saved';
  exception when check_violation then null; end;

  begin
    update public.account_rules set max_loss_kind = null where account_id = a_account;
    raise exception 'FAILED: a max loss was saved with no kind';
  exception when check_violation then null; end;

  begin
    update public.account_rules set daily_reset_time = '24:00:00' where account_id = a_account;
    raise exception 'FAILED: a reset at 24:00 was saved';
  exception when check_violation then null; end;

  begin
    update public.account_rules set daily_reset_time = '07:30:15' where account_id = a_account;
    raise exception 'FAILED: a reset with seconds was saved';
  exception when check_violation then null; end;

  begin
    update public.account_rules set daily_reset_tz = 'Mars/Olympus' where account_id = a_account;
    raise exception 'FAILED: an unknown time zone was saved';
  exception when check_violation then null; end;

  begin
    update public.account_rules set daily_reset_tz = 'posix/Europe/Prague' where account_id = a_account;
    raise exception 'FAILED: zone posix/Europe/Prague was saved';
  exception when check_violation then null; end;

  begin
    update public.account_rules set daily_reset_tz = 'right/Europe/Prague' where account_id = a_account;
    raise exception 'FAILED: zone right/Europe/Prague was saved';
  exception when check_violation then null; end;

  begin
    update public.account_rules set daily_reset_tz = 'Factory' where account_id = a_account;
    raise exception 'FAILED: zone Factory was saved';
  exception when check_violation then null; end;

  update public.account_rules set daily_reset_tz = 'America/New_York' where account_id = a_account;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAILED: a real time zone was refused'; end if;

  begin
    update public.accounts set base_balance = 'NaN' where id = a_account;
    raise exception 'FAILED: NaN was saved as a base balance';
  exception when check_violation then null; end;

  begin
    update public.accounts set initial_balance = 'NaN' where id = a_account;
    raise exception 'FAILED: NaN was saved as an initial balance';
  exception when check_violation then null; end;

  begin
    update public.account_rules set daily_loss_pct = null, daily_loss_amount = 'NaN' where account_id = a_account;
    raise exception 'FAILED: NaN was saved as a daily limit';
  exception when check_violation then null; end;

  begin
    update public.account_rules set profit_target_amount = 'NaN' where account_id = a_account;
    raise exception 'FAILED: NaN was saved as a target';
  exception when check_violation then null; end;

  begin
    update public.prop_transactions set amount = 'NaN' where id = a_tx;
    raise exception 'FAILED: NaN was saved as a transaction';
  exception when check_violation then null; end;

  -- Identity columns can't be rewritten.
  begin
    update public.accounts set id = gen_random_uuid() where id = a_bare_account;
    raise exception 'FAILED: an account id was rewritten';
  exception when insufficient_privilege then null; end;

  begin
    update public.accounts set created_at = now() - interval '1 year' where id = a_bare_account;
    raise exception 'FAILED: created_at was backdated';
  exception when insufficient_privilege then null; end;

  begin
    insert into public.prop_transactions (id, account_id, kind, amount, occurred_on) values (gen_random_uuid(), a_account, 'fee', 1, '2026-11-23');
    raise exception 'FAILED: a client chose a row id';
  exception when insufficient_privilege then null; end;

  -- Names are unique among active accounts only (Q84).
  begin
    insert into public.accounts (account_type_id, name, currency, initial_balance, base_balance, start_date) values (a_type, 'CHECK ACCOUNT 2', 'USD', 1000, 1000, '2026-11-23');
    raise exception 'FAILED: two active accounts shared a name';
  exception when unique_violation then null; end;

  update public.accounts set status = 'archived' where id = a_bare_account;
  insert into public.accounts (account_type_id, name, currency, initial_balance, base_balance, start_date)
  values (a_type, 'Check account 2', 'USD', 1000, 1000, '2026-11-23');
  begin
    update public.accounts set status = 'active' where id = a_bare_account;
    raise exception 'FAILED: restoring made two active accounts share a name';
  exception when unique_violation then null; end;

  -- Accounts are archived, never deleted.
  begin
    delete from public.accounts where id = a_account;
    raise exception 'FAILED: an account was deleted';
  exception when insufficient_privilege then null; end;

  -- User B ------------------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);

  select count(*) into n from public.accounts;
  if n <> 0 then raise exception 'FAILED: B read A''s accounts'; end if;
  select count(*) into n from public.account_rules;
  if n <> 0 then raise exception 'FAILED: B read A''s rules'; end if;
  select count(*) into n from public.prop_transactions;
  if n <> 0 then raise exception 'FAILED: B read A''s transactions'; end if;
  select count(*) into n from public.account_types;
  if n <> 0 then raise exception 'FAILED: B read A''s types'; end if;

  update public.accounts set name = 'Taken' where id = a_account;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: B changed A''s account'; end if;

  update public.account_rules set daily_loss_pct = 99 where account_id = a_account;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: B changed A''s rules'; end if;

  update public.prop_transactions set amount = 1 where id = a_tx;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: B changed A''s transaction'; end if;

  delete from public.prop_transactions where id = a_tx;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: B deleted A''s transaction'; end if;

  begin
    insert into public.accounts (user_id, account_type_id, name, currency, initial_balance, base_balance, start_date)
    values (a, a_type, 'Planted', 'USD', 1000, 1000, '2026-11-23');
    raise exception 'FAILED: B created an account for A';
  exception when insufficient_privilege then null; end;

  perform public.seed_account_types();
  select id into b_type from public.account_types where name = 'Demo';

  -- B can't use A's type on B's own account.
  begin
    insert into public.accounts (account_type_id, name, currency, initial_balance, base_balance, start_date)
    values (a_type, 'Borrowed type', 'USD', 1000, 1000, '2026-11-23');
    raise exception 'FAILED: B used A''s account type';
  exception when foreign_key_violation then null; end;

  -- B can't attach rows to A's account.
  begin
    insert into public.account_rules (account_id, min_trading_days) values (a_bare_account, 1);
    raise exception 'FAILED: B added rules to A''s account';
  exception when foreign_key_violation then null; end;

  begin
    insert into public.account_rules (account_id, min_trading_days) values (a_account, 1);
    raise exception 'FAILED: B got a different answer for an account that has rules';
  exception when foreign_key_violation then null; end;

  begin
    insert into public.prop_transactions (account_id, kind, amount, occurred_on) values (a_account, 'payout', 1, '2026-11-23');
    raise exception 'FAILED: B added a transaction to A''s account';
  exception when foreign_key_violation then null; end;

  -- B can't move its own row onto A.
  insert into public.accounts (account_type_id, name, currency, initial_balance, base_balance, start_date)
  values (b_type, 'B account', 'GBP', 5000, 5000, '2026-11-23')
  returning id into b_account;
  insert into public.account_rules (account_id, min_trading_days) values (b_account, 1);
  insert into public.prop_transactions (account_id, kind, amount, occurred_on)
  values (b_account, 'fee', 10, '2026-11-23')
  returning id into b_tx;

  begin
    update public.account_rules set account_id = a_bare_account where account_id = b_account;
    raise exception 'FAILED: B moved its rules onto A''s account';
  exception when insufficient_privilege then null; end;

  begin
    update public.prop_transactions set account_id = a_account where id = b_tx;
    raise exception 'FAILED: B moved its transaction onto A''s account';
  exception when insufficient_privilege then null; end;
  begin
    update public.accounts set user_id = a where name = 'B account';
    raise exception 'FAILED: B moved an account to A';
  exception when insufficient_privilege then null; end;

  -- Signed out ---------------------------------------------------------------------------------
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);

  begin
    select count(*) into n from public.accounts;
    raise exception 'FAILED: anon read accounts';
  exception when insufficient_privilege then null; end;

  begin
    perform public.seed_account_types();
    raise exception 'FAILED: anon ran the seed';
  exception when insufficient_privilege then null; end;

  -- The whole user can still be removed, cascading through the no-action foreign keys.
  perform set_config('role', 'postgres', true);
  delete from auth.users where id in (a, b);
  select count(*) into n from public.accounts where user_id in (a, b);
  if n <> 0 then raise exception 'FAILED: accounts survived their user'; end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
