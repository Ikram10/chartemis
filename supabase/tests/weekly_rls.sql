-- Checks for migration 0035 (the weekly review). One DO block: it creates two throwaway users, runs
-- every check, then ALWAYS raises an exception, so Postgres rolls everything back.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/weekly_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/London')::date;
  this_monday date := today - (extract(isodow from today)::integer - 1);
  latest date := this_monday - case when extract(isodow from today) >= 5 then 0 else 7 end;
  wk date := latest - 7;
  m uuid;
  m_old uuid;
  g uuid;
  g_old uuid;
  r_check uuid;
  r_hard uuid;
  r_info uuid;
  r_gone uuid;
  r_group_gone uuid;
  r_model_gone uuid;
  r_b uuid;
  m_b uuid;
  g_b uuid;
  v integer;
  n integer;
  ok boolean;
  msg text;
  good jsonb;
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');
  insert into public.trading_settings (user_id, time_zone) values (a, 'Europe/London'), (b, 'Europe/London');
  insert into public.models (user_id, name, slug) values (a, 'Check model', 'check-model') returning id into m;
  insert into public.rule_groups (user_id, model_id, title, graded) values (a, m, 'Section', true) returning id into g;
  insert into public.rule_groups (user_id, model_id, title, graded, archived_at) values (a, m, 'Old section', true, now()) returning id into g_old;
  insert into public.rules (user_id, model_id, group_id, text, kind) values (a, m, g, 'Stop placed.', 'check') returning id into r_check;
  insert into public.rules (user_id, model_id, group_id, text, kind) values (a, m, g, 'DXY swept.', 'hard') returning id into r_hard;
  insert into public.rules (user_id, model_id, group_id, text, kind) values (a, m, g, 'Context only.', 'info') returning id into r_info;
  insert into public.rules (user_id, model_id, group_id, text, kind, archived_at) values (a, m, g, 'Retired.', 'check', now()) returning id into r_gone;
  insert into public.rules (user_id, model_id, group_id, text, kind) values (a, m, g_old, 'In an archived group.', 'check') returning id into r_group_gone;
  insert into public.models (user_id, name, slug, archived_at) values (a, 'Old model', 'old-model', now()) returning id into m_old;
  insert into public.rule_groups (user_id, model_id, title, graded) values (a, m_old, 'Section', true) returning id into g;
  insert into public.rules (user_id, model_id, group_id, text, kind) values (a, m_old, g, 'On an archived model.', 'check') returning id into r_model_gone;
  insert into public.models (user_id, name, slug) values (b, 'B model', 'b-model') returning id into m_b;
  insert into public.rule_groups (user_id, model_id, title, graded) values (b, m_b, 'Section', true) returning id into g_b;
  insert into public.rules (user_id, model_id, group_id, text, kind) values (b, m_b, g_b, 'B rule.', 'check') returning id into r_b;

  -- Catalog: RLS on, select only, the function a definer for signed-in users only.
  if not (select c.relrowsecurity from pg_class c join pg_namespace ns on ns.oid = c.relnamespace where ns.nspname = 'public' and c.relname = 'weekly_reviews') then
    raise exception 'FAILED: weekly_reviews is missing or has RLS off';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'weekly_reviews' and (cmd <> 'SELECT' or roles <> '{authenticated}')) then
    raise exception 'FAILED: weekly_reviews has a write policy, or a policy for another role';
  end if;
  if has_table_privilege('authenticated', 'public.weekly_reviews', 'insert') or has_table_privilege('authenticated', 'public.weekly_reviews', 'update')
    or has_table_privilege('authenticated', 'public.weekly_reviews', 'delete') or has_table_privilege('anon', 'public.weekly_reviews', 'select') then
    raise exception 'FAILED: weekly_reviews can be written by users, or read by anon';
  end if;
  if not (select prosecdef from pg_proc where oid = 'public.save_weekly_review(date,jsonb,integer)'::regprocedure)
    or (select proconfig from pg_proc where oid = 'public.save_weekly_review(date,jsonb,integer)'::regprocedure) is distinct from array['search_path=""'] then
    raise exception 'FAILED: save_weekly_review is not a definer with an empty search_path';
  end if;
  if has_function_privilege('anon', 'public.save_weekly_review(date,jsonb,integer)', 'execute')
    or not has_function_privilege('authenticated', 'public.save_weekly_review(date,jsonb,integer)', 'execute') then
    raise exception 'FAILED: save_weekly_review is open to anon, or closed to signed-in users';
  end if;

  -- As anon: no execute right.
  perform set_config('role', 'anon', true);
  ok := false;
  begin perform public.save_weekly_review(wk, '{"keep":"x","stop":null,"try":null,"watchRuleId":null}', 0); exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could call save_weekly_review'; end if;
  reset role;

  -- Signed out: refused.
  ok := false;
  begin perform public.save_weekly_review(wk, '{"keep":"x","stop":null,"try":null,"watchRuleId":null}', 0); exception when sqlstate '28000' then ok := true; end;
  if not ok then raise exception 'FAILED: a signed-out save was accepted'; end if;

  -- As A.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- No direct writes.
  ok := false;
  begin insert into public.weekly_reviews (user_id, week_start, keep_line) values (a, wk, 'x'); exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a direct insert was accepted'; end if;

  good := jsonb_build_object('keep', '  Waiting for the sweep.  ', 'stop', 'Entering before the M5 BOS.', 'try', '', 'watchRuleId', r_check);
  v := public.save_weekly_review(wk, good, 0);
  if v <> 1 then raise exception 'FAILED: first save returned rev %', v; end if;
  if (select keep_line from public.weekly_reviews where week_start = wk) <> 'Waiting for the sweep.'
    or (select try_line from public.weekly_reviews where week_start = wk) is not null
    or (select watch_rule_id from public.weekly_reviews where week_start = wk) <> r_check then
    raise exception 'FAILED: lines not trimmed, a blank line not stored as none, or the rule not kept';
  end if;

  -- A stale rev is refused; the right rev replaces the review.
  ok := false;
  begin perform public.save_weekly_review(wk, good, 0); exception when sqlstate '40001' then ok := true; end;
  if not ok then raise exception 'FAILED: a stale rev was accepted'; end if;
  v := public.save_weekly_review(wk, jsonb_build_object('keep', null, 'stop', null, 'try', 'Wait for London.', 'watchRuleId', r_hard), 1);
  if v <> 2 or (select keep_line from public.weekly_reviews where week_start = wk) is not null
    or (select updated_at < created_at from public.weekly_reviews where week_start = wk)
    or (select watch_rule_id from public.weekly_reviews where week_start = wk) <> r_hard then
    raise exception 'FAILED: the second save did not replace the review';
  end if;

  -- Refusals, each in the app's words.
  msg := null;
  begin perform public.save_weekly_review(wk + 1, good, 0); exception when check_violation then get stacked diagnostics msg = message_text; end;
  if msg is distinct from 'A week starts on a Monday.' then raise exception 'FAILED: a non-Monday: %', msg; end if;
  msg := null;
  begin perform public.save_weekly_review(latest + 7, good, 0); exception when check_violation then get stacked diagnostics msg = message_text; end;
  if msg is distinct from 'This week can be reviewed from its Friday.' then raise exception 'FAILED: a week not yet reviewable: %', msg; end if;
  msg := null;
  begin perform public.save_weekly_review(wk - 7, jsonb_build_object('keep', ' ', 'stop', null, 'try', '', 'watchRuleId', null), 0); exception when check_violation then get stacked diagnostics msg = message_text; end;
  if msg is distinct from 'Write a line or pick a rule to save the review.' then raise exception 'FAILED: an empty review: %', msg; end if;
  msg := null;
  begin perform public.save_weekly_review(wk - 7, jsonb_build_object('keep', E'one\ntwo', 'stop', null, 'try', null, 'watchRuleId', null), 0); exception when check_violation then get stacked diagnostics msg = message_text; end;
  if msg is distinct from 'Keep is one line.' then raise exception 'FAILED: a line break: %', msg; end if;
  msg := null;
  begin perform public.save_weekly_review(wk - 7, jsonb_build_object('keep', null, 'stop', 'a' || chr(8232) || 'b', 'try', null, 'watchRuleId', null), 0); exception when check_violation then get stacked diagnostics msg = message_text; end;
  if msg is distinct from 'Stop is one line.' then raise exception 'FAILED: a Unicode line separator: %', msg; end if;
  msg := null;
  begin perform public.save_weekly_review(wk - 7, jsonb_build_object('keep', chr(160) || chr(65279), 'stop', null, 'try', null, 'watchRuleId', null), 0); exception when check_violation then get stacked diagnostics msg = message_text; end;
  if msg is distinct from 'Write a line or pick a rule to save the review.' then raise exception 'FAILED: a no-break space line was not read as none: %', msg; end if;
  msg := null;
  begin perform public.save_weekly_review(wk - 7, jsonb_build_object('keep', null, 'stop', null, 'try', repeat('x', 281), 'watchRuleId', null), 0); exception when check_violation then get stacked diagnostics msg = message_text; end;
  if msg is distinct from 'Try is at most 280 characters.' then raise exception 'FAILED: a long line: %', msg; end if;
  for r_gone in select unnest(array[r_info, r_gone, r_group_gone, r_model_gone, r_b]) loop
    msg := null;
    begin perform public.save_weekly_review(wk - 7, jsonb_build_object('keep', 'x', 'stop', null, 'try', null, 'watchRuleId', r_gone), 0); exception when check_violation then get stacked diagnostics msg = message_text; end;
    if msg is distinct from 'Pick one of your active rules.' then raise exception 'FAILED: a rule that is Info, archived, in an archived group or model, or not yours: %', msg; end if;
  end loop;
  ok := false;
  begin perform public.save_weekly_review(wk - 7, '{"keep":"x","stop":null,"try":null}', 0); exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a missing key was accepted'; end if;
  ok := false;
  begin perform public.save_weekly_review(wk - 7, '{"keep":"x","stop":null,"try":null,"watchRuleId":null,"extra":1}', 0); exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: an extra key was accepted'; end if;
  ok := false;
  begin perform public.save_weekly_review(wk - 7, '{"keep":3,"stop":null,"try":null,"watchRuleId":null}', 0); exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a number as a line was accepted'; end if;
  ok := false;
  begin perform public.save_weekly_review(wk - 7, '{"keep":"x","stop":null,"try":null,"watchRuleId":"nope"}', 0); exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a malformed rule id was accepted'; end if;

  -- The latest reviewable week saves; a rule-only review saves.
  perform public.save_weekly_review(latest, jsonb_build_object('keep', null, 'stop', null, 'try', null, 'watchRuleId', r_check), 0);

  -- As B: sees none of A's reviews, can't write A's week (it is B's own row).
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.weekly_reviews;
  if n <> 0 then raise exception 'FAILED: B reads % of A''s reviews', n; end if;
  v := public.save_weekly_review(wk, jsonb_build_object('keep', 'B line', 'stop', null, 'try', null, 'watchRuleId', r_b), 0);
  if v <> 1 then raise exception 'FAILED: B''s review of the same week was not its own'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.weekly_reviews;
  if n <> 2 then raise exception 'FAILED: A reads % reviews, expected 2', n; end if;

  -- An archived rule stays on a saved review; a deleted model clears the rule and keeps the lines.
  reset role;
  update public.rules set archived_at = now() where id = r_hard;
  if (select watch_rule_id from public.weekly_reviews where user_id = a and week_start = wk) <> r_hard then
    raise exception 'FAILED: archiving the watched rule changed the review';
  end if;
  delete from public.models where id = m;
  if (select watch_rule_id from public.weekly_reviews where user_id = a and week_start = wk) is not null
    or (select try_line from public.weekly_reviews where user_id = a and week_start = wk) <> 'Wait for London.' then
    raise exception 'FAILED: deleting the model did not clear the rule, or lost the lines';
  end if;
  -- A rule-only review loses its rule with the model (the delete isn't blocked); the app reads it as not reviewed.
  if (select watch_rule_id from public.weekly_reviews where user_id = a and week_start = latest) is not null then
    raise exception 'FAILED: a rule-only review kept a deleted rule';
  end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
