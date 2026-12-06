-- Checks for migrations 0028 (auto-checked rules) and 0029 (saved views). One DO block: it creates
-- two throwaway users, runs every check, then ALWAYS raises an exception, so Postgres rolls
-- everything back.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/polish_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  m uuid;
  g uuid;
  r_check uuid;
  r_info uuid;
  v1 uuid;
  v2 uuid;
  n integer;
  ok boolean;
  t text;
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');
  insert into public.models (user_id, name, slug) values (a, 'Check model', 'check-model') returning id into m;
  insert into public.rule_groups (user_id, model_id, title, graded) values (a, m, 'Section', true) returning id into g;
  insert into public.rules (user_id, model_id, group_id, text, kind) values (a, m, g, 'Stop placed.', 'check') returning id into r_check;
  insert into public.rules (user_id, model_id, group_id, text, kind) values (a, m, g, 'Context only.', 'info') returning id into r_info;

  -- Catalog: saved_views has RLS, select only; the three functions are definers for signed-in users only.
  if not (select c.relrowsecurity from pg_class c join pg_namespace ns on ns.oid = c.relnamespace where ns.nspname = 'public' and c.relname = 'saved_views') then
    raise exception 'FAILED: saved_views is missing or has RLS off';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'saved_views' and (cmd <> 'SELECT' or roles <> '{authenticated}')) then
    raise exception 'FAILED: saved_views has a write policy, or a policy for another role';
  end if;
  if has_table_privilege('authenticated', 'public.saved_views', 'insert') or has_table_privilege('authenticated', 'public.saved_views', 'update')
    or has_table_privilege('authenticated', 'public.saved_views', 'delete') or has_table_privilege('anon', 'public.saved_views', 'select') then
    raise exception 'FAILED: saved_views can be written by users, or read by anon';
  end if;
  if has_table_privilege('authenticated', 'public.rules', 'update') then
    raise exception 'FAILED: users can update rules directly';
  end if;
  for t in select unnest(array['set_rule_auto_check(uuid,text)', 'save_saved_view(text,text,text)', 'delete_saved_view(uuid)']) loop
    if not (select prosecdef from pg_proc where oid = ('public.' || t)::regprocedure) then
      raise exception 'FAILED: % is not security definer', t;
    end if;
    if has_function_privilege('anon', 'public.' || t, 'execute') or not has_function_privilege('authenticated', 'public.' || t, 'execute') then
      raise exception 'FAILED: % is open to anon, or closed to signed-in users', t;
    end if;
  end loop;
  if has_function_privilege('authenticated', 'public.rules_clear_auto_check()', 'execute') then
    raise exception 'FAILED: the trigger function is callable by users';
  end if;

  -- 0028 as A.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.set_rule_auto_check(r_check, 'stop');
  if (select auto_check from public.rules where id = r_check) <> 'stop' then raise exception 'FAILED: auto-check not set'; end if;
  ok := false;
  begin perform public.set_rule_auto_check(r_info, 'window'); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: an Info rule took an auto-check'; end if;
  ok := false;
  begin perform public.set_rule_auto_check(r_check, 'news'); exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: an unknown auto-check was accepted'; end if;
  perform public.set_rule_auto_check(r_check, null);
  if (select auto_check from public.rules where id = r_check) is not null then raise exception 'FAILED: auto-check not cleared'; end if;
  perform public.set_rule_auto_check(r_check, 'risk-cap');

  -- 0029 as A: save, replace by name (case ignored), list.
  v1 := public.save_saved_view('trades', 'London losers', 'session=london&result=loss');
  v2 := public.save_saved_view('trades', ' london LOSERS ', 'session=london');
  if v1 <> v2 or (select query from public.saved_views where id = v1) <> 'session=london' then
    raise exception 'FAILED: saving the same name did not replace the view';
  end if;
  perform public.save_saved_view('dashboard', 'London losers', 'session=london');
  select count(*) into n from public.saved_views;
  if n <> 2 then raise exception 'FAILED: A sees % views, expected 2', n; end if;
  ok := false;
  begin perform public.save_saved_view('trades', '', 'x=1'); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a view with no name was saved'; end if;
  ok := false;
  begin perform public.save_saved_view('trades', 'Two' || chr(10) || 'lines', 'x=1'); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a two-line name was saved'; end if;
  ok := false;
  begin perform public.save_saved_view('trades', 'Long', repeat('a', 2001)); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: an over-long query was saved'; end if;
  ok := false;
  begin perform public.save_saved_view('trades', repeat('n', 61), 'x=1'); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a 61-character name was saved'; end if;
  ok := false;
  begin perform public.save_saved_view('trades', 'Line' || chr(8232) || 'sep', 'x=1'); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a name with a line separator was saved'; end if;
  ok := false;
  begin perform public.save_saved_view('trades', 'Breaks', 'x=1' || chr(10) || 'y=2'); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a query with a line break was saved'; end if;
  ok := false;
  begin perform public.save_saved_view('trades', 'No query', null); exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a null query was accepted'; end if;
  ok := false;
  begin perform public.set_rule_auto_check(null, 'stop'); exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a null rule id was accepted'; end if;
  ok := false;
  begin perform public.save_saved_view('notebook', 'X', 'x=1'); exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: an unknown screen was accepted'; end if;
  ok := false;
  begin insert into public.saved_views (screen, name, query) values ('trades', 'Direct', ''); exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a direct insert into saved_views worked'; end if;

  -- B sees none of A's, can't touch A's rule or view.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.saved_views;
  if n <> 0 then raise exception 'FAILED: B sees A''s views'; end if;
  ok := false;
  begin perform public.set_rule_auto_check(r_check, null); exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: B changed A''s rule'; end if;
  -- Users are separate namespaces: B may use a name A already has.
  perform public.save_saved_view('trades', 'London losers', 'side=long');
  select count(*) into n from public.saved_views;
  if n <> 1 then raise exception 'FAILED: B''s own view under A''s name was not saved'; end if;
  perform public.delete_saved_view(v1);
  perform set_config('role', 'postgres', true);
  if not exists (select 1 from public.saved_views where id = v1) then raise exception 'FAILED: B deleted A''s view'; end if;
  if (select auto_check from public.rules where id = r_check) <> 'risk-cap' then raise exception 'FAILED: A''s auto-check changed'; end if;

  -- The cap: 50 views per screen (A already has one on Trades and one on the Dashboard).
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  for n in 1..50 loop perform public.save_saved_view('reports', 'View ' || n, 'x=' || n); end loop;
  ok := false;
  begin perform public.save_saved_view('reports', 'One too many', 'x=0'); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a 51st view on one screen was saved'; end if;
  perform public.save_saved_view('trades', 'Another screen', 'x=0');
  perform public.delete_saved_view((select id from public.saved_views where screen = 'reports' and name = 'View 1'));
  perform public.save_saved_view('reports', 'One too many', 'x=0');

  -- A duplicated model starts with every rule checked by hand (auto_check isn't copied).
  perform public.duplicate_model(m, gen_random_uuid());
  if exists (select 1 from public.rules where user_id = a and model_id <> m and auto_check is not null) then
    raise exception 'FAILED: a duplicated rule kept an auto-check';
  end if;

  -- Turning a rule into Info drops its auto-check, so model edits keep working.
  perform set_config('role', 'postgres', true);
  update public.rules set kind = 'info' where id = r_check;
  if (select auto_check from public.rules where id = r_check) is not null then raise exception 'FAILED: an Info rule kept its auto-check'; end if;
  update public.rules set kind = 'check' where id = r_check;

  -- An archived model, group or rule refuses.
  update public.models set archived_at = now() where id = m;
  perform set_config('role', 'authenticated', true);
  ok := false;
  begin perform public.set_rule_auto_check(r_check, 'stop'); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a rule of an archived model took an auto-check'; end if;
  perform set_config('role', 'postgres', true);
  update public.models set archived_at = null where id = m;
  update public.rule_groups set archived_at = now() where id = g;
  perform set_config('role', 'authenticated', true);
  ok := false;
  begin perform public.set_rule_auto_check(r_check, 'stop'); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a rule of an archived group took an auto-check'; end if;
  perform set_config('role', 'postgres', true);
  update public.rule_groups set archived_at = null where id = g;
  update public.rules set archived_at = now() where id = r_check;
  perform set_config('role', 'authenticated', true);
  ok := false;
  begin perform public.set_rule_auto_check(r_check, 'stop'); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: an archived rule took an auto-check'; end if;

  -- Signed out: refused. Anon reads nothing.
  perform set_config('request.jwt.claims', '', true);
  ok := false;
  begin perform public.save_saved_view('trades', 'X', 'x=1'); exception when invalid_authorization_specification or insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a signed-out call saved a view'; end if;
  ok := false;
  begin perform public.set_rule_auto_check(r_check, null); exception when invalid_authorization_specification or insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a signed-out call changed a rule'; end if;
  ok := false;
  begin perform public.delete_saved_view(v2); exception when invalid_authorization_specification or insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a signed-out call deleted a view'; end if;
  perform set_config('role', 'anon', true);
  ok := false;
  begin select count(*) into n from public.saved_views; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could read saved views'; end if;

  -- Removing a user takes their views with them.
  perform set_config('role', 'postgres', true);
  delete from auth.users where id in (a, b);
  if exists (select 1 from public.saved_views where user_id in (a, b)) then raise exception 'FAILED: a saved view survived its user'; end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
