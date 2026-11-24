-- Checks for migration 0012 (models and taxonomy, versioned). One DO block: it creates two throwaway
-- users, runs every check, then ALWAYS raises an exception, so Postgres rolls everything back and
-- nothing is kept. The payload is small on purpose: the seed's content is checked by Vitest
-- (packages/core/src/strategy/strategy.test.ts).
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/strategies_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.
-- Any other message, including one starting FAILED:, is a failure.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  payload jsonb := $json${
    "taxonomy": {"source": "check", "categories": [
      {"key": "mistakes", "label": "Mistakes", "description": null, "src": "check", "models": null, "sort": 1,
       "tags": [{"value": "wrong trigger", "description": "Trigger doesn't match", "aliases": [], "setup_model": null,
                 "pick_group": null, "pick_required": null, "models": null, "sort": 1},
                {"value": "dual sweep violation", "description": null, "aliases": [], "setup_model": null,
                 "pick_group": null, "pick_required": null, "models": ["slq", "smc 2.0"], "sort": 2}]},
      {"key": "setups", "label": "Setups", "description": null, "src": "check", "models": null, "sort": 2,
       "tags": [{"value": "pro trend", "description": null, "aliases": ["old name"], "setup_model": "slq",
                 "pick_group": "slq trend", "pick_required": true, "models": ["slq"], "sort": 1}]}
    ]},
    "strategies": [
      {"model": "slq", "name": "SLQ", "sort": 1, "source": "check",
       "criteria": [{"star": 1, "criterion": "one"}, {"star": 2, "criterion": "two"}, {"star": 3, "criterion": "three"},
                    {"star": 4, "criterion": "four"}, {"star": 5, "criterion": "five"}],
       "auto_fails": [{"key": "wrong-trigger", "label": "Wrong trigger", "mistake_tag": "wrong trigger", "sort": 1}],
       "rule_groups": [{"title": "Bias", "sort": 1, "rules": [{"title": "Bias written", "outcome_scope": "always", "sort": 1}]}]},
      {"model": "smc", "name": "Traditional SMC", "sort": 2, "source": "check",
       "criteria": [{"star": 1, "criterion": "one"}, {"star": 2, "criterion": "two"}, {"star": 3, "criterion": "three"},
                    {"star": 4, "criterion": "four"}, {"star": 5, "criterion": "five"}],
       "auto_fails": [], "rule_groups": []},
      {"model": "smc 2.0", "name": "SMC 2.0", "sort": 3, "source": "check",
       "criteria": [{"star": 1, "criterion": "one"}, {"star": 2, "criterion": "two"}, {"star": 3, "criterion": "three"},
                    {"star": 4, "criterion": "four"}, {"star": 5, "criterion": "five"}],
       "auto_fails": [], "rule_groups": []}
    ]
  }$json$;
  slq uuid;
  smc uuid;
  smc_draft uuid;
  v1 uuid;
  v1_group uuid;
  draft uuid;
  again uuid;
  tax1 uuid;
  tax_draft uuid;
  published jsonb;
  t text;
  n integer;
  ok boolean;
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');

  -- User A: seeding ----------------------------------------------------------------------------
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- A bad payload is refused and leaves nothing behind.
  begin
    perform public.seed_strategies(jsonb_set(payload, '{strategies}', (payload -> 'strategies') - 2));
    raise exception 'FAILED: a seed with two models was accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.seed_strategies(jsonb_set(payload, '{strategies,0,criteria}', (payload #> '{strategies,0,criteria}') - 4));
    raise exception 'FAILED: a seed with four stars was accepted';
  exception when invalid_parameter_value then null; end;
  -- Dual sweep is not an automatic fail on Traditional SMC (audit_rubric §1).
  begin
    perform public.seed_strategies(jsonb_set(payload, '{strategies,1,auto_fails}',
      '[{"key": "dual-sweep", "label": "Dual sweep", "mistake_tag": "dual sweep violation", "sort": 1}]'::jsonb));
    raise exception 'FAILED: a seed with dual sweep on Traditional SMC was accepted';
  exception when invalid_parameter_value then null; end;
  -- A fail's Mistakes tag must be in the taxonomy (Q18).
  begin
    perform public.seed_strategies(jsonb_set(payload, '{strategies,0,auto_fails,0,mistake_tag}', '"not a tag"'::jsonb));
    raise exception 'FAILED: a seed with an unknown Mistakes tag was accepted';
  exception when invalid_parameter_value then null; end;
  -- A Setups tag must name its model.
  begin
    perform public.seed_strategies(jsonb_set(payload, '{taxonomy,categories,1,tags,0,setup_model}', 'null'::jsonb));
    raise exception 'FAILED: a seed with a Setups tag and no model was accepted';
  exception when invalid_parameter_value then null; end;
  select count(*) into n from public.strategies;
  if n <> 0 then raise exception 'FAILED: a refused seed left % models', n; end if;

  perform public.seed_strategies(payload);
  perform public.seed_strategies(payload);
  select count(*) into n from public.strategies;
  if n <> 3 then raise exception 'FAILED: seeding should give 3 models once, got %', n; end if;
  select count(*) into n from public.strategy_versions where status = 'published' and number = 1;
  if n <> 3 then raise exception 'FAILED: each model should have a published version 1, got %', n; end if;
  select count(*) into n from public.taxonomy_versions;
  if n <> 1 then raise exception 'FAILED: seeding should give 1 taxonomy once, got %', n; end if;
  select count(*) into n from public.tags;
  if n <> 3 then raise exception 'FAILED: expected 3 tags, got %', n; end if;
  select count(*) into n from public.tags where value = 'pro trend' and models = array['slq'] and aliases = array['old name'] and pick_required;
  if n <> 1 then raise exception 'FAILED: the tag arrays or pick were not seeded'; end if;

  -- A renamed model never comes back.
  update public.strategies set name = 'Session Liquidity' where model = 'slq';
  perform public.seed_strategies(payload);
  select count(*) into n from public.strategies;
  if n <> 3 then raise exception 'FAILED: a renamed model came back, % models', n; end if;

  select id into slq from public.strategies where model = 'slq';
  select id into v1 from public.strategy_versions where strategy_id = slq and number = 1;
  select id into v1_group from public.rule_groups where version_id = v1;
  select id into tax1 from public.taxonomy_versions;

  -- The lock: nothing in a published version changes ----------------------------------------
  -- RLS lets A's own rows through, so the trigger must refuse each change. A change that hit no row
  -- would pass silently, so every check below expects the error.
  ok := false;
  begin
    update public.rubric_criteria set criterion = 'changed' where version_id = v1 and star = 2;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a published criterion was changed'; end if;

  ok := false;
  begin
    update public.auto_fail_rules set label = 'changed' where version_id = v1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a published automatic fail was changed'; end if;

  ok := false;
  begin
    delete from public.auto_fail_rules where version_id = v1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a published automatic fail was deleted'; end if;

  ok := false;
  begin
    insert into public.auto_fail_rules (version_id, key, label, mistake_tag) values (v1, 'dual-sweep', 'Dual sweep', 'dual sweep violation');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: an automatic fail was added to a published version'; end if;

  ok := false;
  begin
    insert into public.rules (version_id, group_id, title) values (v1, v1_group, 'New rule');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a rule was added to a published version'; end if;

  ok := false;
  begin
    delete from public.rule_groups where id = v1_group;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a published rule group was deleted'; end if;

  ok := false;
  begin
    update public.rule_groups set title = 'Changed' where id = v1_group;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a published rule group was changed'; end if;

  ok := false;
  begin
    update public.rules set outcome_scope = 'winner' where version_id = v1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a published rule was changed'; end if;

  ok := false;
  begin
    delete from public.rules where version_id = v1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a published rule was deleted'; end if;

  ok := false;
  begin
    insert into public.tag_categories (taxonomy_version_id, key, label) values (tax1, 'extra', 'Extra');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a category was added to a published taxonomy'; end if;

  ok := false;
  begin
    update public.tags set description = 'changed' where taxonomy_version_id = tax1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a published tag was changed'; end if;

  ok := false;
  begin
    delete from public.tag_categories where taxonomy_version_id = tax1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a published category was deleted'; end if;

  ok := false;
  begin
    insert into public.tags (taxonomy_version_id, category_id, value)
    select tax1, id, 'late entry' from public.tag_categories where key = 'mistakes';
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a tag was added to a published taxonomy'; end if;

  -- Users can't create, publish, renumber or delete versions themselves.
  begin
    update public.strategy_versions set status = 'draft', number = null, published_at = null where id = v1;
    raise exception 'FAILED: a user changed a version''s status';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.strategy_versions (strategy_id, status, number, published_at) values (slq, 'published', 9, now());
    raise exception 'FAILED: a user added a published version';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.strategy_versions where id = v1;
    raise exception 'FAILED: a user deleted a version';
  exception when insufficient_privilege then null; end;
  begin
    update public.strategies set model = 'smc' where id = slq;
    raise exception 'FAILED: a user changed a model''s type';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.rubric_criteria (version_id, star, criterion) values (v1, 1, 'x');
    raise exception 'FAILED: a user added a criterion row';
  exception when insufficient_privilege then null; end;
  begin
    update public.strategies set user_id = b where id = slq;
    raise exception 'FAILED: a user moved a model to another user';
  exception when insufficient_privilege then null; end;

  -- The grants stop users first, so check the version lock itself as the owner.
  perform set_config('role', 'postgres', true);
  ok := false;
  begin
    update public.strategy_versions set change_note = 'rewritten' where id = v1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: the owner changed a published model version'; end if;
  ok := false;
  begin
    delete from public.strategy_versions where id = v1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: the owner deleted a published model version'; end if;
  ok := false;
  begin
    update public.taxonomy_versions set status = 'draft', number = null, published_at = null where id = tax1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: the owner changed a published taxonomy'; end if;
  ok := false;
  begin
    delete from public.taxonomy_versions where id = tax1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: the owner deleted a published taxonomy'; end if;
  ok := false;
  begin
    update public.rubric_criteria set criterion = 'by the owner' where version_id = v1 and star = 1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: the owner changed a published criterion'; end if;
  perform set_config('role', 'authenticated', true);

  -- Drafts ------------------------------------------------------------------------------------
  draft := public.start_draft(slq);
  again := public.start_draft(slq);
  if draft <> again then raise exception 'FAILED: a second draft was started'; end if;
  select count(*) into n from public.rubric_criteria where version_id = draft;
  if n <> 5 then raise exception 'FAILED: the draft should copy 5 criteria, got %', n; end if;
  select count(*) into n from public.auto_fail_rules where version_id = draft;
  if n <> 1 then raise exception 'FAILED: the draft should copy the automatic fail, got %', n; end if;
  select count(*) into n from public.rules where version_id = draft and group_id <> v1_group;
  if n <> 1 then raise exception 'FAILED: the draft should copy the checklist into its own group, got %', n; end if;

  update public.rubric_criteria set criterion = 'two, reworded' where version_id = draft and star = 2;
  insert into public.auto_fail_rules (version_id, key, label, mistake_tag) values (draft, 'dual-sweep', 'Dual sweep', 'dual sweep violation');
  insert into public.rules (version_id, group_id, title, outcome_scope)
  select draft, id, 'Window respected', 'winner' from public.rule_groups where version_id = draft;

  -- Check constraints.
  ok := false;
  begin
    insert into public.rules (version_id, group_id, title, outcome_scope)
    select draft, id, 'Bad scope', 'sometimes' from public.rule_groups where version_id = draft;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a rule with an unknown outcome scope was accepted'; end if;

  ok := false;
  begin
    insert into public.auto_fail_rules (version_id, key, label, mistake_tag) values (draft, 'made-up', 'x', 'wrong trigger');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: an automatic fail with an unknown key was accepted'; end if;

  -- A rule title is unique within its group, ignoring case.
  ok := false;
  begin
    insert into public.rules (version_id, group_id, title)
    select draft, id, 'BIAS WRITTEN' from public.rule_groups where version_id = draft;
  exception when unique_violation then ok := true; end;
  if not ok then raise exception 'FAILED: two rules with one title were accepted'; end if;

  -- Columns that are not granted can't be changed, even on A's own rows.
  begin
    update public.tag_categories set key = 'renamed' where taxonomy_version_id = tax1;
    raise exception 'FAILED: a user changed a category key';
  exception when insufficient_privilege then null; end;
  begin
    update public.auto_fail_rules set user_id = b where version_id = draft;
    raise exception 'FAILED: a user reassigned a row to another user';
  exception when insufficient_privilege then null; end;

  -- A rule can't sit in a group of another version.
  ok := false;
  begin
    insert into public.rules (version_id, group_id, title) values (draft, v1_group, 'Cross version');
  exception when foreign_key_violation then ok := true; when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a draft rule was put in a published group'; end if;

  -- Publishing needs a note and five filled criteria.
  ok := false;
  begin
    perform public.publish_draft(draft, '  ');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a version was published with no change note'; end if;

  update public.rubric_criteria set criterion = '' where version_id = draft and star = 5;
  ok := false;
  begin
    perform public.publish_draft(draft, 'Star II reworded');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a version with four criteria was published'; end if;
  update public.rubric_criteria set criterion = 'five' where version_id = draft and star = 5;

  -- A fail's Mistakes tag must be in the latest published taxonomy (Q18).
  update public.auto_fail_rules set mistake_tag = 'not a tag' where version_id = draft and key = 'dual-sweep';
  ok := false;
  begin
    perform public.publish_draft(draft, 'Star II reworded');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a fail with an unknown Mistakes tag was published'; end if;
  update public.auto_fail_rules set mistake_tag = 'dual sweep violation' where version_id = draft and key = 'dual-sweep';

  -- Dual sweep is not an automatic fail on Traditional SMC (audit_rubric §1).
  select id into smc from public.strategies where model = 'smc';
  smc_draft := public.start_draft(smc);
  insert into public.auto_fail_rules (version_id, key, label, mistake_tag) values (smc_draft, 'dual-sweep', 'Dual sweep', 'dual sweep violation');
  ok := false;
  begin
    perform public.publish_draft(smc_draft, 'Dual sweep added');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: dual sweep was published on Traditional SMC'; end if;
  perform public.discard_draft(smc_draft);

  published := public.publish_draft(draft, 'Star II reworded');
  if (published ->> 'number')::int <> 2 or (published ->> 'id')::uuid <> draft then
    raise exception 'FAILED: publishing should give version 2, got %', published;
  end if;
  select criterion into t from public.rubric_criteria where version_id = v1 and star = 2;
  if t <> 'two' then raise exception 'FAILED: version 1 changed to "%"', t; end if;
  select count(*) into n from public.auto_fail_rules where version_id = v1;
  if n <> 1 then raise exception 'FAILED: version 1 gained an automatic fail'; end if;

  ok := false;
  begin
    perform public.publish_draft(draft, 'again');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a version was published twice'; end if;

  ok := false;
  begin
    update public.rubric_criteria set criterion = 'after publish' where version_id = draft and star = 1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: version 2 changed after it was published'; end if;

  -- A new draft starts from version 2, and can be discarded.
  draft := public.start_draft(slq);
  select criterion into t from public.rubric_criteria where version_id = draft and star = 2;
  if t <> 'two, reworded' then raise exception 'FAILED: the new draft did not start from version 2'; end if;
  perform public.discard_draft(draft);
  select count(*) into n from public.strategy_versions where strategy_id = slq;
  if n <> 2 then raise exception 'FAILED: discarding should leave 2 versions, got %', n; end if;
  ok := false;
  begin
    perform public.discard_draft(v1);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: a published version was discarded'; end if;

  -- The same unknown-tag refusal on another model (Traditional SMC).
  smc_draft := public.start_draft(smc);
  insert into public.auto_fail_rules (version_id, key, label, mistake_tag)
  values (smc_draft, 'wrong-trigger', 'Wrong trigger', 'not a tag');
  ok := false;
  begin
    perform public.publish_draft(smc_draft, 'Unknown tag');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a fail with an unknown Mistakes tag was published on Traditional SMC'; end if;
  perform public.discard_draft(smc_draft);

  -- A published taxonomy version can't be discarded.
  ok := false;
  begin
    perform public.discard_taxonomy_draft(tax1);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: a published taxonomy version was discarded'; end if;

  -- Taxonomy drafts.
  tax_draft :=public.start_taxonomy_draft();
  if public.start_taxonomy_draft() <> tax_draft then raise exception 'FAILED: a second taxonomy draft was started'; end if;
  select count(*) into n from public.tags where taxonomy_version_id = tax_draft;
  if n <> 3 then raise exception 'FAILED: the taxonomy draft should copy 3 tags, got %', n; end if;

  -- A Mistakes tag an automatic fail adds can't be dropped (SLQ version 2 uses "wrong trigger").
  delete from public.tags where taxonomy_version_id = tax_draft and value = 'wrong trigger';
  ok := false;
  begin
    perform public.publish_taxonomy_draft(tax_draft, 'Dropped wrong trigger');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a taxonomy dropped a Mistakes tag a fail uses'; end if;
  insert into public.tags (taxonomy_version_id, category_id, value)
  select tax_draft, id, 'wrong trigger' from public.tag_categories where taxonomy_version_id = tax_draft and key = 'mistakes';

  -- A pick group is either required or optional.
  insert into public.tags (taxonomy_version_id, category_id, value, setup_model, pick_group, pick_required)
  select tax_draft, id, 'counter trend', 'slq', 'slq trend', false from public.tag_categories where taxonomy_version_id = tax_draft and key = 'setups';
  ok := false;
  begin
    perform public.publish_taxonomy_draft(tax_draft, 'Mixed pick group');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a pick group with mixed required flags was published'; end if;
  delete from public.tags where taxonomy_version_id = tax_draft and value = 'counter trend';

  -- No model listed twice.
  update public.tags set models = array['slq', 'slq'] where taxonomy_version_id = tax_draft and value = 'pro trend';
  ok := false;
  begin
    perform public.publish_taxonomy_draft(tax_draft, 'Model twice');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a tag listing a model twice was published'; end if;
  update public.tags set models = array['slq'] where taxonomy_version_id = tax_draft and value = 'pro trend';

  insert into public.tags (taxonomy_version_id, category_id, value)
  select tax_draft, id, 'late entry' from public.tag_categories where taxonomy_version_id = tax_draft and key = 'mistakes';
  published := public.publish_taxonomy_draft(tax_draft, 'Added late entry');
  if (published ->> 'number')::int <> 2 then raise exception 'FAILED: the taxonomy should be version 2, got %', published; end if;
  select count(*) into n from public.tags where taxonomy_version_id = tax1;
  if n <> 3 then raise exception 'FAILED: taxonomy version 1 changed'; end if;
  tax_draft := public.start_taxonomy_draft();
  perform public.discard_taxonomy_draft(tax_draft);
  -- Leave a taxonomy draft open too, for user B to try.
  tax_draft := public.start_taxonomy_draft();

  -- Leave a draft open, for user B to try.
  draft := public.start_draft(slq);

  -- User B sees and changes nothing of A's ----------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);

  select count(*) into n from public.strategies;
  if n <> 0 then raise exception 'FAILED: user B sees % of A''s models', n; end if;
  select count(*) into n from public.strategy_versions;
  if n <> 0 then raise exception 'FAILED: user B sees A''s versions'; end if;
  select count(*) into n from public.rubric_criteria;
  if n <> 0 then raise exception 'FAILED: user B sees A''s criteria'; end if;
  select count(*) into n from public.tags;
  if n <> 0 then raise exception 'FAILED: user B sees A''s tags'; end if;

  update public.rubric_criteria set criterion = 'by B' where version_id = draft;
  update public.strategies set name = 'by B' where id = slq;
  delete from public.auto_fail_rules where version_id = draft;

  ok := false;
  begin
    perform public.publish_draft(draft, 'by B');
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B published A''s draft'; end if;
  ok := false;
  begin
    perform public.start_draft(slq);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B started a draft of A''s model'; end if;
  ok := false;
  begin
    perform public.discard_draft(draft);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B discarded A''s draft'; end if;

  -- B can't attach a row to A's draft.
  ok := false;
  begin
    insert into public.auto_fail_rules (version_id, key, label, mistake_tag) values (draft, 'no-dxy-confirmation', 'x', 'x');
  exception when foreign_key_violation then ok := true; when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: user B added a row to A''s draft'; end if;

  -- B can't write a row as A, or reassign a row to A.
  ok := false;
  begin
    insert into public.auto_fail_rules (user_id, version_id, key, label, mistake_tag)
    values (a, draft, 'no-dxy-confirmation', 'x', 'x');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: user B wrote a row as user A'; end if;

  -- B can't add a category to A's open taxonomy draft.
  ok := false;
  begin
    insert into public.tag_categories (taxonomy_version_id, key, label) values (tax_draft, 'extra', 'Extra');
  exception when foreign_key_violation then ok := true; when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: user B added a category to A''s taxonomy draft'; end if;

  -- B can't publish or discard A's taxonomy versions, and sees none of A's tables.
  ok := false;
  begin
    perform public.publish_taxonomy_draft(tax1, 'by B');
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B published A''s taxonomy'; end if;
  ok := false;
  begin
    perform public.discard_taxonomy_draft(tax1);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B discarded A''s taxonomy'; end if;
  select count(*) into n from public.taxonomy_versions;
  if n <> 0 then raise exception 'FAILED: user B sees A''s taxonomy versions'; end if;
  select count(*) into n from public.tag_categories;
  if n <> 0 then raise exception 'FAILED: user B sees A''s categories'; end if;
  select count(*) into n from public.rule_groups;
  if n <> 0 then raise exception 'FAILED: user B sees A''s rule groups'; end if;
  select count(*) into n from public.rules;
  if n <> 0 then raise exception 'FAILED: user B sees A''s rules'; end if;
  select count(*) into n from public.auto_fail_rules;
  if n <> 0 then raise exception 'FAILED: user B sees A''s automatic fails'; end if;

  -- B's own seed is separate.
  perform public.seed_strategies(payload);
  select count(*) into n from public.strategies;
  if n <> 3 then raise exception 'FAILED: user B should have their own 3 models, got %', n; end if;

  -- Back as A: B's writes did nothing.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.rubric_criteria where criterion = 'by B';
  if n <> 0 then raise exception 'FAILED: user B changed A''s criteria'; end if;
  select count(*) into n from public.strategies where name = 'by B';
  if n <> 0 then raise exception 'FAILED: user B renamed A''s model'; end if;
  select count(*) into n from public.auto_fail_rules where version_id = draft;
  if n <> 2 then raise exception 'FAILED: user B deleted A''s automatic fails'; end if;

  -- Anon can run nothing -----------------------------------------------------------------------
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);

  begin
    perform 1 from public.strategies;
    raise exception 'FAILED: anon read strategies';
  exception when insufficient_privilege then null; end;
  begin
    perform public.seed_strategies(payload);
    raise exception 'FAILED: anon ran the seed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.start_draft(slq);
    raise exception 'FAILED: anon ran start_draft';
  exception when insufficient_privilege then null; end;
  begin
    perform public.publish_draft(draft, 'x');
    raise exception 'FAILED: anon ran publish_draft';
  exception when insufficient_privilege then null; end;
  begin
    perform public.discard_draft(draft);
    raise exception 'FAILED: anon ran discard_draft';
  exception when insufficient_privilege then null; end;
  begin
    perform public.start_taxonomy_draft();
    raise exception 'FAILED: anon ran start_taxonomy_draft';
  exception when insufficient_privilege then null; end;
  begin
    perform public.publish_taxonomy_draft(tax1, 'x');
    raise exception 'FAILED: anon ran publish_taxonomy_draft';
  exception when insufficient_privilege then null; end;
  begin
    perform public.discard_taxonomy_draft(tax1);
    raise exception 'FAILED: anon ran discard_taxonomy_draft';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.taxonomy_versions;
    raise exception 'FAILED: anon read taxonomy versions';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.auto_fail_rules;
    raise exception 'FAILED: anon read automatic fails';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.tags;
    raise exception 'FAILED: anon read tags';
  exception when insufficient_privilege then null; end;

  -- Signed-in users can't run the internal helpers.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin
    perform public.copy_taxonomy_rows(tax1, tax1, a);
    raise exception 'FAILED: a user ran copy_taxonomy_rows';
  exception when insufficient_privilege then null; end;
  begin
    perform public.strategy_version_problem(draft, a);
    raise exception 'FAILED: a user ran strategy_version_problem';
  exception when insufficient_privilege then null; end;
  begin
    perform public.taxonomy_version_problem(tax_draft, a);
    raise exception 'FAILED: a user ran taxonomy_version_problem';
  exception when insufficient_privilege then null; end;

  -- The whole user can still be removed, published versions and all.
  perform set_config('role', 'postgres', true);
  delete from auth.users where id in (a, b);
  select count(*) into n from public.strategy_versions where user_id in (a, b);
  if n <> 0 then raise exception 'FAILED: versions survived their user'; end if;
  select count(*) into n from public.tags where user_id in (a, b);
  if n <> 0 then raise exception 'FAILED: tags survived their user'; end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
