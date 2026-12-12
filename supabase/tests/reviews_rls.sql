-- Checks for migration 0021 (grading: reviews, rule results, trade tags, the panel's stop inside
-- save_review, the risk-cap tag). One DO block: it creates two throwaway users, runs every check, then ALWAYS raises
-- an exception, so Postgres rolls everything back.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/reviews_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  ta uuid := gen_random_uuid();
  acc uuid := gen_random_uuid();
  inst uuid := gen_random_uuid();
  mdl uuid := gen_random_uuid();
  mdl2 uuid := gen_random_uuid();
  g1 uuid := gen_random_uuid();
  g2 uuid := gen_random_uuid();
  g1b uuid := gen_random_uuid();
  r1 uuid := gen_random_uuid();
  r2 uuid := gen_random_uuid();
  r_other uuid := gen_random_uuid();
  cat_m uuid := gen_random_uuid();
  cat_s uuid := gen_random_uuid();
  mt uuid := gen_random_uuid();
  st uuid := gen_random_uuid();
  st2 uuid := gen_random_uuid();
  t1 uuid := gen_random_uuid();
  t_ns uuid := gen_random_uuid();
  t_x uuid;
  imp uuid;
  good jsonb;
  snap jsonb;
  review jsonb;
  v integer;
  dr bigint;
  dr2 bigint;
  n integer;
  ok boolean;
  msg text;
  tc record;
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');

  -- Catalog: RLS on, select-only, helpers closed, the RPCs for signed-in users only.
  if (select count(*) from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
      where ns.nspname = 'public' and c.relname in ('trade_reviews', 'trade_rule_results', 'trade_tags') and c.relrowsecurity) <> 3 then
    raise exception 'FAILED: a 0021 table is missing or has RLS off';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('trade_reviews', 'trade_rule_results', 'trade_tags') and cmd <> 'SELECT') then
    raise exception 'FAILED: a 0021 table has a write policy';
  end if;
  for tc in select unnest(array['public.trade_reviews', 'public.trade_rule_results', 'public.trade_tags']) t loop
    if has_table_privilege('authenticated', tc.t, 'insert') or has_table_privilege('authenticated', tc.t, 'update')
      or has_table_privilege('authenticated', tc.t, 'delete') or has_table_privilege('anon', tc.t, 'select') then
      raise exception 'FAILED: % can be written by users, or read by anon', tc.t;
    end if;
  end loop;
  if exists (
    select 1 from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
    where ns.nspname = 'public' and pr.proname in ('review_problem', 'trades_graded_model_guard')
      and (has_function_privilege('authenticated', pr.oid, 'execute') or has_function_privilege('anon', pr.oid, 'execute'))
  ) then
    raise exception 'FAILED: a 0021 helper can be run by users';
  end if;
  if (select count(*) from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
      where ns.nspname = 'public' and pr.proname in ('save_review', 'set_risk_cap_tag')
        and has_function_privilege('authenticated', pr.oid, 'execute') and not has_function_privilege('anon', pr.oid, 'execute')
        and pr.prosecdef and pr.proconfig @> array['search_path=""']) <> 2 then
    raise exception 'FAILED: the 2 RPCs are not definer functions open to signed-in users only';
  end if;

  -- A's account, instrument, two models, a Mistakes tag and a setup tag scoped to the second model.
  insert into public.account_types (id, user_id, name) values (ta, a, 'Evaluation');
  insert into public.accounts (id, user_id, account_type_id, name, currency, initial_balance, base_balance, start_date)
    values (acc, a, ta, 'A account', 'USD', 100000, 100000, '2026-11-01');
  insert into public.instruments (id, user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount)
    values (inst, a, 'EURUSD', 'EUR/USD', 'forex', 0.0001, 'fixed', 10);
  insert into public.models (id, user_id, name, slug) values (mdl, a, 'SLQ', 'slq'), (mdl2, a, 'SMC', 'smc');
  insert into public.rule_groups (id, user_id, model_id, title, graded) values (g1, a, mdl, 'I', true), (g1b, a, mdl, 'II', true), (g2, a, mdl2, 'I', true);
  insert into public.tag_categories (id, user_id, label, kind) values (cat_m, a, 'Mistakes', 'mistakes'), (cat_s, a, 'Setups', 'setups');
  insert into public.tags (id, user_id, category_id, value) values (mt, a, cat_m, 'no dxy confirmation'), (st, a, cat_s, 'slq london'), (st2, a, cat_s, 'smc only');
  insert into public.tag_models (user_id, tag_id, model_id) values (a, st2, mdl2);
  insert into public.rules (id, user_id, model_id, group_id, text, kind) values (r1, a, mdl, g1, 'Sweep first', 'check'), (r_other, a, mdl2, g2, 'Other model', 'check');
  insert into public.rules (id, user_id, model_id, group_id, text, kind, mistake_tag_id) values (r2, a, mdl, g1, 'DXY confirms', 'hard', mt);

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- 19 Nov: short 10 lots at 1.08425, stop 1.08525, out at 1.08225; +1.95R. And a no-stop trade.
  good := jsonb_build_object(
    'id', t1, 'accountId', acc, 'instrumentId', inst, 'modelId', mdl, 'discretionary', false, 'direction', 'short',
    'tradeType', 'live', 'noStop', false, 'stop', 1.08525, 'target', 1.08225, 'entry', null, 'openedAt', null,
    'gross', 2000, 'net', 1950, 'risk', 1000, 'r', 1.95, 'rStatus', 'ok', 'plannedR', 2, 'pips', 20,
    'session', 'london', 'window', '8 - 9am',
    'legs', jsonb_build_array(
      jsonb_build_object('side', 'sell', 'at', '2026-11-19T08:42:00Z', 'price', 1.08425, 'lots', 10, 'commission', 25, 'swap', 0),
      jsonb_build_object('side', 'buy', 'at', '2026-11-19T09:57:00Z', 'price', 1.08225, 'lots', 10, 'commission', 25, 'swap', 0)));
  perform public.save_trade(good, 0);
  perform public.save_trade(good || jsonb_build_object('id', t_ns, 'stop', null, 'noStop', true, 'risk', null, 'r', null, 'rStatus', 'no-stop', 'plannedR', null), 0);

  snap := jsonb_build_object('schema', 1, 'gradedAt', '2026-11-27T12:00:00Z', 'outcome', 'winner', 'discretionary', false,
    'model', jsonb_build_object('id', mdl, 'name', 'SLQ', 'passMark', null),
    'groups', jsonb_build_array(jsonb_build_object('id', g1, 'title', 'I', 'graded', true, 'rules', jsonb_build_array(
      jsonb_build_object('id', r1, 'text', 'Sweep first', 'kind', 'check', 'appliesTo', 'always', 'mistakeTag', null, 'result', 'met'),
      jsonb_build_object('id', r2, 'text', 'DXY confirms', 'kind', 'hard', 'appliesTo', 'always', 'mistakeTag', jsonb_build_object('id', mt, 'value', 'no dxy confirmation'), 'result', 'met')))),
    'score', jsonb_build_object('basis', 'sections', 'passed', 1, 'total', 1), 'verdict', 'ok', 'riskCapPct', 1, 'riskPct', 1, 'r', 1.95);
  review := jsonb_build_object('tradeId', t1, 'modelId', mdl, 'discretionary', false, 'snapshot', snap, 'verdict', 'ok', 'aPlus', true,
    'results', jsonb_build_array(jsonb_build_object('ruleId', r1, 'result', 'met', 'reason', null), jsonb_build_object('ruleId', r2, 'result', 'met', 'reason', null)),
    'tagIds', jsonb_build_array(st), 'emotion', 'Calm', 'seconds', 21);

  -- No direct writes.
  ok := false;
  begin
    insert into public.trade_reviews (trade_id, user_id, verdict, discretionary) values (t1, a, 'discretionary', true);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a review was written directly'; end if;

  -- Refusals, in core reviewProblems' words where they overlap.
  select rev into v from public.trades where id = t1;
  for tc in
    select * from (values
      ('no model', review || jsonb_build_object('modelId', null, 'snapshot', null), 'Pick a model, or turn on Discretionary.'),
      ('verdict differs', review || jsonb_build_object('verdict', 'rule-break', 'aPlus', false), 'The verdict differs from the snapshot''s.'),
      ('open verdict', review || jsonb_build_object('verdict', 'open'), 'A saved review has a verdict.'),
      ('A+ on rule break', review || jsonb_build_object('verdict', 'rule-break', 'snapshot', snap || '{"verdict": "rule-break"}'), 'Only a trade within the rules can be A+.'),
      ('discretionary without its verdict', review || jsonb_build_object('discretionary', true), 'A discretionary trade''s verdict is Discretionary.'),
      ('result differs', review || jsonb_build_object('results', jsonb_build_array(jsonb_build_object('ruleId', r1, 'result', 'missed', 'reason', null))), 'A rule''s result differs from the snapshot''s.'),
      ('rule twice', review || jsonb_build_object('results', jsonb_build_array(jsonb_build_object('ruleId', r1, 'result', 'met', 'reason', null), jsonb_build_object('ruleId', r1, 'result', 'met', 'reason', null))), 'A rule is graded twice.'),
      ('two-line reason', review || jsonb_build_object('results', jsonb_build_array(jsonb_build_object('ruleId', r1, 'result', 'met', 'reason', E'a\nb'))), 'A reason is one line of up to 500 characters.'),
      ('another model''s rule', review || jsonb_build_object('snapshot', jsonb_set(snap, '{groups,0,rules,0,id}', to_jsonb(r_other))), 'The snapshot names a rule this model doesn''t have.'),
      ('tag out of scope', review || jsonb_build_object('tagIds', jsonb_build_array(st2)), 'The tag "smc only" doesn''t apply to this trade''s model.'),
      ('tag twice', review || jsonb_build_object('tagIds', jsonb_build_array(st, st)), 'Up to 50 tags, each once.'),
      ('missed rule without its tag', review || jsonb_build_object('verdict', 'rule-break', 'aPlus', false,
        'snapshot', jsonb_set(jsonb_set(snap, '{groups,0,rules,1,result}', '"missed"'), '{verdict}', '"rule-break"'),
        'results', jsonb_build_array(jsonb_build_object('ruleId', r1, 'result', 'met', 'reason', null), jsonb_build_object('ruleId', r2, 'result', 'missed', 'reason', 'Skipped DXY'))),
        'A missed rule adds the Mistakes tag "no dxy confirmation".'),
      ('emotion', review || jsonb_build_object('emotion', 'Happy'), 'That emotion isn''t one of the twelve.'),
      ('seconds', review || jsonb_build_object('seconds', -1), 'The time taken is out of range.'),
      ('stars above 5', review || jsonb_build_object('executionStars', 6), 'Execution stars are a whole number from 1 to 5.'),
      ('stars 0', review || jsonb_build_object('executionStars', 0), 'Execution stars are a whole number from 1 to 5.'),
      ('half a star', review || jsonb_build_object('executionStars', 3.5), 'Execution stars are a whole number from 1 to 5.'),
      ('stars as text', review || jsonb_build_object('executionStars', '4'), 'Execution stars are a whole number from 1 to 5.'),
      ('stars as a list', review || jsonb_build_object('executionStars', jsonb_build_array(4)), 'Execution stars are a whole number from 1 to 5.'),
      ('no R', review || jsonb_build_object('tradeId', t_ns), 'Set the stop to save: without it the trade has no R, so no result.'),
      ('ok with a missed hard rule', review || jsonb_build_object(
        'snapshot', jsonb_set(snap, '{groups,0,rules,1,result}', '"missed"'),
        'results', jsonb_build_array(jsonb_build_object('ruleId', r1, 'result', 'met', 'reason', null), jsonb_build_object('ruleId', r2, 'result', 'missed', 'reason', 'Skipped DXY')),
        'tagIds', jsonb_build_array(st, mt)), 'A missed hard rule makes the verdict Rule break.'),
      -- A hard rule sent as Info (no result needed, no rule-break check), or a rule listed under
      -- another of the model's groups: the snapshot must match the model.
      ('hard rule sent as Info', review || jsonb_build_object(
        'snapshot', jsonb_set(jsonb_set(snap, '{groups,0,rules,1,kind}', '"info"'), '{groups,0,rules,1,result}', '"missed"'),
        'results', jsonb_build_array(jsonb_build_object('ruleId', r1, 'result', 'met', 'reason', null))), 'The snapshot names a rule this model doesn''t have.'),
      ('rule under another group', review || jsonb_build_object('snapshot', jsonb_set(snap, '{groups,0,id}', to_jsonb(g1b))), 'The snapshot names a rule this model doesn''t have.'),
      ('a result left out', review || jsonb_build_object('results', jsonb_build_array(jsonb_build_object('ruleId', r1, 'result', 'met', 'reason', null))), 'A rule''s result differs from the snapshot''s.')
    ) c(name, doc, message)
  loop
    msg := null;
    begin
      perform public.save_review(tc.doc, (select rev from public.trades where id = (tc.doc ->> 'tradeId')::uuid));
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.message then raise exception 'FAILED: % (%)', tc.name, msg; end if;
  end loop;
  ok := false;
  begin
    perform public.save_review(review, v - 1);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale rev saved a review'; end if;
  -- A missing key is a bad payload, never a check skipped (no tags, no results, no flags).
  for tc in select * from (values ('tagIds'), ('results'), ('discretionary'), ('aPlus'), ('verdict')) c(k) loop
    ok := false;
    begin
      perform public.save_review(review - tc.k, v);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: a review without % was not a bad payload', tc.k; end if;
  end loop;

  -- 0038: a grading draft on the server, with its rev; a stale rev is refused; a saved grade ends it.
  if (select count(*) from pg_class c join pg_namespace ns on ns.oid = c.relnamespace where ns.nspname = 'public' and c.relname = 'grading_drafts' and c.relrowsecurity) <> 1
    or has_table_privilege('authenticated', 'public.grading_drafts', 'insert') or has_table_privilege('authenticated', 'public.grading_drafts', 'update')
    or has_table_privilege('authenticated', 'public.grading_drafts', 'delete') or has_table_privilege('anon', 'public.grading_drafts', 'select')
    or has_function_privilege('anon', 'public.save_grading_draft(uuid, jsonb, bigint)', 'execute')
    or has_function_privilege('anon', 'public.delete_grading_draft(uuid, bigint)', 'execute')
    or has_function_privilege('authenticated', 'public.grading_draft_done()', 'execute') then
    raise exception 'FAILED: grading_drafts is open to direct writes or anon';
  end if;
  dr := public.save_grading_draft(t1, '{"modelId": "x"}', 0);
  if dr is null or dr < 1 then raise exception 'FAILED: a new draft got no rev'; end if;
  ok := false;
  begin
    perform public.save_grading_draft(t1, '{"modelId": "y"}', 0);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a second device overwrote the draft from rev 0'; end if;
  ok := false;
  begin
    perform public.save_grading_draft(t1, '{"modelId": "y"}', dr + 5);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a draft saved on a rev ahead of the stored one'; end if;
  dr2 := public.save_grading_draft(t1, '{"modelId": "y"}', dr);
  if dr2 <= dr or (select body ->> 'modelId' from public.grading_drafts where trade_id = t1) <> 'y' then
    raise exception 'FAILED: the draft did not save on its rev';
  end if;
  ok := false;
  begin
    perform public.save_grading_draft(t1, '[1]', dr2);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a draft that is not an object was saved'; end if;
  ok := false;
  begin
    perform public.save_grading_draft(gen_random_uuid(), '{}', 0);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: a draft was saved on a trade that is not yours'; end if;
  -- Discard on a stale rev keeps the newer draft from another device; on its own rev it ends it.
  perform public.delete_grading_draft(t1, dr);
  if not exists (select 1 from public.grading_drafts where trade_id = t1) then raise exception 'FAILED: a stale Discard dropped a newer draft'; end if;
  perform public.delete_grading_draft(t1, dr2);
  if exists (select 1 from public.grading_drafts where trade_id = t1) then raise exception 'FAILED: Discard left the draft'; end if;
  perform public.delete_grading_draft(t1, dr2);
  -- A draft started again never reuses a rev, so a device still holding the old one can't match it.
  dr := public.save_grading_draft(t1, '{"modelId": "z"}', 0);
  if dr <= dr2 then raise exception 'FAILED: a draft started again reused an old rev'; end if;
  ok := false;
  begin
    perform public.save_grading_draft(t1, '{"modelId": "old device"}', dr2);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale device overwrote a draft started again'; end if;

  -- A good save: the review, its results and tags; the trade takes the model (Q133) and a new rev.
  v := public.save_review(review, v);
  if exists (select 1 from public.grading_drafts where trade_id = t1) then raise exception 'FAILED: a saved grade left its draft'; end if;
  if (select verdict || '/' || a_plus || '/' || emotion || '/' || seconds || '/' || score_passed || '/' || score_total from public.trade_reviews where trade_id = t1) <> 'ok/true/Calm/21/1/1'
    or (select count(*) from public.trade_rule_results where trade_id = t1) <> 2
    or (select count(*) from public.trade_tags where trade_id = t1) <> 1
    or (select rev from public.trades where id = t1) <> v
    or not exists (select 1 from public.trade_reviews where trade_id = t1 and graded_r = 1.95 and graded_net = 1950 and graded_lots = 10) then
    raise exception 'FAILED: the review was not stored';
  end if;
  -- 0036: a review saved with no executionStars key is unrated; with 4 it keeps 4, and re-grading replaces it.
  if (select execution_stars from public.trade_reviews where trade_id = t1) is not null then
    raise exception 'FAILED: a review with no stars was rated';
  end if;
  v := public.save_review(review || jsonb_build_object('executionStars', 4), v);
  if (select execution_stars from public.trade_reviews where trade_id = t1) is distinct from 4::smallint then
    raise exception 'FAILED: execution stars were not stored';
  end if;
  -- The edges, 4.0 written with a scale, and an explicit null.
  for tc in select * from (values ('1'::jsonb, 1::smallint), ('5', 5), ('4.0', 4), ('null', null)) c(sent, kept) loop
    v := public.save_review(review || jsonb_build_object('executionStars', tc.sent), v);
    if (select execution_stars from public.trade_reviews where trade_id = t1) is distinct from tc.kept then
      raise exception 'FAILED: execution stars % were stored as %', tc.sent, (select execution_stars from public.trade_reviews where trade_id = t1);
    end if;
  end loop;
  -- Re-grading replaces it (Q136): a missed hard rule with its reason and Mistakes tag.
  v := public.save_review(review || jsonb_build_object('verdict', 'rule-break', 'aPlus', false, 'emotion', null, 'seconds', null,
    'snapshot', jsonb_set(jsonb_set(snap, '{groups,0,rules,1,result}', '"missed"'), '{verdict}', '"rule-break"'),
    'results', jsonb_build_array(jsonb_build_object('ruleId', r1, 'result', 'met', 'reason', null), jsonb_build_object('ruleId', r2, 'result', 'missed', 'reason', 'Skipped DXY')),
    'tagIds', jsonb_build_array(st, mt)), v);
  if (select count(*) from public.trade_reviews where trade_id = t1) <> 1
    or (select verdict || '/' || a_plus from public.trade_reviews where trade_id = t1) <> 'rule-break/false'
    or (select execution_stars from public.trade_reviews where trade_id = t1) is not null
    or (select reason from public.trade_rule_results where trade_id = t1 and rule_id = r2) <> 'Skipped DXY'
    or (select count(*) from public.trade_tags where trade_id = t1) <> 2 then
    raise exception 'FAILED: re-grading did not replace the review';
  end if;

  -- Q135: once graded, the model changes only by grading again.
  msg := null;
  begin
    perform public.save_trade(good || jsonb_build_object('modelId', mdl2), v);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This trade is graded: change its model by grading it again.' then raise exception 'FAILED: a graded trade''s model changed (%)', msg; end if;
  msg := null;
  begin
    perform public.save_trade(good || jsonb_build_object('stop', null, 'noStop', true, 'risk', null, 'r', null, 'rStatus', 'no-stop', 'plannedR', null), v);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This trade is graded: it stays a live trade with its stop.' then raise exception 'FAILED: a graded trade lost its stop (%)', msg; end if;

  -- The panel's stop travels with the review: wrong side, R that isn't net ÷ risk, then a good one
  -- saved with the grade in one transaction; a refused review leaves no stop behind.
  select rev into v from public.trades where id = t_ns;
  for tc in select * from (values
      ('wrong side', 1.08300::numeric, 1000::numeric, 1.95::numeric, 'The stop must be on the loss side of the entry.'),
      ('R mismatch', 1.08525::numeric, 1000::numeric, 2.5::numeric, 'R must equal net ÷ risk.')) c(name, stop, risk, r, message) loop
    msg := null;
    begin
      perform public.save_review(review || jsonb_build_object('tradeId', t_ns, 'stop', jsonb_build_object('stop', tc.stop, 'risk', tc.risk, 'r', tc.r, 'plannedR', null)), v);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.message then raise exception 'FAILED: stop %, (%)', tc.name, msg; end if;
  end loop;
  msg := null;
  begin
    perform public.save_review(review || jsonb_build_object('tradeId', t_ns, 'emotion', 'Happy', 'stop', jsonb_build_object('stop', 1.08525, 'risk', 1000, 'r', 1.95, 'plannedR', 2)), v);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'That emotion isn''t one of the twelve.' or (select r_status from public.trades where id = t_ns) <> 'no-stop' then
    raise exception 'FAILED: a refused review kept its stop (%)', msg;
  end if;
  v := public.save_review(review || jsonb_build_object('tradeId', t_ns, 'stop', jsonb_build_object('stop', 1.08525, 'risk', 1000, 'r', 1.95, 'plannedR', 2)), v);
  if (select r_status || '/' || result || '/' || r || '/' || hand_edited from public.trades where id = t_ns) <> 'ok/win/1.95/true'
    or not exists (select 1 from public.trade_reviews where trade_id = t_ns) then
    raise exception 'FAILED: the stop and its grade were not stored together';
  end if;
  msg := null;
  begin
    perform public.save_review(review || jsonb_build_object('tradeId', t_ns, 'stop', jsonb_build_object('stop', 1.08525, 'risk', 1000, 'r', 1.95, 'plannedR', 2)), v);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This trade already has its stop.' then raise exception 'FAILED: a stop was set twice (%)', msg; end if;

  -- The risk-cap tag: needs settings, a Mistakes tag; it can be cleared.
  msg := null;
  begin
    perform public.set_risk_cap_tag(mt);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Save your Risk settings first.' then raise exception 'FAILED: a cap tag without settings (%)', msg; end if;
  perform set_config('role', 'postgres', true);
  insert into public.trading_settings (user_id, time_zone) values (a, 'Europe/London');
  perform set_config('role', 'authenticated', true);
  select rev into v from public.trading_settings where user_id = a;
  msg := null;
  begin
    perform public.set_risk_cap_tag(st);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Pick a tag from your Mistakes category.' then raise exception 'FAILED: a setup tag became the cap tag (%)', msg; end if;
  perform public.set_risk_cap_tag(mt);
  if (select risk_cap_mistake_tag_id from public.trading_settings where user_id = a) is distinct from mt
    or (select rev from public.trading_settings where user_id = a) <> v then
    raise exception 'FAILED: the cap tag was not stored, or it moved the settings rev';
  end if;
  perform public.set_risk_cap_tag(null);

  -- Q134 and Undo: a graded import keeps its grade when new closes join (marked), and its Undo refuses.
  imp := public.import_trades(jsonb_build_object('accountId', acc, 'fileName', 'p1.csv', 'blocked', 0, 'trades', jsonb_build_array(
    good || jsonb_build_object('id', gen_random_uuid(), 'positionId', '9200001', 'modelId', null, 'gross', 1000, 'net', 975, 'risk', 500,
      'legs', jsonb_build_array(
        jsonb_build_object('side', 'sell', 'at', '2026-11-18T12:00:00Z', 'price', 1.08425, 'lots', 5, 'commission', 12.5, 'swap', 0),
        jsonb_build_object('side', 'buy', 'at', '2026-11-18T12:30:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '9200001|a|5'))))));
  select id, rev into t_x, v from public.trades where position_id = '9200001';
  v := public.save_review(review || jsonb_build_object('tradeId', t_x), v);
  if (select model_id from public.trades where id = t_x) is distinct from mdl then raise exception 'FAILED: grading did not give the import its model'; end if;
  msg := null;
  begin
    perform public.undo_import(imp);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A trade from this import was changed since. Undo isn''t possible.' then raise exception 'FAILED: undo removed a graded trade (%)', msg; end if;
  perform public.import_trades(jsonb_build_object('accountId', acc, 'fileName', 'p2.csv', 'blocked', 0, 'trades', jsonb_build_array(
    good || jsonb_build_object('id', gen_random_uuid(), 'positionId', '9200001', 'modelId', mdl,
      'legs', jsonb_build_array(
        jsonb_build_object('side', 'sell', 'at', '2026-11-18T12:00:00Z', 'price', 1.08425, 'lots', 10, 'commission', 25, 'swap', 0),
        jsonb_build_object('side', 'buy', 'at', '2026-11-18T12:30:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '9200001|a|5'),
        jsonb_build_object('side', 'buy', 'at', '2026-11-18T13:00:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '9200001|b|5'))))));
  if not exists (select 1 from public.trade_reviews where trade_id = t_x)
    or (select graded_lots from public.trade_reviews where trade_id = t_x) <> 5
    or (select lots from public.trades where id = t_x) <> 10 then
    raise exception 'FAILED: new closes lost the grade, or its figures as graded';
  end if;
  -- A graded trade keeps its stop and target on a merge, as a hand-set stop: new closes that show
  -- another stop refuse that one position by its Position ID (the app sends the kept stop back),
  -- never the whole file on the graded-trade guard; sent back, they join.
  msg := null;
  begin
    perform public.import_trades(jsonb_build_object('accountId', acc, 'fileName', 'p3.csv', 'blocked', 0, 'trades', jsonb_build_array(
      good || jsonb_build_object('id', gen_random_uuid(), 'positionId', '9200001', 'modelId', mdl, 'stop', null, 'noStop', true,
        'risk', null, 'r', null, 'rStatus', 'no-stop', 'plannedR', null,
        'legs', jsonb_build_array(
          jsonb_build_object('side', 'sell', 'at', '2026-11-18T12:00:00Z', 'price', 1.08425, 'lots', 15, 'commission', 37.5, 'swap', 0),
          jsonb_build_object('side', 'buy', 'at', '2026-11-18T12:30:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '9200001|a|5'),
          jsonb_build_object('side', 'buy', 'at', '2026-11-18T13:00:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '9200001|b|5'),
          jsonb_build_object('side', 'buy', 'at', '2026-11-18T13:30:00Z', 'price', 1.08225, 'lots', 5, 'commission', 12.5, 'swap', 0, 'dedupeKey', '9200001|c|5'))))));
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Position 9200001: keep the stop and target set on it.' then
    raise exception 'FAILED: a merge dropped a graded trade''s stop, or refused it without its position (%)', msg;
  end if;
  if (select count(*) from public.trade_legs where trade_id = t_x) <> 3 or (select stop from public.trades where id = t_x) <> 1.08525 then
    raise exception 'FAILED: a refused merge changed the graded trade';
  end if;

  -- User B sees none of A's grades and can't write them.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('role', 'postgres', true);
  insert into public.grading_drafts (user_id, trade_id, body) values (a, t1, '{}') on conflict do nothing;
  dr := (select rev from public.grading_drafts where user_id = a and trade_id = t1);
  perform set_config('role', 'authenticated', true);
  if exists (select 1 from public.grading_drafts) then raise exception 'FAILED: B could read A''s grading draft'; end if;
  ok := false;
  begin
    perform public.save_grading_draft(t1, '{}', dr);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: B could write A''s grading draft'; end if;
  perform public.delete_grading_draft(t1, dr);
  perform set_config('role', 'postgres', true);
  if not exists (select 1 from public.grading_drafts where trade_id = t1) then raise exception 'FAILED: B could delete A''s grading draft'; end if;
  perform set_config('role', 'authenticated', true);
  if exists (select 1 from public.trade_reviews) or exists (select 1 from public.trade_rule_results) or exists (select 1 from public.trade_tags) then
    raise exception 'FAILED: B can read A''s grades';
  end if;
  ok := false;
  begin
    perform public.save_review(review, 1);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: B could grade A''s trade'; end if;


  -- Not signed in.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  ok := false;
  begin
    perform public.save_review(review, 1);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could call save_review'; end if;
  ok := false;
  begin
    perform public.save_grading_draft(t1, '{}', 0);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could call save_grading_draft'; end if;
  ok := false;
  begin
    perform public.delete_grading_draft(t1, 1);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could call delete_grading_draft'; end if;
  ok := false;
  begin
    select count(*) into n from public.trade_reviews;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could read reviews'; end if;

  -- Removing a user takes their grades with them.
  perform set_config('role', 'postgres', true);
  delete from auth.users where id in (a, b);
  if exists (select 1 from public.trade_reviews where user_id in (a, b)) or exists (select 1 from public.trade_tags where user_id in (a, b))
    or exists (select 1 from public.trade_rule_results where user_id in (a, b))
    or exists (select 1 from public.grading_drafts where user_id in (a, b)) then
    raise exception 'FAILED: grades survived their user';
  end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
