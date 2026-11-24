-- Checks for migrations 0012 (models and taxonomy, versioned), 0013 (save_draft, blank source on
-- new drafts) and 0014 (tag lineage, save_taxonomy_draft, Q55 in reverse at a taxonomy publish). One DO block: it creates two throwaway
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
                 "pick_group": "slq trend", "pick_required": true, "models": ["slq"], "sort": 1}]},
      {"key": "session", "label": "Session", "description": null, "src": "check", "models": null, "sort": 3, "tags": []}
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
  -- A whole model draft, as the editor sends it to save_draft (core StrategyContent).
  good jsonb := $json${
    "model": "slq",
    "criteria": {"1": "one, saved", "2": "two, saved", "3": "three", "4": "four", "5": "five"},
    "automaticFails": [{"key": "dual-sweep", "label": "Dual sweep, saved", "mistakeTag": "dual sweep violation"},
                       {"key": "wrong-trigger", "label": "Wrong trigger", "mistakeTag": "wrong trigger"}],
    "checklist": [{"title": "Entry", "rules": [{"title": "Limit order placed", "scope": "always"},
                                               {"title": "Held to target", "scope": "winner"}]},
                  {"title": "Bias", "rules": []}]
  }$json$;
  bad jsonb;
  saved text;
  v2 uuid;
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
  content jsonb;
  lin uuid;
  lin2 uuid;
  bads text[];
  msgs text[];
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
  exception when invalid_parameter_value then
    -- Q55 would refuse it too (the tag is SLQ and SMC 2.0 only), so check that this rule did.
    if sqlerrm <> 'Dual sweep is not an automatic fail on Traditional SMC' then
      raise exception 'FAILED: dual sweep on Traditional SMC was refused for another reason: %', sqlerrm;
    end if;
  end;
  -- Each fail adds only its own Mistakes tag (Q108/Q109, 0013).
  begin
    perform public.seed_strategies(jsonb_set(payload, '{strategies,0,auto_fails,0,mistake_tag}', '"not a tag"'::jsonb));
    raise exception 'FAILED: a seed with a fail adding another Mistakes tag was accepted';
  exception when invalid_parameter_value then
    if sqlerrm not like '%adds only the Mistakes tag "wrong trigger"%' then
      raise exception 'FAILED: the mispaired seed was refused for another reason: %', sqlerrm;
    end if;
  end;
  -- A fail's Mistakes tag must be in the taxonomy (Q18): this one has no "no dxy confirmation".
  begin
    perform public.seed_strategies(jsonb_set(payload, '{strategies,0,auto_fails}',
      '[{"key": "no-dxy-confirmation", "label": "No DXY", "mistake_tag": "no dxy confirmation", "sort": 1}]'::jsonb));
    raise exception 'FAILED: a seed with a Mistakes tag missing from the taxonomy was accepted';
  exception when invalid_parameter_value then
    if sqlerrm not like '%is not in the taxonomy%' then
      raise exception 'FAILED: the missing-tag seed was refused for another reason: %', sqlerrm;
    end if;
  end;
  -- A criterion is one line (Q107, 0013).
  begin
    perform public.seed_strategies(jsonb_set(payload, '{strategies,0,criteria,2,criterion}', to_jsonb('three' || chr(10) || 'more')));
    raise exception 'FAILED: a seed with a two-line criterion was accepted';
  exception when invalid_parameter_value then
    if sqlerrm not like '%one line%' then
      raise exception 'FAILED: the two-line seed was refused for another reason: %', sqlerrm;
    end if;
  end;
  -- ...and the tag must be used on the model (Q55, 0013): here "wrong trigger" is scoped to SLQ.
  begin
    perform public.seed_strategies(jsonb_set(jsonb_set(payload,
      '{taxonomy,categories,0,tags,0,models}', '["slq"]'::jsonb),
      '{strategies,1,auto_fails}', '[{"key": "wrong-trigger", "label": "Wrong trigger", "mistake_tag": "wrong trigger", "sort": 1}]'::jsonb));
    raise exception 'FAILED: a seed with an out-of-scope Mistakes tag on Traditional SMC was accepted';
  exception when invalid_parameter_value then
    if sqlerrm not like '%is not used on Traditional SMC%' then
      raise exception 'FAILED: the out-of-scope seed was refused for another reason: %', sqlerrm;
    end if;
  end;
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
  -- would pass silently, so every check below expects the error. Since 0013 users can't write a
  -- model version's rows at all, so those are checked as the owner (the trigger still fires).
  perform set_config('role', 'postgres', true);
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
  -- Since 0014 users can't write taxonomy rows either, so those are checked as the owner too.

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
    select tax1, id, 'late entry' from public.tag_categories where taxonomy_version_id = tax1 and key = 'mistakes';
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a tag was added to a published taxonomy'; end if;
  perform set_config('role', 'authenticated', true);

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
  -- Q104 (0013): a new draft has a blank source; version 1 keeps the seed's.
  select source into t from public.strategy_versions where id = draft;
  if t <> '' then raise exception 'FAILED: a new draft copied the source "%"', t; end if;
  select source into t from public.strategy_versions where id = v1;
  if t <> 'check' then raise exception 'FAILED: version 1 lost its source, got "%"', t; end if;
  select count(*) into n from public.rubric_criteria where version_id = draft;
  if n <> 5 then raise exception 'FAILED: the draft should copy 5 criteria, got %', n; end if;
  select count(*) into n from public.auto_fail_rules where version_id = draft;
  if n <> 1 then raise exception 'FAILED: the draft should copy the automatic fail, got %', n; end if;
  select count(*) into n from public.rules where version_id = draft and group_id <> v1_group;
  if n <> 1 then raise exception 'FAILED: the draft should copy the checklist into its own group, got %', n; end if;

  -- 0013: users can't write a model version's rows directly, even on their own draft; save_draft
  -- is the only way.
  begin
    update public.rubric_criteria set criterion = 'direct' where version_id = draft and star = 1;
    raise exception 'FAILED: a user changed a draft criterion directly';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.auto_fail_rules (version_id, key, label, mistake_tag) values (draft, 'dual-sweep', 'Dual sweep', 'dual sweep violation');
    raise exception 'FAILED: a user added a draft automatic fail directly';
  exception when insufficient_privilege then null; end;
  begin
    update public.auto_fail_rules set label = 'direct' where version_id = draft;
    raise exception 'FAILED: a user changed a draft automatic fail directly';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.auto_fail_rules where version_id = draft;
    raise exception 'FAILED: a user deleted a draft automatic fail directly';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.rule_groups (version_id, title) values (draft, 'Direct');
    raise exception 'FAILED: a user added a draft rule group directly';
  exception when insufficient_privilege then null; end;
  begin
    update public.rule_groups set title = 'Direct' where version_id = draft;
    raise exception 'FAILED: a user changed a draft rule group directly';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.rule_groups where version_id = draft;
    raise exception 'FAILED: a user deleted a draft rule group directly';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.rules (version_id, group_id, title)
    select draft, id, 'Direct' from public.rule_groups where version_id = draft;
    raise exception 'FAILED: a user added a draft rule directly';
  exception when insufficient_privilege then null; end;
  begin
    update public.rules set title = 'Direct' where version_id = draft;
    raise exception 'FAILED: a user changed a draft rule directly';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.rules where version_id = draft;
    raise exception 'FAILED: a user deleted a draft rule directly';
  exception when insufficient_privilege then null; end;
  select count(*) into n from public.rules where version_id = draft;
  if n <> 1 then raise exception 'FAILED: a refused direct write changed the draft''s rules, % left', n; end if;

  -- The table checks and the lock, as the owner (auth.uid() is still A).
  perform set_config('role', 'postgres', true);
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

  -- A rule can't sit in a group of another version.
  ok := false;
  begin
    insert into public.rules (version_id, group_id, title) values (draft, v1_group, 'Cross version');
  exception when foreign_key_violation then ok := true; when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a draft rule was put in a published group'; end if;
  perform set_config('role', 'authenticated', true);

  -- Since 0014 users can't write taxonomy rows at all (so these no longer test 0012's column grants),
  -- even on A's own rows.
  begin
    update public.tag_categories set key = 'renamed' where taxonomy_version_id = tax1;
    raise exception 'FAILED: a user changed a category key';
  exception when insufficient_privilege then null; end;
  begin
    update public.tags set user_id = b where taxonomy_version_id = tax1;
    raise exception 'FAILED: a user reassigned a row to another user';
  exception when insufficient_privilege then null; end;

  -- Publishing needs a note and five filled criteria.
  ok := false;
  begin
    perform public.publish_draft(draft, '  ');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a version was published with no change note'; end if;

  -- The draft edits below are made as the owner (users go through save_draft since 0013); publish
  -- runs as A.
  perform set_config('role', 'postgres', true);
  update public.rubric_criteria set criterion = '' where version_id = draft and star = 5;
  perform set_config('role', 'authenticated', true);
  ok := false;
  begin
    perform public.publish_draft(draft, 'Star II reworded');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a version with four criteria was published'; end if;
  perform set_config('role', 'postgres', true);
  update public.rubric_criteria set criterion = 'five' where version_id = draft and star = 5;

  -- Publish holds the 0013 rules even for rows save_draft never saw (written here as the owner).
  -- Q107: a criterion is one line.
  update public.rubric_criteria set criterion = 'five' || chr(13) || chr(10) || 'more' where version_id = draft and star = 5;
  perform set_config('role', 'authenticated', true);
  ok := false;
  begin
    perform public.publish_draft(draft, 'Star II reworded');
  exception when check_violation then ok := sqlerrm like '%one line%'; end;
  if not ok then raise exception 'FAILED: a two-line criterion was published'; end if;
  perform set_config('role', 'postgres', true);
  update public.rubric_criteria set criterion = 'five' where version_id = draft and star = 5;

  -- Q108/Q109: a fail adds only its own Mistakes tag, even one in the taxonomy and used on SLQ.
  update public.auto_fail_rules set mistake_tag = 'wrong trigger' where version_id = draft and key = 'dual-sweep';
  perform set_config('role', 'authenticated', true);
  ok := false;
  begin
    perform public.publish_draft(draft, 'Star II reworded');
  exception when check_violation then ok := sqlerrm like '%adds only the Mistakes tag "dual sweep violation"%'; end;
  if not ok then raise exception 'FAILED: a fail adding another fail''s Mistakes tag was published'; end if;
  perform set_config('role', 'postgres', true);
  update public.auto_fail_rules set mistake_tag = 'dual sweep violation' where version_id = draft and key = 'dual-sweep';
  perform set_config('role', 'authenticated', true);

  -- Dual sweep is not an automatic fail on Traditional SMC (audit_rubric §1). A draft may hold it
  -- (save_draft saves it, by design); publishing refuses it.
  select id into smc from public.strategies where model = 'smc';
  smc_draft := public.start_draft(smc);
  perform public.save_draft(smc_draft, $json${"model": "smc",
    "criteria": {"1": "one", "2": "two", "3": "three", "4": "four", "5": "five"},
    "automaticFails": [{"key": "dual-sweep", "label": "Dual sweep", "mistakeTag": "dual sweep violation"}],
    "checklist": []}$json$::jsonb);
  select count(*) into n from public.auto_fail_rules where version_id = smc_draft and key = 'dual-sweep';
  if n <> 1 then raise exception 'FAILED: an SMC draft with dual sweep was not saved'; end if;
  ok := false;
  begin
    perform public.publish_draft(smc_draft, 'Dual sweep added');
  exception when check_violation then ok := sqlerrm = 'Dual sweep is not an automatic fail on Traditional SMC'; end;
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
    perform public.save_draft(draft, good);
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: version 2 was saved over after it was published'; end if;
  perform set_config('role', 'postgres', true);
  ok := false;
  begin
    update public.rubric_criteria set criterion = 'after publish' where version_id = draft and star = 1;
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: version 2 changed after it was published'; end if;
  perform set_config('role', 'authenticated', true);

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

  -- save_draft (0013): a whole draft in one call ----------------------------------------------
  select id into v2 from public.strategy_versions where strategy_id = slq and number = 2;
  draft := public.start_draft(slq);

  -- A published version is refused and stays as it was.
  ok := false;
  begin
    perform public.save_draft(v1, good);
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: save_draft changed a published version'; end if;
  select criterion into t from public.rubric_criteria where version_id = v1 and star = 1;
  if t <> 'one' then raise exception 'FAILED: a refused save changed version 1'; end if;

  -- A valid save replaces the criteria, the fails and the checklist; sort is the position from 1.
  -- The draft started as a copy of version 2 (Bias: "Bias written", "Window respected").
  perform public.save_draft(draft, good);
  select string_agg(criterion, '|' order by star) into t from public.rubric_criteria where version_id = draft;
  if t is distinct from 'one, saved|two, saved|three|four|five' then
    raise exception 'FAILED: the saved criteria are "%"', t;
  end if;
  select string_agg(key || ':' || label || ':' || mistake_tag || ':' || sort, '|' order by sort) into t
  from public.auto_fail_rules where version_id = draft;
  if t is distinct from 'dual-sweep:Dual sweep, saved:dual sweep violation:1|wrong-trigger:Wrong trigger:wrong trigger:2' then
    raise exception 'FAILED: the saved automatic fails are "%"', t;
  end if;
  select string_agg(title || ':' || sort, '|' order by sort) into t from public.rule_groups where version_id = draft;
  if t is distinct from 'Entry:1|Bias:2' then raise exception 'FAILED: the saved groups are "%"', t; end if;
  select string_agg(g.title || '/' || r.title || ':' || r.outcome_scope || ':' || r.sort, '|' order by g.sort, r.sort) into t
  from public.rules r join public.rule_groups g on g.id = r.group_id where r.version_id = draft;
  if t is distinct from 'Entry/Limit order placed:always:1|Entry/Held to target:winner:2' then
    raise exception 'FAILED: the saved rules are "%"', t;
  end if;

  -- All or nothing: every bad payload is refused and the draft stays exactly as saved. The shape
  -- errors are caught before any write; the last six fail only inside the writes (the criteria
  -- update, the fails insert, a group insert, and the very last rules insert, after everything else
  -- was rewritten). The snapshot holds the row ids, which a delete-and-insert would change, so a
  -- half-applied save is caught even when it rewrote the same text.
  select concat_ws(' # ',
    (select string_agg(star || criterion, '|' order by star) from public.rubric_criteria where version_id = draft),
    (select string_agg(id || key || label || mistake_tag || sort, '|' order by sort) from public.auto_fail_rules where version_id = draft),
    (select string_agg(id || title || sort, '|' order by sort) from public.rule_groups where version_id = draft),
    (select string_agg(id || title || outcome_scope || sort, '|' order by title) from public.rules where version_id = draft))
  into saved;
  n := 0;
  foreach bad in array array[
    null::jsonb,                                                          -- no content
    '[]'::jsonb,                                                          -- not an object
    good || '{"extra": 1}'::jsonb,                                        -- an unknown field
    good || '{"model": "smc"}'::jsonb,                                    -- another model's content
    good || '{"model": null}'::jsonb,                                     -- a model that is not text
    good - 'criteria'::text,                                              -- no criteria
    jsonb_set(good, '{criteria}', '[]'),                                  -- criteria that are not an object
    jsonb_set(good, '{criteria}', '"five stars"'),                        -- criteria that are a string
    good #- '{criteria,5}'::text[],                                       -- a star missing
    jsonb_set(good, '{criteria,6}', '"six"'),                             -- a star too many
    jsonb_set(good, '{criteria,3}', '3'),                                 -- a criterion that is not text
    good - 'automaticFails'::text,                                        -- no automatic fails
    jsonb_set(good, '{automaticFails}', '[1]'),                           -- a fail that is not an object
    jsonb_set(good, '{automaticFails}', '[null]'),                        -- a fail that is null
    jsonb_set(good, '{automaticFails,0,key}', '"made-up"'),               -- an unknown fail
    jsonb_set(good, '{automaticFails,1}', good #> '{automaticFails,0}'),  -- a fail listed twice (both well paired)
    jsonb_set(good, '{automaticFails,0,extra}', 'true'),                  -- an unknown field on a fail
    good #- '{automaticFails,0,mistakeTag}'::text[],                      -- a fail with no Mistakes tag
    good - 'checklist'::text,                                             -- no checklist
    jsonb_set(good, '{checklist}', '[null]'),                             -- a group that is null
    jsonb_set(good, '{checklist}', '["Entry"]'),                          -- a group that is a string
    good #- '{checklist,1,rules}'::text[],                                -- a group with no rules list
    jsonb_set(good, '{checklist,0,rules}', '[1]'),                        -- a rule that is not an object
    jsonb_set(good, '{checklist,0,rules,1,scope}', '"sometimes"'),        -- an unknown outcome scope
    jsonb_set(good, '{checklist,0,rules,1,scope}', 'null'),               -- a rule with no scope
    jsonb_set(good, '{checklist,0,rules,1,title}', '"LIMIT ORDER PLACED"'), -- two rules with one title
    jsonb_set(good, '{checklist,1,title}', '"entry"'),                    -- two groups with one title
    jsonb_set(good, '{criteria,2}', to_jsonb('two' || chr(10) || 'more')), -- a criterion on two lines (Q107)
    jsonb_set(good, '{criteria,4}', to_jsonb('four' || chr(13))),         -- a stray carriage return (Q107)
    jsonb_set(good, '{automaticFails,1,mistakeTag}', '"no dxy confirmation"'), -- another fail's tag (Q108)
    jsonb_set(good, '{automaticFails,0,mistakeTag}', '"wrong trigger"'),  -- another fail's tag, in scope (Q108)
    jsonb_set(good, '{checklist}',
      (select jsonb_agg(jsonb_build_object('title', 'Group ' || i, 'rules', '[]'::jsonb)) from generate_series(1, 51) i)), -- 51 groups
    jsonb_set(good, '{checklist,1,rules}',
      (select jsonb_agg(jsonb_build_object('title', 'Rule ' || i, 'scope', 'always')) from generate_series(1, 101) i)), -- 101 rules
    jsonb_set(good, '{criteria,1}', to_jsonb(repeat('x', 2001))),         -- a criterion too long (first write)
    jsonb_set(good, '{automaticFails,1,label}', '" Wrong trigger"'),      -- a label not trimmed (fails insert)
    jsonb_set(good, '{automaticFails,1,label}', '""'),                    -- a blank label (fails insert)
    jsonb_set(good, '{checklist,1,title}', '""'),                         -- a blank group title (group insert)
    jsonb_set(good, '{checklist,1,rules}',
      jsonb_build_array(jsonb_build_object('title', repeat('x', 201), 'scope', 'always'))), -- a rule title too long (last insert)
    jsonb_set(good, '{checklist,1,rules}',
      jsonb_build_array(jsonb_build_object('title', '', 'scope', 'always')))              -- a blank rule title (last insert)
  ] loop
    n := n + 1;
    ok := false;
    begin
      perform public.save_draft(draft, bad);
    exception when check_violation then ok := true; end;
    if not ok then raise exception 'FAILED: bad payload % was saved', n; end if;
  end loop;
  select concat_ws(' # ',
    (select string_agg(star || criterion, '|' order by star) from public.rubric_criteria where version_id = draft),
    (select string_agg(id || key || label || mistake_tag || sort, '|' order by sort) from public.auto_fail_rules where version_id = draft),
    (select string_agg(id || title || sort, '|' order by sort) from public.rule_groups where version_id = draft),
    (select string_agg(id || title || outcome_scope || sort, '|' order by title) from public.rules where version_id = draft))
  into t;
  if t is distinct from saved then raise exception 'FAILED: a refused save changed the draft to "%"', t; end if;

  -- The two 24 Nov rules refuse for their own reason (the loop above accepts any 23514).
  ok := false;
  begin
    perform public.save_draft(draft, jsonb_set(good, '{criteria,2}', to_jsonb('two' || chr(10) || 'more')));
  exception when check_violation then ok := sqlerrm = 'A criterion must be one line'; end;
  if not ok then raise exception 'FAILED: a two-line criterion was not refused as one'; end if;
  ok := false;
  begin
    perform public.save_draft(draft, jsonb_set(good, '{automaticFails,1,mistakeTag}', '"no dxy confirmation"'));
  exception when check_violation then ok := sqlerrm = 'Each automatic fail adds only its own Mistakes tag'; end;
  if not ok then raise exception 'FAILED: wrong-trigger adding "no dxy confirmation" was not refused as such'; end if;

  -- A draft may be incomplete: a blank criterion saves, and publishing refuses it.
  perform public.save_draft(draft, jsonb_set(good, '{criteria,5}', '""'));
  select criterion into t from public.rubric_criteria where version_id = draft and star = 5;
  if t <> '' then raise exception 'FAILED: a blank criterion was not saved to the draft, got "%"', t; end if;
  ok := false;
  begin
    perform public.publish_draft(draft, 'Saved in one call');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a saved draft with four criteria was published'; end if;

  -- A saved draft publishes as version 3; version 2 keeps its checklist.
  perform public.save_draft(draft, good);
  published := public.publish_draft(draft, 'Saved in one call');
  if (published ->> 'number')::int <> 3 then raise exception 'FAILED: the saved draft should publish as version 3, got %', published; end if;
  select count(*) into n from public.rules where version_id = v2;
  if n <> 2 then raise exception 'FAILED: version 2 should keep its 2 rules, got %', n; end if;

  -- A discarded draft can't be saved.
  draft := public.start_draft(slq);
  perform public.discard_draft(draft);
  ok := false;
  begin
    perform public.save_draft(draft, good);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: a discarded draft was saved'; end if;

  -- A fail's own tag must still be in the latest published taxonomy (Q100, Q106), here on
  -- Traditional SMC: "no dxy confirmation" is paired correctly but this taxonomy doesn't have it.
  smc_draft := public.start_draft(smc);
  perform public.save_draft(smc_draft, $json${"model": "smc",
    "criteria": {"1": "one", "2": "two", "3": "three", "4": "four", "5": "five"},
    "automaticFails": [{"key": "no-dxy-confirmation", "label": "No DXY confirmation", "mistakeTag": "no dxy confirmation"}],
    "checklist": []}$json$::jsonb);
  ok := false;
  begin
    perform public.publish_draft(smc_draft, 'Unknown tag');
  exception when check_violation then ok := sqlerrm like '%is not in the taxonomy%'; end;
  if not ok then raise exception 'FAILED: a fail with a Mistakes tag missing from the taxonomy was published on Traditional SMC'; end if;

  -- Q108/Q109 (0013): wrong trigger can't add `dual sweep violation` (the ux-reviewer case); save
  -- refuses it before Q55's scope check at publish would.
  ok := false;
  begin
    perform public.save_draft(smc_draft, $json${"model": "smc",
      "criteria": {"1": "one", "2": "two", "3": "three", "4": "four", "5": "five"},
      "automaticFails": [{"key": "wrong-trigger", "label": "Wrong trigger", "mistakeTag": "dual sweep violation"}],
      "checklist": []}$json$::jsonb);
  exception when check_violation then ok := sqlerrm = 'Each automatic fail adds only its own Mistakes tag'; end;
  if not ok then raise exception 'FAILED: wrong trigger was saved adding "dual sweep violation"'; end if;
  perform public.discard_draft(smc_draft);

  -- A published taxonomy version can't be discarded.
  ok := false;
  begin
    perform public.discard_taxonomy_draft(tax1);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: a published taxonomy version was discarded'; end if;

  -- Taxonomy drafts (0014: written only through save_taxonomy_draft).
  tax_draft := public.start_taxonomy_draft();
  if public.start_taxonomy_draft() <> tax_draft then raise exception 'FAILED: a second taxonomy draft was started'; end if;
  select source into t from public.taxonomy_versions where id = tax_draft;
  if t <> '' then raise exception 'FAILED: a new taxonomy draft copied the source "%"', t; end if;
  select count(*) into n from public.tags where taxonomy_version_id = tax_draft;
  if n <> 3 then raise exception 'FAILED: the taxonomy draft should copy 3 tags, got %', n; end if;
  -- Q103: the draft keeps each tag's lineage.
  select count(*) into n from public.tags d join public.tags o on o.lineage_id = d.lineage_id and o.value = d.value
  where d.taxonomy_version_id = tax_draft and o.taxonomy_version_id = tax1;
  if n <> 3 then raise exception 'FAILED: the taxonomy draft should keep 3 lineages, got %', n; end if;

  -- Direct writes to taxonomy rows are refused since 0014, even on A's own draft.
  begin
    insert into public.tags (taxonomy_version_id, category_id, value)
    select tax_draft, id, 'late entry' from public.tag_categories where taxonomy_version_id = tax_draft and key = 'mistakes';
    raise exception 'FAILED: a user wrote a tag directly';
  exception when insufficient_privilege then null; end;
  begin
    update public.tag_categories set label = 'Changed' where taxonomy_version_id = tax_draft;
    raise exception 'FAILED: a user changed a category directly';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.tags where taxonomy_version_id = tax_draft;
    raise exception 'FAILED: a user deleted tags directly';
  exception when insufficient_privilege then null; end;

  -- save_taxonomy_draft: a rename keeps the lineage, a tag sent with none is new, order follows the
  -- lists, and the source stays the base's.
  select lineage_id into lin from public.tags where taxonomy_version_id = tax1 and value = 'pro trend';
  select lineage_id into lin2 from public.tags where taxonomy_version_id = tax1 and value = 'wrong trigger';
  content := format($json${"categories": [
    {"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "slq",
      "pick": {"group": "slq trend", "required": true}, "models": ["slq"], "lineage": "%s"}]},
    {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "late entry"},
      {"value": "wrong trigger", "description": "Trigger doesn't match", "lineage": "%s"},
      {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]},
    {"id": "session", "label": "Session", "tags": []}
  ]}$json$, lin, lin2)::jsonb;
  perform public.save_taxonomy_draft(tax_draft, content);
  select count(*) into n from public.tags where taxonomy_version_id = tax_draft and value = 'pro-trend' and lineage_id = lin;
  if n <> 1 then raise exception 'FAILED: a renamed tag lost its lineage'; end if;
  select count(*) into n from public.tags d
  where d.taxonomy_version_id = tax_draft and d.value = 'dual sweep violation'
    and d.lineage_id in (select o.lineage_id from public.tags o where o.taxonomy_version_id = tax1);
  if n <> 0 then raise exception 'FAILED: a tag sent with no lineage kept an old one'; end if;
  select string_agg(g.value, ',' order by g.sort) into t
  from public.tags g join public.tag_categories c on c.id = g.category_id where g.taxonomy_version_id = tax_draft and c.key = 'mistakes';
  if t <> 'late entry,wrong trigger,dual sweep violation' then raise exception 'FAILED: tag order not saved: %', t; end if;
  select string_agg(key, ',' order by sort) into t from public.tag_categories where taxonomy_version_id = tax_draft;
  if t <> 'setups,mistakes,session' then raise exception 'FAILED: category order not saved: %', t; end if;
  select src into t from public.tag_categories where taxonomy_version_id = tax_draft and key = 'mistakes';
  if t <> 'check' then raise exception 'FAILED: a saved category lost its source, got "%"', t; end if;
  select count(*) into n from public.tags where taxonomy_version_id = tax1 and value = 'pro trend';
  if n <> 1 then raise exception 'FAILED: saving the draft changed version 1'; end if;

  -- Refused payloads leave the draft as it was.
  bads := array[
    $j${"categories": [], "extra": 1}$j$,
    $j${"categories": [{"id": "mistakes", "label": "Mistakes", "tags": [{"value": "x", "colour": "red"}]}]}$j$,
    $j${"categories": [{"id": "mistakes", "label": "Mistakes", "tags": [{"value": "Late entry"}, {"value": "late entry "}]}]}$j$,
    $j${"categories": [{"id": "mistakes", "label": "Mistakes", "tags": [{"value": "two\nlines"}]}]}$j$,
    format($j${"categories": [{"id": "setups", "label": "Setups", "tags": [{"value": "pro trend", "model": "slq", "lineage": "%s"}]}]}$j$, lin2),
    $j${"categories": [{"id": "mistakes", "label": "Mistakes", "tags": [{"value": "x", "lineage": "00000000-0000-4000-8000-000000000000"}]}]}$j$,
    $j${"categories": [{"id": "mistakes", "label": "Mistakes", "tags": [{"value": "x", "lineage": "x"}]}]}$j$,
    format($j${"categories": [{"id": "mistakes", "label": "Mistakes", "tags": [{"value": "a", "lineage": "%s"}, {"value": "b", "lineage": "%s"}]}]}$j$, lin2, lin2),
    $j${"categories": [{"id": "mistakes", "label": "Mistakes", "src": "other", "tags": []}]}$j$,
    $j${"categories": [{"id": "extra", "label": "Extra", "src": "from a doc", "tags": []}]}$j$,
    $j${"categories": [{"id": "setups", "label": "Setups", "tags": []}, {"id": "setups", "label": "Setups 2", "tags": []}]}$j$,
    $j${"categories": [{"id": "setups", "label": "Setups", "tags": []}, {"id": "other", "label": "setups", "tags": []}]}$j$,
    $j${"categories": [{"id": "mistakes", "label": "Mistakes", "tags": [{"value": "x", "pick": {"group": "g"}}]}]}$j$,
    $j${"categories": [{"id": "mistakes", "label": "Mistakes", "tags": [{"value": "x", "aliases": ["old", "Old"]}]}]}$j$,
    $j${"categories": [{"id": "my-tags", "label": "Mine", "tags": []}]}$j$,
    $j${"categories": [{"id": "setups", "label": "Setups", "tags": []}, {"id": "mistakes", "label": "Mistakes", "tags": []},
                       {"id": "session", "label": "Sessions", "tags": []}]}$j$,
    $j${"categories": [{"id": "setups", "label": "Setups", "tags": []}, {"id": "mistakes", "label": "Mistakes", "tags": []}]}$j$
  ];
  msgs := array[
    'needs a list of categories', 'Each tag needs a name', 'share a name', 'must be one line',
    'another category or version', 'another category or version', 'another category or version', 'are the same tag',
    'source can''t change', 'source can''t change', 'share a key', 'share a name', 'pick group',
    'older name', 'category key',
    'can''t be edited', 'can''t be edited'
  ];
  for n in 1 .. array_length(bads, 1) loop
    ok := false;
    begin
      perform public.save_taxonomy_draft(tax_draft, bads[n]::jsonb);
    exception when check_violation then ok := sqlerrm like '%' || msgs[n] || '%';
      if not ok then raise exception 'FAILED: bad taxonomy payload % refused with "%"', n, sqlerrm; end if;
    end;
    if not ok then raise exception 'FAILED: save_taxonomy_draft accepted bad payload % (%)', n, msgs[n]; end if;
  end loop;
  select count(*) into n from public.tags where taxonomy_version_id = tax_draft;
  if n <> 4 then raise exception 'FAILED: a refused save changed the draft, % tags', n; end if;

  ok := false;
  begin
    perform public.save_taxonomy_draft(tax1, content);
  exception when check_violation then ok := sqlerrm like '%published version cannot change%'; end;
  if not ok then raise exception 'FAILED: a published taxonomy was saved over'; end if;

  -- A Mistakes tag an automatic fail adds can't be dropped (SLQ's latest version adds "wrong trigger"
  -- and "dual sweep violation"; only the first is dropped here).
  perform public.save_taxonomy_draft(tax_draft, $json${"categories": [
    {"id": "setups", "label": "Setups", "tags": [{"value": "pro trend", "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq"]}]},
    {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "late entry"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]},
    {"id": "session", "label": "Session", "tags": []}]}$json$::jsonb);
  ok := false;
  begin
    perform public.publish_taxonomy_draft(tax_draft, 'Dropped wrong trigger');
  exception when check_violation then ok := sqlerrm like '%"wrong trigger" is used by an automatic fail%'; end;
  if not ok then raise exception 'FAILED: a taxonomy dropped a Mistakes tag a fail uses'; end if;

  -- A pick group is either required or optional.
  perform public.save_taxonomy_draft(tax_draft, $json${"categories": [
    {"id": "setups", "label": "Setups", "tags": [{"value": "pro trend", "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq"]},
                                               {"value": "counter trend", "model": "slq", "pick": {"group": "slq trend", "required": false}}]},
    {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]},
    {"id": "session", "label": "Session", "tags": []}]}$json$::jsonb);
  ok := false;
  begin
    perform public.publish_taxonomy_draft(tax_draft, 'Mixed pick group');
  exception when check_violation then ok := sqlerrm like '%pick group is either required or optional%'; end;
  if not ok then raise exception 'FAILED: a pick group with mixed required flags was published'; end if;

  -- No model listed twice.
  perform public.save_taxonomy_draft(tax_draft, $json${"categories": [
    {"id": "setups", "label": "Setups", "tags": [{"value": "pro trend", "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq", "slq"]}]},
    {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]},
    {"id": "session", "label": "Session", "tags": []}]}$json$::jsonb);
  ok := false;
  begin
    perform public.publish_taxonomy_draft(tax_draft, 'Model twice');
  exception when check_violation then ok := sqlerrm like '%model is listed twice%'; end;
  if not ok then raise exception 'FAILED: a tag listing a model twice was published'; end if;

  perform public.save_taxonomy_draft(tax_draft, content);
  published := public.publish_taxonomy_draft(tax_draft, 'Renamed pro trend, added late entry');
  if (published ->> 'number')::int <> 2 then raise exception 'FAILED: the taxonomy should be version 2, got %', published; end if;
  select count(*) into n from public.tags where taxonomy_version_id = tax1;
  if n <> 3 then raise exception 'FAILED: taxonomy version 1 changed'; end if;
  -- Version 2's copy keeps the renamed tag's lineage (Q103).
  tax_draft := public.start_taxonomy_draft();
  select count(*) into n from public.tags where taxonomy_version_id = tax_draft and value = 'pro-trend' and lineage_id = lin;
  if n <> 1 then raise exception 'FAILED: the next draft lost the renamed tag''s lineage'; end if;
  perform public.discard_taxonomy_draft(tax_draft);

  -- Q55 (0013): a fail's Mistakes tag must be used on the model. Each fail adds only its own tag
  -- (Q108), so the scope can only be narrowed in the taxonomy. A Traditional SMC wrong-trigger fail
  -- (correctly paired with "wrong trigger") is checked against two narrowed taxonomies. While SMC's
  -- fail is only a draft, narrowing the taxonomy is allowed.
  smc_draft := public.start_draft(smc);
  perform public.save_draft(smc_draft, $json${"model": "smc",
    "criteria": {"1": "one", "2": "two", "3": "three", "4": "four", "5": "five"},
    "automaticFails": [{"key": "wrong-trigger", "label": "Wrong trigger", "mistakeTag": "wrong trigger"}],
    "checklist": []}$json$::jsonb);

  -- Taxonomy version 3: "wrong trigger" scoped to SLQ and SMC 2.0. Q110 keeps a kept tag's models,
  -- so the narrowed tag is sent as a new tag (no lineage); the pick tag keeps its lineage.
  tax_draft := public.start_taxonomy_draft();
  perform public.save_taxonomy_draft(tax_draft, format($json${"categories": [
    {"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq"], "lineage": "%s"}]},
    {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger", "models": ["slq", "smc 2.0"]}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]},
    {"id": "session", "label": "Session", "tags": []}]}$json$, lin)::jsonb);
  published := public.publish_taxonomy_draft(tax_draft, 'Wrong trigger scoped to SLQ and SMC 2.0');
  if (published ->> 'number')::int <> 3 then raise exception 'FAILED: the taxonomy should be version 3, got %', published; end if;
  ok := false;
  begin
    perform public.publish_draft(smc_draft, 'Tag out of scope');
  exception when check_violation then ok := sqlerrm like '%"wrong trigger" is not used on Traditional SMC%'; end;
  if not ok then raise exception 'FAILED: Traditional SMC published a fail whose Mistakes tag it does not use'; end if;

  -- Q110: against version 3, a kept category keeps its models, a kept tag its models, setup and pick
  -- group; no new tag joins a pick group; a pick-group tag stays.
  tax_draft := public.start_taxonomy_draft();
  select lineage_id into lin2 from public.tags where taxonomy_version_id = tax_draft and value = 'wrong trigger';
  bads := array[
    format($j${"categories": [{"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq"], "lineage": "%s"}]}, {"id": "mistakes", "label": "Mistakes", "models": ["slq", "smc 2.0"], "tags": [{"value": "wrong trigger"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]}, {"id": "session", "label": "Session", "tags": []}]}$j$, lin),
    format($j${"categories": [{"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq"], "lineage": "%s"}]}, {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger", "lineage": "%s"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]}, {"id": "session", "label": "Session", "tags": []}]}$j$, lin, lin2),
    format($j${"categories": [{"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "smc", "pick": {"group": "slq trend", "required": true}, "models": ["slq"], "lineage": "%s"}]}, {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]}, {"id": "session", "label": "Session", "tags": []}]}$j$, lin),
    format($j${"categories": [{"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq"], "lineage": "%s"}, {"value": "flat trend", "model": "slq", "pick": {"group": "slq trend", "required": true}}]}, {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]}, {"id": "session", "label": "Session", "tags": []}]}$j$, lin),
    $j${"categories": [{"id": "setups", "label": "Setups", "tags": []}, {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]}, {"id": "session", "label": "Session", "tags": []}]}$j$,
    format($j${"categories": [{"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq"], "lineage": "%s"}]}, {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger", "pick": {"group": "g", "required": false}}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]}, {"id": "session", "label": "Session", "tags": []}]}$j$, lin)
  ];
  bads := bads || format($j${"categories": [{"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "slq", "pick": {"group": "slq trend", "required": false}, "models": ["slq"], "lineage": "%s"}]}, {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]}, {"id": "session", "label": "Session", "tags": []}]}$j$, lin);
  msgs := array[
    'models a category is used on are set by the playbook', 'models, setup and pick group are set by the playbook',
    'models, setup and pick group are set by the playbook', 'new tag can''t join a pick group', 'pick-group tag can''t be removed',
    'Only Setups tags have a pick group', 'models, setup and pick group are set by the playbook'
  ];
  for n in 1 .. array_length(bads, 1) loop
    perform public.save_taxonomy_draft(tax_draft, bads[n]::jsonb);
    ok := false;
    begin
      perform public.publish_taxonomy_draft(tax_draft, 'Q110 check');
    exception when check_violation then ok := sqlerrm like '%' || msgs[n] || '%';
      if not ok then raise exception 'FAILED: Q110 payload % refused with "%"', n, sqlerrm; end if;
    end;
    if not ok then raise exception 'FAILED: a taxonomy broke Q110 and was published (payload %: %)', n, msgs[n]; end if;
  end loop;
  perform public.discard_taxonomy_draft(tax_draft);

  -- Q55 in reverse (0014): once SMC's wrong-trigger fail is published, a taxonomy can't narrow the
  -- tag, or its category, off Traditional SMC. Version 4 opens the tag to every model again.
  tax_draft := public.start_taxonomy_draft();
  perform public.save_taxonomy_draft(tax_draft, format($json${"categories": [
    {"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq"], "lineage": "%s"}]},
    {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]},
    {"id": "session", "label": "Session", "tags": []}]}$json$, lin)::jsonb);
  published := public.publish_taxonomy_draft(tax_draft, 'Wrong trigger on every model again');
  if (published ->> 'number')::int <> 4 then raise exception 'FAILED: the taxonomy should be version 4, got %', published; end if;
  published := public.publish_draft(smc_draft, 'Wrong trigger is an automatic fail');
  if (published ->> 'number')::int <> 2 then raise exception 'FAILED: Traditional SMC should be version 2, got %', published; end if;

  -- Q110: a model that has a setup tag keeps one. Version 5 adds a plain Traditional SMC setup; a draft
  -- that drops it is refused.
  tax_draft := public.start_taxonomy_draft();
  perform public.save_taxonomy_draft(tax_draft, format($json${"categories": [
    {"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq"], "lineage": "%s"}, {"value": "a setup", "model": "smc"}]},
    {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]},
    {"id": "session", "label": "Session", "tags": []}]}$json$, lin)::jsonb);
  published := public.publish_taxonomy_draft(tax_draft, 'A Traditional SMC setup added');
  if (published ->> 'number')::int <> 5 then raise exception 'FAILED: the taxonomy should be version 5, got %', published; end if;
  tax_draft := public.start_taxonomy_draft();
  perform public.save_taxonomy_draft(tax_draft, format($json${"categories": [
    {"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq"], "lineage": "%s"}]},
    {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]},
    {"id": "session", "label": "Session", "tags": []}]}$json$, lin)::jsonb);
  ok := false;
  begin
    perform public.publish_taxonomy_draft(tax_draft, 'Last Traditional SMC setup removed');
  exception when check_violation then ok := sqlerrm like '%needs a setup tag%'; end;
  if not ok then raise exception 'FAILED: a taxonomy removed a model''s last setup tag'; end if;
  perform public.discard_taxonomy_draft(tax_draft);

  tax_draft := public.start_taxonomy_draft();
  perform public.save_taxonomy_draft(tax_draft, format($json${"categories": [
    {"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq"], "lineage": "%s"}]},
    {"id": "mistakes", "label": "Mistakes", "tags": [{"value": "wrong trigger", "models": ["slq", "smc 2.0"]}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]},
    {"id": "session", "label": "Session", "tags": []}]}$json$, lin)::jsonb);
  ok := false;
  begin
    perform public.publish_taxonomy_draft(tax_draft, 'Wrong trigger narrowed again');
  exception when check_violation then ok := sqlerrm like '%"wrong trigger" is added by an automatic fail on Traditional SMC%'; end;
  if not ok then raise exception 'FAILED: a taxonomy narrowed a tag off a model whose published fail adds it'; end if;
  perform public.save_taxonomy_draft(tax_draft, format($json${"categories": [
    {"id": "setups", "label": "Setups", "tags": [{"value": "pro-trend", "aliases": ["old name"], "model": "slq", "pick": {"group": "slq trend", "required": true}, "models": ["slq"], "lineage": "%s"}]},
    {"id": "mistakes", "label": "Mistakes", "models": ["slq", "smc 2.0"], "tags": [{"value": "wrong trigger"}, {"value": "dual sweep violation", "models": ["slq", "smc 2.0"]}]},
    {"id": "session", "label": "Session", "tags": []}]}$json$, lin)::jsonb);
  ok := false;
  begin
    perform public.publish_taxonomy_draft(tax_draft, 'Mistakes narrowed again');
  exception when check_violation then ok := sqlerrm like '%"wrong trigger" is added by an automatic fail on Traditional SMC%'; end;
  if not ok then raise exception 'FAILED: a taxonomy narrowed a category off a model whose published fail adds its tag'; end if;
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

  -- Direct writes to a version's rows are refused for every user since 0013; RLS hides A's model.
  begin
    update public.rubric_criteria set criterion = 'by B' where version_id = draft;
    raise exception 'FAILED: user B wrote to the criteria table directly';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.auto_fail_rules where version_id = draft;
    raise exception 'FAILED: user B deleted from the automatic fails table directly';
  exception when insufficient_privilege then null; end;
  update public.strategies set name = 'by B' where id = slq;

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
  -- save_draft (0013) finds no draft of B's, and so changes nothing (checked back as A below).
  ok := false;
  begin
    perform public.save_draft(draft, jsonb_set(good, '{criteria,1}', '"by B"') || '{"checklist": []}'::jsonb);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B saved A''s draft'; end if;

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

  ok := false;
  begin
    perform public.save_taxonomy_draft(tax_draft, '{"categories": []}'::jsonb);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B saved over A''s taxonomy draft'; end if;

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
  select count(*) into n from public.rules where version_id = draft;
  if n <> 2 then raise exception 'FAILED: user B emptied A''s checklist, % rules left', n; end if;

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
    perform public.save_draft(draft, good);
    raise exception 'FAILED: anon ran save_draft';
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
    perform public.save_taxonomy_draft(tax1, '{"categories": []}'::jsonb);
    raise exception 'FAILED: anon ran save_taxonomy_draft';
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
  begin
    perform public.jsonb_object_within('{}'::jsonb, array['x']);
    raise exception 'FAILED: a user ran jsonb_object_within';
  exception when insufficient_privilege then null; end;
  begin
    perform public.auto_fail_mistake_tag('dual-sweep');
    raise exception 'FAILED: a user ran auto_fail_mistake_tag';
  exception when insufficient_privilege then null; end;
  begin
    perform public.taxonomy_category_json(tax1, a, 'mistakes');
    raise exception 'FAILED: a user ran taxonomy_category_json';
  exception when insufficient_privilege then null; end;
  begin
    perform public.jsonb_is_text_array('[]'::jsonb, true);
    raise exception 'FAILED: a user ran jsonb_is_text_array';
  exception when insufficient_privilege then null; end;
  begin
    perform public.same_scope(null, null);
    raise exception 'FAILED: a user ran same_scope';
  exception when insufficient_privilege then null; end;
  begin
    perform public.has_plain_setup(tax1, a, 'slq');
    raise exception 'FAILED: a user ran has_plain_setup';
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
