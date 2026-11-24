-- Checks for migrations 0004 to 0011 (accounts). One DO block: it creates two throwaway users, runs every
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
  saved uuid;
  r_status text;
  r_breakeven numeric;
  r_pct numeric;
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

  -- Q90: currency is set once.
  begin
    update public.accounts set currency = 'GBP' where id = a_account;
    raise exception 'FAILED: a saved account changed currency';
  exception when insufficient_privilege then null; end;

  begin
    insert into public.accounts (account_type_id, name, currency, initial_balance, base_balance, start_date)
    values (a_type, 'Bad currency', 'JPY', 1000, 1000, '2026-11-23');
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

  -- save_account: one transaction, and never an id or owner from the payload.
  saved := public.save_account(
    jsonb_build_object('id', gen_random_uuid(), 'user_id', b, 'account_type_id', a_type, 'name', 'Saved account', 'currency', 'EUR',
      'initial_balance', 100000, 'base_balance', 125000, 'start_date', '2026-11-23', 'breakeven_r', 0.2, 'enforce_news_lockout', true),
    jsonb_build_object('account_id', a_account, 'user_id', b, 'daily_loss_pct', 5, 'daily_loss_basis', 'trailing_equity', 'daily_reset_time', '17:00', 'daily_reset_tz', 'America/New_York')
  );
  select count(*) into n from public.accounts where id = saved and user_id = a and base_balance = 125000 and enforce_news_lockout;
  if n <> 1 then raise exception 'FAILED: save_account did not create the account for its caller'; end if;
  select count(*) into n from public.account_rules where account_id = saved and user_id = a and daily_loss_pct = 5;
  if n <> 1 then raise exception 'FAILED: save_account did not create the rules row'; end if;

  -- A form save changes neither status, breakeven nor currency, and replaces the rules.
  update public.accounts set breakeven_r = 0.3 where id = saved;
  perform public.save_account(
    jsonb_build_object('account_type_id', a_type, 'name', 'Saved account', 'currency', 'GBP', 'status', 'archived', 'breakeven_r', 0.9,
      'initial_balance', 100000, 'base_balance', 100000, 'start_date', '2026-11-23'),
    jsonb_build_object('max_loss_pct', 10, 'max_loss_kind', 'static'),
    saved
  );
  select status, breakeven_r into r_status, r_breakeven from public.accounts where id = saved;
  if r_status <> 'active' or r_breakeven <> 0.3 then raise exception 'FAILED: a form save changed status or breakeven'; end if;
  select count(*) into n from public.accounts where id = saved and currency = 'EUR';
  if n <> 1 then raise exception 'FAILED: a form save changed the currency'; end if;
  select daily_loss_pct into r_pct from public.account_rules where account_id = saved;
  if r_pct is not null then raise exception 'FAILED: a turned-off limit stayed saved'; end if;

  -- save_breakevens is all or nothing.
  begin
    perform public.save_breakevens(jsonb_build_array(
      jsonb_build_object('id', saved, 'breakeven_r', 0.5),
      jsonb_build_object('id', gen_random_uuid(), 'breakeven_r', 0.5)
    ));
    raise exception 'FAILED: a breakeven save with an unknown account succeeded';
  exception when no_data_found then null; end;
  select breakeven_r into r_breakeven from public.accounts where id = saved;
  if r_breakeven <> 0.3 then raise exception 'FAILED: a failed breakeven save kept part of its changes'; end if;
  perform public.save_breakevens(jsonb_build_array(jsonb_build_object('id', saved, 'breakeven_r', 0.25)));
  select breakeven_r into r_breakeven from public.accounts where id = saved;
  if r_breakeven <> 0.25 then raise exception 'FAILED: save_breakevens did not save'; end if;

  -- Q89: an archived account can be renamed and restored, and nothing else.
  update public.accounts set status = 'archived' where id = saved;
  update public.accounts set name = 'Saved account renamed' where id = saved;
  begin
    update public.accounts set base_balance = 1 where id = saved;
    raise exception 'FAILED: an archived account changed its base';
  exception when check_violation then null; end;
  begin
    update public.accounts set breakeven_r = 0.5 where id = saved;
    raise exception 'FAILED: an archived account changed its breakeven';
  exception when check_violation then null; end;
  begin
    update public.account_rules set max_loss_pct = 20 where account_id = saved;
    raise exception 'FAILED: an archived account changed its rules';
  exception when check_violation then null; end;
  begin
    perform public.save_account(
      jsonb_build_object('account_type_id', a_type, 'name', 'Saved account renamed', 'currency', 'EUR', 'initial_balance', 5, 'base_balance', 5, 'start_date', '2026-11-23'),
      '{}'::jsonb,
      saved
    );
    raise exception 'FAILED: save_account edited an archived account';
  exception when check_violation then null; end;
  begin
    insert into public.prop_transactions (account_id, kind, amount, occurred_on) values (saved, 'fee', 1, '2026-11-23');
    raise exception 'FAILED: an archived account took a new transaction';
  exception when check_violation then null; end;
  update public.accounts set status = 'active' where id = saved;
  update public.accounts set base_balance = 100000 where id = saved;
  insert into public.prop_transactions (account_id, kind, amount, occurred_on) values (saved, 'payout', 1, '2026-11-23');
  update public.accounts set status = 'archived' where id = saved;
  begin
    delete from public.prop_transactions where account_id = saved;
    raise exception 'FAILED: an archived account lost a transaction';
  exception when check_violation then null; end;
  begin
    update public.prop_transactions set amount = 2 where account_id = saved;
    raise exception 'FAILED: an archived account''s transaction changed';
  exception when check_violation then null; end;
  update public.accounts set status = 'active' where id = saved;

  -- Bad rules leave no half-saved account.
  begin
    perform public.save_account(
      jsonb_build_object('account_type_id', a_type, 'name', 'Half saved', 'currency', 'USD', 'initial_balance', 1000, 'base_balance', 1000, 'start_date', '2026-11-23'),
      jsonb_build_object('daily_loss_pct', 5)
    );
    raise exception 'FAILED: save_account accepted incomplete rules';
  exception when check_violation then null; end;
  select count(*) into n from public.accounts where name = 'Half saved';
  if n <> 0 then raise exception 'FAILED: a failed save left an account behind'; end if;

  -- A owns its fees and payouts: edit and delete work.
  update public.prop_transactions set amount = 600, note = 'Fee corrected' where id = a_tx;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAILED: A could not edit its own fee'; end if;
  insert into public.prop_transactions (account_id, kind, amount, occurred_on) values (a_account, 'payout', 4000, '2026-11-20');
  delete from public.prop_transactions where account_id = a_account and kind = 'payout';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAILED: A could not delete its own payout'; end if;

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

  -- B can't overwrite A's account through save_account.
  begin
    perform public.save_account(
      jsonb_build_object('account_type_id', b_type, 'name', 'Taken', 'currency', 'USD', 'initial_balance', 1, 'base_balance', 1, 'start_date', '2026-11-23'),
      '{}'::jsonb,
      a_account
    );
    raise exception 'FAILED: B saved over A''s account';
  exception when no_data_found then null; end;

  -- B can't change A's breakeven.
  begin
    perform public.save_breakevens(jsonb_build_array(jsonb_build_object('id', a_account, 'breakeven_r', 0.9)));
    raise exception 'FAILED: B changed A''s breakeven';
  exception when no_data_found then null; end;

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

  begin
    perform public.save_account('{}'::jsonb, '{}'::jsonb);
    raise exception 'FAILED: anon ran save_account';
  exception when insufficient_privilege then null; end;

  begin
    perform public.save_breakevens('[]'::jsonb);
    raise exception 'FAILED: anon ran save_breakevens';
  exception when insufficient_privilege then null; end;

  -- The whole user can still be removed, cascading through the no-action foreign keys.
  perform set_config('role', 'postgres', true);
  -- With an archived account that still has fees or payouts (0011).
  update public.accounts set status = 'archived' where id = saved;
  select count(*) into n from public.prop_transactions where account_id = saved;
  if n = 0 then raise exception 'FAILED: the cascade check has no archived transaction to remove'; end if;
  delete from auth.users where id in (a, b);
  select count(*) into n from public.accounts where user_id in (a, b);
  if n <> 0 then raise exception 'FAILED: accounts survived their user'; end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
