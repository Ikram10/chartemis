-- Checks for migration 0015 (models and the tag library). One DO block: it creates two throwaway
-- users, runs every check, then ALWAYS raises an exception, so Postgres rolls everything back.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/models_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.
-- Any other message, including one starting FAILED:, is a failure.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  m1 uuid := gen_random_uuid();
  m2 uuid := gen_random_uuid();
  m3 uuid := gen_random_uuid();
  m4 uuid := gen_random_uuid();
  m5 uuid := gen_random_uuid();
  g2 uuid := gen_random_uuid();
  r1 uuid := gen_random_uuid();
  r2 uuid := gen_random_uuid();
  c1 uuid := gen_random_uuid();
  c2 uuid := gen_random_uuid();
  t2 uuid := gen_random_uuid();
  t1 uuid := gen_random_uuid();
  g1 uuid;
  hard_rule uuid;
  x_tag uuid;
  s1_tag uuid;
  trend_cat uuid;
  setups_cat uuid;
  payload jsonb;
  res jsonb;
  v_slug text;
  ok boolean;
  n integer;
  v integer;
  sorts integer[];
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');

  -- Catalog: RLS on, select-only policies, helpers closed, RPCs for signed-in users only, and
  -- nothing of 0012–0014 left.
  if exists (
    select 1 from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
    where ns.nspname = 'public' and c.relname in ('models', 'rule_groups', 'rules', 'tag_categories', 'tags', 'tag_category_models', 'tag_models')
      and not c.relrowsecurity
  ) or (select count(*) from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
        where ns.nspname = 'public' and c.relname in ('models', 'rule_groups', 'rules', 'tag_categories', 'tags', 'tag_category_models', 'tag_models')) <> 7 then
    raise exception 'FAILED: a 0015 table is missing or has RLS off';
  end if;
  if exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename in ('models', 'rule_groups', 'rules', 'tag_categories', 'tags', 'tag_category_models', 'tag_models')
      and cmd <> 'SELECT'
  ) then
    raise exception 'FAILED: a 0015 table has a write policy';
  end if;
  if exists (
    select 1 from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
    where ns.nspname = 'public' and pr.proname like 'models\_%'
      and (has_function_privilege('authenticated', pr.oid, 'execute') or has_function_privilege('anon', pr.oid, 'execute'))
  ) then
    raise exception 'FAILED: a models_ helper can be run by users';
  end if;
  if (select count(*) from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
      where ns.nspname = 'public'
        and pr.proname in ('ensure_user_defaults', 'create_model', 'apply_setup', 'duplicate_model', 'apply_model_ops',
                           'set_model_archived', 'reorder_models', 'delete_model', 'apply_tag_ops')
        and has_function_privilege('authenticated', pr.oid, 'execute')
        and not has_function_privilege('anon', pr.oid, 'execute')) <> 9 then
    raise exception 'FAILED: the 9 RPCs are not open to signed-in users only';
  end if;
  if to_regclass('public.strategies') is not null or to_regclass('public.strategy_versions') is not null
    or to_regclass('public.taxonomy_versions') is not null or to_regclass('public.rubric_criteria') is not null
    or exists (select 1 from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
               where ns.nspname = 'public' and pr.proname in ('seed_strategies', 'save_draft', 'publish_draft', 'save_taxonomy_draft', 'publish_taxonomy_draft')) then
    raise exception 'FAILED: something of 0012–0014 is still there';
  end if;

  -- A template-shaped payload: a graded section with a hard rule that adds a Mistakes tag, the
  -- Mistakes and Setups categories, and a category scoped to the model.
  payload := jsonb_build_object(
    'templateKey', 'check', 'name', 'Check model', 'description', '', 'passMark', 0.8, 'minR', 2,
    'groups', jsonb_build_array(
      jsonb_build_object('key', 'g1', 'title', 'Section one', 'graded', true, 'rules', jsonb_build_array(
        jsonb_build_object('key', 'r-hard', 'text', 'Hard one.', 'detail', null, 'kind', 'hard', 'appliesTo', 'always', 'mistakeTag', 'mistakes.x'),
        jsonb_build_object('key', 'r-check', 'text', 'Check one.', 'detail', 'More.', 'kind', 'check', 'appliesTo', 'winner', 'mistakeTag', null)
      ))
    ),
    'categories', jsonb_build_array(
      jsonb_build_object('key', 'mistakes', 'label', 'Mistakes', 'description', null, 'kind', 'mistakes', 'pickOne', false, 'required', false,
        'scoped', false, 'noModel', true, 'tags', jsonb_build_array(
          jsonb_build_object('key', 'mistakes.x', 'value', 'x mistake', 'description', null, 'aliases', '[]'::jsonb, 'scoped', false, 'noModel', true))),
      jsonb_build_object('key', 'setups', 'label', 'Setups', 'description', 'Setups.', 'kind', 'setups', 'pickOne', true, 'required', true,
        'scoped', false, 'noModel', false, 'tags', jsonb_build_array(
          jsonb_build_object('key', 'setups.s1', 'value', 's1', 'description', null, 'aliases', '[]'::jsonb, 'scoped', true, 'noModel', false))),
      jsonb_build_object('key', 'trend', 'label', 'Trend', 'description', null, 'kind', 'custom', 'pickOne', false, 'required', false,
        'scoped', true, 'noModel', false, 'tags', jsonb_build_array(
          jsonb_build_object('key', 'trend.up', 'value', 'up', 'description', null, 'aliases', '["rising"]'::jsonb, 'scoped', false, 'noModel', false)))
    )
  );

  -- User A: defaults and models ----------------------------------------------------------------
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  perform public.ensure_user_defaults();
  perform public.ensure_user_defaults();
  select count(*) into n from public.tag_categories;
  if n <> 2 then raise exception 'FAILED: defaults should give 2 categories once, got %', n; end if;

  v_slug := public.create_model(m1, payload);
  if v_slug <> 'check-model' then raise exception 'FAILED: first slug %', v_slug; end if;
  if public.create_model(m1, payload) <> 'check-model' then raise exception 'FAILED: create is not idempotent'; end if;
  select count(*) into n from public.models;
  if n <> 1 then raise exception 'FAILED: % models after a repeated create', n; end if;
  select count(*) into n from public.tag_categories where kind = 'setups';
  if n <> 1 then raise exception 'FAILED: the template did not adopt the empty Setups default (% setups categories)', n; end if;
  select id into setups_cat from public.tag_categories where kind = 'setups';
  if not (select pick_one and required from public.tag_categories where id = setups_cat) then
    raise exception 'FAILED: the adopted Setups category did not take the template settings';
  end if;
  select count(*) into n from public.tag_categories where kind = 'mistakes';
  if n <> 1 then raise exception 'FAILED: % Mistakes categories', n; end if;
  select id into x_tag from public.tags where template_key = 'mistakes.x';
  select id into s1_tag from public.tags where template_key = 'setups.s1';
  select id into trend_cat from public.tag_categories where template_key = 'trend';
  select id into hard_rule from public.rules where model_id = m1 and kind = 'hard';
  select id into g1 from public.rule_groups where model_id = m1;
  if hard_rule is null or (select mistake_tag_id from public.rules where id = hard_rule) is distinct from x_tag then
    raise exception 'FAILED: the hard rule did not get its Mistakes tag';
  end if;
  if not exists (select 1 from public.tag_models where tag_id = s1_tag and model_id = m1) then
    raise exception 'FAILED: a scoped template tag did not gain the new model';
  end if;
  if not exists (select 1 from public.tag_category_models where category_id = trend_cat and model_id = m1) then
    raise exception 'FAILED: a scoped template category did not gain the new model';
  end if;
  if exists (select 1 from public.tag_models where tag_id = x_tag) then
    raise exception 'FAILED: an every-model tag was narrowed';
  end if;
  if (select aliases from public.tags where template_key = 'trend.up') <> array['rising'] then
    raise exception 'FAILED: aliases were not kept';
  end if;

  -- A second model from the same template reuses the tags and widens their scope.
  v_slug := public.create_model(m2, payload);
  if v_slug <> 'check-model-2' or (select name from public.models where id = m2) <> 'Check model (2)' then
    raise exception 'FAILED: second model got % / %', v_slug, (select name from public.models where id = m2);
  end if;
  select count(*) into n from public.tags where template_key is not null;
  if n <> 3 then raise exception 'FAILED: template tags were duplicated (% tags)', n; end if;
  select count(*) into n from public.tag_models where tag_id = s1_tag;
  if n <> 2 then raise exception 'FAILED: the scoped tag should list 2 models, lists %', n; end if;

  -- Live edits --------------------------------------------------------------------------------
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'model.update', 'rev', 7, 'fields', jsonb_build_object('name', 'Renamed'))));
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale model rev was accepted'; end if;

  res := public.apply_model_ops(m1, jsonb_build_array(
    jsonb_build_object('op', 'model.update', 'rev', 1, 'fields', jsonb_build_object('name', 'Renamed', 'passMark', null)),
    jsonb_build_object('op', 'group.create', 'id', g2, 'title', 'Second', 'graded', false, 'beforeId', g1),
    jsonb_build_object('op', 'rule.create', 'id', r1, 'groupId', g2, 'beforeId', null,
      'rule', jsonb_build_object('text', 'New rule.', 'kind', 'check', 'appliesTo', 'always', 'mistakeTagId', null)),
    jsonb_build_object('op', 'rule.create', 'id', r1, 'groupId', g2, 'beforeId', null,
      'rule', jsonb_build_object('text', 'New rule.', 'kind', 'check', 'appliesTo', 'always', 'mistakeTagId', null))
  ));
  if (res -> 'revs' ->> m1::text)::integer <> 2 then raise exception 'FAILED: model rev not returned: %', res; end if;
  if (select name from public.models where id = m1) <> 'Renamed' or (select slug from public.models where id = m1) <> 'check-model'
    or (select pass_mark from public.models where id = m1) is not null then
    raise exception 'FAILED: rename or pass mark not saved, or the slug changed';
  end if;
  if (select array_agg(id order by sort) from public.rule_groups where model_id = m1) <> array[g2, g1] then
    raise exception 'FAILED: group.create beforeId was ignored';
  end if;
  select count(*) into n from public.rules where id = r1;
  if n <> 1 then raise exception 'FAILED: a repeated rule.create made % rows', n; end if;

  -- Move the new rule to the top of section one: both groups stay numbered 1..n.
  perform public.apply_model_ops(m1, jsonb_build_array(
    jsonb_build_object('op', 'rule.move', 'id', r1, 'rev', 1, 'groupId', g1, 'beforeId', hard_rule)));
  select array_agg(sort order by sort) into sorts from public.rules where group_id = g1;
  if sorts <> array[1, 2, 3] or (select sort from public.rules where id = r1) <> 1 then
    raise exception 'FAILED: rule.move did not renumber: %', sorts;
  end if;
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'rule.archive', 'id', r1, 'rev', 1)));
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale rule rev was accepted'; end if;

  -- Refusals: a tag on an Info rule, a tag outside Mistakes, a multi-line rule, an unknown field.
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'rule.create', 'id', r2, 'groupId', g1, 'beforeId', null,
      'rule', jsonb_build_object('text', 'Info.', 'kind', 'info', 'appliesTo', 'always', 'mistakeTagId', x_tag))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: an Info rule took a Mistakes tag'; end if;
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'rule.update', 'id', hard_rule, 'rev', 1,
      'fields', jsonb_build_object('mistakeTagId', s1_tag))));
  exception when check_violation then ok := sqlerrm like '%not in your Mistakes category%'; end;
  if not ok then raise exception 'FAILED: a rule took a tag outside Mistakes'; end if;
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'rule.update', 'id', hard_rule, 'rev', 1,
      'fields', jsonb_build_object('text', e'two\nlines'))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a multi-line rule was saved'; end if;
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'rule.update', 'id', hard_rule, 'rev', 1,
      'fields', jsonb_build_object('text', 'two' || chr(8232) || 'lines'))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a rule with a Unicode line separator was saved'; end if;
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'group.update', 'id', g1, 'rev', 7,
      'fields', jsonb_build_object('title', 'Stale'))));
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale group rev was accepted'; end if;
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'model.update', 'rev', 2,
      'fields', jsonb_build_object('passMark', 'NaN'))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a NaN pass mark was saved'; end if;
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'model.update', 'rev', 2,
      'fields', jsonb_build_object('minR', 0))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a minimum reward of 0R was saved'; end if;
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'rule.update', 'id', hard_rule, 'rev', 1,
      'fields', jsonb_build_object('user_id', b))));
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: an unknown field was accepted'; end if;
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'model.update', 'rev', 2,
      'fields', jsonb_build_object('name', 'check model (2)'))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: two active models share a name'; end if;

  -- No direct writes.
  ok := false;
  begin
    insert into public.models (name, slug) values ('Direct', 'direct');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a direct insert into models worked'; end if;
  ok := false;
  begin
    update public.rules set text = 'Direct.' where id = hard_rule;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a direct update of rules worked'; end if;
  ok := false;
  begin
    delete from public.tags where id = x_tag;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: a direct delete of tags worked'; end if;

  -- Tags: create, rename, and the reverse scope check.
  res := public.apply_tag_ops(jsonb_build_array(
    jsonb_build_object('op', 'category.create', 'id', c1, 'beforeId', null,
      'category', jsonb_build_object('label', 'Mood', 'pickOne', true, 'required', false, 'models', jsonb_build_array(m1), 'noModel', true)),
    jsonb_build_object('op', 'tag.create', 'id', t1, 'categoryId', c1, 'beforeId', null,
      'tag', jsonb_build_object('value', 'calm', 'models', '[]'::jsonb, 'noModel', true)),
    jsonb_build_object('op', 'tag.update', 'id', x_tag, 'rev', 1, 'fields', jsonb_build_object('value', 'x renamed'))
  ));
  if (res -> 'revs' ->> x_tag::text)::integer <> 2 or (select kind from public.tag_categories where id = c1) <> 'custom' then
    raise exception 'FAILED: tag ops: %', res;
  end if;
  ok := false;
  begin
    perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.update', 'id', x_tag, 'rev', 2,
      'fields', jsonb_build_object('models', jsonb_build_array(m2)))));
  exception when check_violation then ok := sqlerrm like '%must apply to Renamed%'; end;
  if not ok then raise exception 'FAILED: narrowing a Mistakes tag under a rule was accepted'; end if;
  ok := false;
  begin
    perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.create', 'id', gen_random_uuid(), 'categoryId', c1,
      'beforeId', null, 'tag', jsonb_build_object('value', 'Calm', 'models', '[]'::jsonb, 'noModel', true))));
  exception when unique_violation then ok := true; end;
  if not ok then raise exception 'FAILED: two active tags share a name in a category'; end if;
  ok := false;
  begin
    perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.update', 'id', t1, 'rev', 1,
      'fields', jsonb_build_object('aliases', jsonb_build_array('ok', '')))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: an empty older name was saved'; end if;
  ok := false;
  begin
    perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.update', 'id', t1, 'rev', 1,
      'fields', jsonb_build_object('aliases', jsonb_build_array('a' || chr(10) || 'b')))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a two-line older name was saved'; end if;
  ok := false;
  begin
    perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.update', 'id', t1, 'rev', 9,
      'fields', jsonb_build_object('value', 'stale'))));
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale tag rev was accepted'; end if;
  ok := false;
  begin
    perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'category.update', 'id', c1, 'rev', 9,
      'fields', jsonb_build_object('label', 'Stale'))));
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale category rev was accepted'; end if;
  -- Moving a tag renumbers its category.
  perform public.apply_tag_ops(jsonb_build_array(
    jsonb_build_object('op', 'tag.create', 'id', gen_random_uuid(), 'categoryId', c1, 'beforeId', null,
      'tag', jsonb_build_object('value', 'tense', 'models', '[]'::jsonb, 'noModel', true)),
    jsonb_build_object('op', 'tag.move', 'id', t1, 'rev', 1, 'beforeId', null)));
  select array_agg(sort order by sort) into sorts from public.tags where category_id = c1;
  if sorts <> array[1, 2] or (select sort from public.tags where id = t1) <> 2 then
    raise exception 'FAILED: tag.move did not renumber: %', sorts;
  end if;
  ok := false;
  begin
    perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'category.archive',
      'id', (select id from public.tag_categories where kind = 'mistakes'), 'rev', 1)));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: the Mistakes category was archived'; end if;
  -- Archiving a linked Mistakes tag is allowed (the app warns first); the rule keeps it.
  perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.archive', 'id', x_tag, 'rev', 2)));
  if (select mistake_tag_id from public.rules where id = hard_rule) is distinct from x_tag then
    raise exception 'FAILED: archiving a tag unlinked its rule';
  end if;
  perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.restore', 'id', x_tag, 'rev', 3)));

  -- A rule brought back (rule, group or model restore, or a copy) must still have a Mistakes tag
  -- that applies to its model: archive, narrow the tag under it, then try to bring it back.
  perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'rule.archive', 'id', hard_rule, 'rev', (select rev from public.rules where id = hard_rule))));
  perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.update', 'id', x_tag,
    'rev', (select rev from public.tags where id = x_tag), 'fields', jsonb_build_object('models', jsonb_build_array(m2)))));
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'rule.restore', 'id', hard_rule, 'rev', (select rev from public.rules where id = hard_rule))));
  exception when check_violation then ok := sqlerrm like '%must apply to Renamed%'; end;
  if not ok then raise exception 'FAILED: a restored rule kept a tag outside its model'; end if;
  perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.update', 'id', x_tag,
    'rev', (select rev from public.tags where id = x_tag), 'fields', jsonb_build_object('models', '[]'::jsonb))));
  perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'rule.restore', 'id', hard_rule, 'rev', (select rev from public.rules where id = hard_rule))));
  perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'group.archive', 'id', g1, 'rev', (select rev from public.rule_groups where id = g1))));
  perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.update', 'id', x_tag,
    'rev', (select rev from public.tags where id = x_tag), 'fields', jsonb_build_object('models', jsonb_build_array(m2)))));
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'group.restore', 'id', g1, 'rev', (select rev from public.rule_groups where id = g1))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a restored group kept a tag outside its model'; end if;
  perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.update', 'id', x_tag,
    'rev', (select rev from public.tags where id = x_tag), 'fields', jsonb_build_object('models', '[]'::jsonb))));
  perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'group.restore', 'id', g1, 'rev', (select rev from public.rule_groups where id = g1))));
  perform public.set_model_archived(m1, true, (select rev from public.models where id = m1));
  perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.update', 'id', x_tag,
    'rev', (select rev from public.tags where id = x_tag), 'fields', jsonb_build_object('models', jsonb_build_array(m2)))));
  ok := false;
  begin
    perform public.set_model_archived(m1, false, (select rev from public.models where id = m1));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a restored model kept a tag outside it'; end if;
  ok := false;
  begin
    perform public.duplicate_model(m1, gen_random_uuid());
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a copy kept a tag outside it'; end if;
  perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.update', 'id', x_tag,
    'rev', (select rev from public.tags where id = x_tag), 'fields', jsonb_build_object('models', '[]'::jsonb))));
  perform public.set_model_archived(m1, false, (select rev from public.models where id = m1));
  ok := false;
  begin
    perform public.set_model_archived(m1, true, 1);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale rev archived a model'; end if;

  -- Duplicate, reorder, archive, restore, delete.
  v_slug := public.duplicate_model(m1, m3);
  if (select name from public.models where id = m3) <> 'Renamed (copy)' then raise exception 'FAILED: duplicate name'; end if;
  if (select count(*) from public.rules where model_id = m3) <> (select count(*) from public.rules where model_id = m1) then
    raise exception 'FAILED: duplicate did not copy the rules';
  end if;
  if not exists (select 1 from public.tag_models where tag_id = s1_tag and model_id = m3) then
    raise exception 'FAILED: duplicate did not copy the tag scopes';
  end if;
  perform public.reorder_models(array[m3, m1]);
  if (select array_agg(id order by sort) from public.models) <> array[m3, m1, m2] then raise exception 'FAILED: reorder'; end if;

  ok := false;
  begin
    perform public.delete_model(m1);
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: an active model was deleted'; end if;
  v := public.set_model_archived(m2, true, (select rev from public.models where id = m2));
  ok := false;
  begin
    perform public.apply_model_ops(m2, jsonb_build_array(jsonb_build_object('op', 'model.update', 'rev', v, 'fields', jsonb_build_object('name', 'X'))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: an archived model was edited'; end if;
  -- Nothing is added to an archived group, and a payload with no groups is refused.
  perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'group.archive', 'id', g2, 'rev', (select rev from public.rule_groups where id = g2))));
  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'rule.create', 'id', gen_random_uuid(), 'groupId', g2, 'beforeId', null,
      'rule', jsonb_build_object('text', 'Into archive.', 'kind', 'check', 'appliesTo', 'always', 'mistakeTagId', null))));
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a rule was added to an archived group'; end if;
  perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'group.restore', 'id', g2, 'rev', (select rev from public.rule_groups where id = g2))));
  ok := false;
  begin
    perform public.create_model(gen_random_uuid(), payload - 'groups');
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a payload with no groups was accepted'; end if;

  -- Its name is free again, so restoring it while another model has that name is refused.
  perform public.create_model(m4, payload || jsonb_build_object('name', 'Check model (2)'));
  if (select name from public.models where id = m4) <> 'Check model (2)' then raise exception 'FAILED: the archived name was not freed'; end if;
  ok := false;
  begin
    perform public.set_model_archived(m2, false, v);
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAILED: a restore duplicated an active name'; end if;
  -- Deleting the last model a tag or category applies to archives it, rather than widening it to every model.
  perform public.apply_tag_ops(jsonb_build_array(
    jsonb_build_object('op', 'category.create', 'id', c2, 'beforeId', null,
      'category', jsonb_build_object('label', 'Only m2', 'pickOne', false, 'required', false, 'models', jsonb_build_array(m2), 'noModel', false)),
    jsonb_build_object('op', 'tag.create', 'id', t2, 'categoryId', c1, 'beforeId', null,
      'tag', jsonb_build_object('value', 'only m2', 'models', jsonb_build_array(m2), 'noModel', false))));
  perform public.delete_model(m2);
  if (select archived_at from public.tag_categories where id = c2) is null or (select archived_at from public.tags where id = t2) is null then
    raise exception 'FAILED: deleting a model widened a tag or category scoped only to it';
  end if;
  if (select archived_at from public.tag_categories where id = c1) is not null then
    raise exception 'FAILED: deleting a model archived a category that applies to others';
  end if;
  if exists (select 1 from public.rules where model_id = m2) or exists (select 1 from public.tag_models where model_id = m2) then
    raise exception 'FAILED: delete left rules or scopes behind';
  end if;

  -- The user narrowed the every-model Mistakes tag and archived a template category, then made
  -- another "Trend": a new model from the template still works.
  perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.update', 'id', x_tag,
    'rev', (select rev from public.tags where id = x_tag), 'fields', jsonb_build_object('models', jsonb_build_array(m1, m3, m4)))));
  perform public.apply_tag_ops(jsonb_build_array(
    jsonb_build_object('op', 'category.archive', 'id', trend_cat, 'rev', (select rev from public.tag_categories where id = trend_cat)),
    jsonb_build_object('op', 'category.create', 'id', gen_random_uuid(), 'beforeId', null,
      'category', jsonb_build_object('label', 'Trend', 'pickOne', false, 'required', false, 'models', '[]'::jsonb, 'noModel', true))));
  perform public.create_model(m5, payload);
  if not exists (select 1 from public.tag_models where tag_id = x_tag and model_id = m5) then
    raise exception 'FAILED: a scoped Mistakes tag did not gain the new model';
  end if;
  if (select label from public.tag_categories where id = trend_cat) <> 'Trend (2)'
    or (select archived_at from public.tag_categories where id = trend_cat) is not null then
    raise exception 'FAILED: the archived template category did not come back under a free name';
  end if;
  ok := false;
  begin
    perform public.create_model(gen_random_uuid(), payload || jsonb_build_object('groups', jsonb_build_array(
      jsonb_build_object('title', 'Big', 'graded', false, 'rules',
        (select jsonb_agg(jsonb_build_object('text', 'R' || i, 'kind', 'check')) from generate_series(1, 100) i)),
      jsonb_build_object('title', 'Big 2', 'graded', false, 'rules',
        (select jsonb_agg(jsonb_build_object('text', 'R' || i, 'kind', 'check')) from generate_series(1, 100) i)),
      jsonb_build_object('title', 'Big 3', 'graded', false, 'rules',
        (select jsonb_agg(jsonb_build_object('text', 'R' || i, 'kind', 'check')) from generate_series(1, 100) i)),
      jsonb_build_object('title', 'Big 4', 'graded', false, 'rules',
        (select jsonb_agg(jsonb_build_object('text', 'R' || i, 'kind', 'check')) from generate_series(1, 100) i)),
      jsonb_build_object('title', 'Big 5', 'graded', false, 'rules',
        (select jsonb_agg(jsonb_build_object('text', 'R' || i, 'kind', 'check')) from generate_series(1, 100) i)),
      jsonb_build_object('title', 'Big 6', 'graded', false, 'rules',
        (select jsonb_agg(jsonb_build_object('text', 'R' || i, 'kind', 'check')) from generate_series(1, 1) i)))));
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a model with 501 rules was accepted'; end if;

  -- A setup with a model that has no template key is refused.
  ok := false;
  begin
    perform public.apply_setup(jsonb_build_object('key', 'check-setup', 'models', jsonb_build_array(payload - 'templateKey')));
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a setup model with no template key was accepted'; end if;

  -- A setup applied twice adds its models once.
  perform public.apply_setup(jsonb_build_object('key', 'check-setup', 'models', jsonb_build_array(
    payload || jsonb_build_object('templateKey', 'one', 'name', 'Setup one'),
    payload || jsonb_build_object('templateKey', 'two', 'name', 'Setup two'))));
  select count(*) into n from public.models;
  perform public.apply_setup(jsonb_build_object('key', 'check-setup', 'models', jsonb_build_array(
    payload || jsonb_build_object('templateKey', 'one', 'name', 'Setup one'),
    payload || jsonb_build_object('templateKey', 'two', 'name', 'Setup two'))));
  if (select count(*) from public.models) <> n then raise exception 'FAILED: a repeated setup added models'; end if;

  -- User B: sees and changes nothing of A's ------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.models;
  if n <> 0 then raise exception 'FAILED: user B sees % of A''s models', n; end if;
  select count(*) into n from public.tags;
  if n <> 0 then raise exception 'FAILED: user B sees % of A''s tags', n; end if;
  select count(*) into n from public.rules;
  if n <> 0 then raise exception 'FAILED: user B sees % of A''s rules', n; end if;
  select count(*) into n from public.tag_models;
  if n <> 0 then raise exception 'FAILED: user B sees A''s tag scopes'; end if;

  ok := false;
  begin
    perform public.apply_model_ops(m1, jsonb_build_array(jsonb_build_object('op', 'model.update', 'rev', 2, 'fields', jsonb_build_object('name', 'B'))));
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B edited A''s model'; end if;
  ok := false;
  begin
    perform public.duplicate_model(m1, gen_random_uuid());
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B copied A''s model'; end if;
  ok := false;
  begin
    perform public.create_model(m1, payload);
  exception when unique_violation then ok := true; end;
  if not ok then raise exception 'FAILED: user B reused A''s model id'; end if;
  ok := false;
  begin
    perform public.delete_model(m1);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B reached A''s model to delete'; end if;
  ok := false;
  begin
    perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.update', 'id', x_tag, 'rev', 4, 'fields', jsonb_build_object('value', 'B'))));
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B edited A''s tag'; end if;
  ok := false;
  begin
    perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.create', 'id', gen_random_uuid(), 'categoryId', c1,
      'beforeId', null, 'tag', jsonb_build_object('value', 'b', 'models', '[]'::jsonb, 'noModel', true))));
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B added a tag to A''s category'; end if;
  ok := false;
  begin
    perform public.set_model_archived(m1, true, (select 1));
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B archived A''s model'; end if;
  perform public.reorder_models(array[m1]);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  if (select sort from public.models where id = m1) <> 2 then raise exception 'FAILED: user B reordered A''s models'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'category.create', 'id', gen_random_uuid(), 'beforeId', null,
    'category', jsonb_build_object('label', 'Mistakes', 'pickOne', false, 'required', false, 'models', '[]'::jsonb, 'noModel', true))));
  perform public.ensure_user_defaults();
  if (select label from public.tag_categories where kind = 'mistakes') <> 'Mistakes (2)' then
    raise exception 'FAILED: the defaults clashed with a category named Mistakes';
  end if;
  ok := false;
  begin
    perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'category.update', 'id', c1, 'rev', 1,
      'fields', jsonb_build_object('label', 'B'))));
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B edited A''s category'; end if;
  ok := false;
  begin
    perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'category.create', 'id', gen_random_uuid(), 'beforeId', null,
      'category', jsonb_build_object('label', 'Scoped', 'pickOne', false, 'required', false, 'models', jsonb_build_array(m1), 'noModel', true))));
  exception when foreign_key_violation then ok := true; end;
  if not ok then raise exception 'FAILED: user B scoped a category to A''s model'; end if;
  if public.create_model(gen_random_uuid(), payload) <> 'check-model' then
    raise exception 'FAILED: slugs are not per user';
  end if;
  -- B's own rule can't take A's Mistakes tag, and B can't add a rule to A's group.
  ok := false;
  begin
    perform public.apply_model_ops((select id from public.models where slug = 'check-model'), jsonb_build_array(
      jsonb_build_object('op', 'rule.update', 'id', (select id from public.rules where kind = 'hard' limit 1), 'rev', 1,
        'fields', jsonb_build_object('mistakeTagId', x_tag))));
  exception when check_violation then ok := sqlerrm like '%not in your Mistakes category%'; end;
  if not ok then raise exception 'FAILED: user B linked A''s Mistakes tag'; end if;
  ok := false;
  begin
    perform public.apply_model_ops((select id from public.models where slug = 'check-model'), jsonb_build_array(
      jsonb_build_object('op', 'rule.create', 'id', gen_random_uuid(), 'groupId', g1, 'beforeId', null,
        'rule', jsonb_build_object('text', 'B.', 'kind', 'check', 'appliesTo', 'always', 'mistakeTagId', null))));
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: user B added a rule to A''s group'; end if;
  ok := false;
  begin
    perform public.apply_tag_ops(jsonb_build_array(jsonb_build_object('op', 'tag.create', 'id', gen_random_uuid(),
      'categoryId', (select id from public.tag_categories where kind = 'setups'), 'beforeId', null,
      'tag', jsonb_build_object('value', 'b', 'models', jsonb_build_array(m1), 'noModel', true))));
  exception when foreign_key_violation then ok := true; end;
  if not ok then raise exception 'FAILED: user B scoped a tag to A''s model'; end if;

  -- Not signed in ------------------------------------------------------------------------------
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  ok := false;
  begin
    perform public.create_model(gen_random_uuid(), payload);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could call create_model'; end if;
  ok := false;
  begin
    select count(*) into n from public.models;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could read models'; end if;

  -- Removing a user takes everything with it, through the no-action tag foreign key.
  perform set_config('role', 'postgres', true);
  delete from auth.users where id in (a, b);
  if exists (select 1 from public.models where user_id in (a, b)) or exists (select 1 from public.tags where user_id in (a, b))
    or exists (select 1 from public.rules where user_id in (a, b)) then
    raise exception 'FAILED: rows survived their user';
  end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
