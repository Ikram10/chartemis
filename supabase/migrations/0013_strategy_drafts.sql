-- 0013: saving a model draft in one call (docs/phases/phase-3.md, 3C-i).
--
-- The editor saves a whole draft at once: the five criteria, the automatic fails and the checklist
-- (Q99). Writing four tables through PostgREST is four requests, so a failure halfway would leave a
-- draft half saved. save_draft does it in one transaction: it all lands or nothing does. It also
-- becomes the only way to write those rows (direct writes are revoked at the end).
--
-- Also Q104 (Ikram, 24 Nov 2026): a new draft no longer copies the published version's source line.
-- Only the seeded version 1 names a doc version ("audit_rubric.md v3.5 §1"); an edited version
-- doesn't come from a doc.
--
-- And at publish (strategy_version_problem), save_draft where it applies:
--   * Q55: a fail's Mistakes tag must be used on the model;
--   * Q107: a criterion is one line;
--   * Q108/Q109: each automatic fail adds only its own Mistakes tag.
--
-- The taxonomy's save function comes in 3C-ii.

-- Q104: start_draft and start_taxonomy_draft as in 0012, except that the draft's source is blank.
-- `create or replace` keeps each function's grants.

create or replace function public.start_draft(p_strategy uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  draft uuid;
  latest public.strategy_versions;
  g record;
  gid uuid;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  perform 1 from public.strategies where id = p_strategy and user_id = me for update;
  if not found then
    raise exception 'Model not found' using errcode = 'P0002';
  end if;

  select id into draft from public.strategy_versions where strategy_id = p_strategy and user_id = me and status = 'draft';
  if draft is not null then
    return draft;
  end if;

  select * into latest from public.strategy_versions
  where strategy_id = p_strategy and user_id = me and status = 'published'
  order by number desc limit 1;
  if latest.id is null then
    raise exception 'The model has no published version' using errcode = 'P0002';
  end if;

  insert into public.strategy_versions (user_id, strategy_id, based_on_id, source)
  values (me, p_strategy, latest.id, '')
  returning id into draft;

  insert into public.rubric_criteria (user_id, version_id, star, criterion)
  select me, draft, c.star, c.criterion from public.rubric_criteria c where c.version_id = latest.id and c.user_id = me;

  insert into public.auto_fail_rules (user_id, version_id, key, label, mistake_tag, sort)
  select me, draft, f.key, f.label, f.mistake_tag, f.sort from public.auto_fail_rules f where f.version_id = latest.id and f.user_id = me;

  for g in select * from public.rule_groups where version_id = latest.id and user_id = me order by sort, title loop
    insert into public.rule_groups (user_id, version_id, title, sort) values (me, draft, g.title, g.sort) returning id into gid;
    insert into public.rules (user_id, version_id, group_id, title, outcome_scope, sort)
    select me, draft, gid, r.title, r.outcome_scope, r.sort from public.rules r where r.group_id = g.id and r.user_id = me;
  end loop;

  return draft;
end;
$$;

create or replace function public.start_taxonomy_draft()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  draft uuid;
  latest public.taxonomy_versions;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('taxonomy:' || me::text, 0));
  select id into draft from public.taxonomy_versions where user_id = me and status = 'draft';
  if draft is not null then
    return draft;
  end if;

  select * into latest from public.taxonomy_versions where user_id = me and status = 'published' order by number desc limit 1;
  if latest.id is null then
    raise exception 'No published taxonomy' using errcode = 'P0002';
  end if;

  insert into public.taxonomy_versions (user_id, based_on_id, source)
  values (me, latest.id, '')
  returning id into draft;

  perform public.copy_taxonomy_rows(latest.id, draft, me);
  return draft;
end;
$$;

-- Q108/Q109 (Ikram, 24 Nov 2026): each automatic fail adds only its own Mistakes tag, as
-- audit_rubric §1 pairs them (core `AUTOMATIC_FAILS`). Null for an unknown key. Used by save_draft and
-- strategy_version_problem, so the pairs live in one place here. A new fail needs its key added here,
-- in the `auto_fail_rules.key` check (0012) and in core `AUTOMATIC_FAILS`.
create function public.auto_fail_mistake_tag(p_key text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_key
    when 'no-dxy-confirmation' then 'no dxy confirmation'
    when 'dual-sweep' then 'dual sweep violation'
    when 'wrong-trigger' then 'wrong trigger'
  end;
$$;

revoke execute on function public.auto_fail_mistake_tag(text) from public, anon, authenticated;

-- What stops a model version from being published: 0012's checks plus three from 24 Nov 2026,
-- mirrored by core `strategyProblems`:
--   * Q107: each criterion is one line (audit_rubric §1 is a table, so no line breaks);
--   * Q108/Q109: each fail adds its own Mistakes tag (auto_fail_mistake_tag);
--   * Q55: a fail's Mistakes tag is used on the model. A tag (or its category) with a `models` list
--     that leaves the model out is refused, so Traditional SMC can't publish a fail adding a tag that
--     core `checkTradeTags` would then refuse on its trades (ux-reviewer).
-- The tag must still be in the latest published taxonomy (Q100, Q106 kept). The seed and publish_draft
-- call this, so the seed is held to the same rules. `create or replace` keeps 0012's revoke; it is
-- restated below.
create or replace function public.strategy_version_problem(p_version uuid, p_user uuid)
returns text
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  version_model text;
  taxonomy uuid;
  missing text;
  fail_key text;
begin
  if (select count(*) from public.rubric_criteria c
      where c.version_id = p_version and c.user_id = p_user and pg_catalog.btrim(c.criterion) <> '') <> 5 then
    return 'A version needs five criteria';
  end if;
  if exists (select 1 from public.rubric_criteria c
             where c.version_id = p_version and c.user_id = p_user and c.criterion ~ '[\r\n]') then
    return 'A criterion must be one line';
  end if;

  select f.key, public.auto_fail_mistake_tag(f.key) into fail_key, missing
  from public.auto_fail_rules f
  where f.version_id = p_version and f.user_id = p_user
    and f.mistake_tag is distinct from public.auto_fail_mistake_tag(f.key)
  order by f.sort
  limit 1;
  if fail_key is not null then
    return 'The automatic fail "' || fail_key || '" adds only the Mistakes tag "' || missing || '"';
  end if;

  select s.model into version_model
  from public.strategy_versions v join public.strategies s on s.id = v.strategy_id and s.user_id = v.user_id
  where v.id = p_version and v.user_id = p_user;
  if version_model = 'smc' and exists (
    select 1 from public.auto_fail_rules f where f.version_id = p_version and f.user_id = p_user and f.key = 'dual-sweep'
  ) then
    return 'Dual sweep is not an automatic fail on Traditional SMC';
  end if;

  select t.id into taxonomy from public.taxonomy_versions t
  where t.user_id = p_user and t.status = 'published' order by t.number desc limit 1;
  select f.mistake_tag into missing
  from public.auto_fail_rules f
  where f.version_id = p_version and f.user_id = p_user
    and not exists (
      select 1 from public.tags g join public.tag_categories c on c.id = g.category_id
      where g.taxonomy_version_id = taxonomy and g.user_id = p_user and c.key = 'mistakes' and g.value = f.mistake_tag
    )
  limit 1;
  if missing is not null then
    return 'The Mistakes tag "' || missing || '" is not in the taxonomy';
  end if;

  -- Q55: the tag exists (checked above), so look at its scope and its category's.
  select f.mistake_tag into missing
  from public.auto_fail_rules f
  join public.tags g on g.taxonomy_version_id = taxonomy and g.user_id = p_user and g.value = f.mistake_tag
  join public.tag_categories c on c.id = g.category_id and c.user_id = p_user and c.key = 'mistakes'
  where f.version_id = p_version and f.user_id = p_user
    and ((g.models is not null and not (version_model = any (g.models)))
         or (c.models is not null and not (version_model = any (c.models))))
  order by f.sort
  limit 1;
  if missing is not null then
    -- The fixed model label (core `MODEL_LABELS`), not the user's own name for the model.
    return 'The Mistakes tag "' || missing || '" is not used on '
      || case version_model when 'slq' then 'SLQ' when 'smc' then 'Traditional SMC' else 'SMC 2.0' end;
  end if;
  return null;
end;
$$;

revoke execute on function public.strategy_version_problem(uuid, uuid) from public, anon, authenticated;

-- True when p is a JSON object with no keys outside p_keys. plpgsql, so the type check runs before
-- the key check (a SQL expression doesn't promise an order, and `-` fails on a scalar).
create function public.jsonb_object_within(p jsonb, p_keys text[])
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if pg_catalog.jsonb_typeof(p) is distinct from 'object' then
    return false;
  end if;
  return (p - p_keys) = '{}'::jsonb;
end;
$$;

revoke execute on function public.jsonb_object_within(jsonb, text[]) from public, anon, authenticated;

-- Replaces a draft's content in one transaction. p_content is core `StrategyContent`:
--   {model?, criteria: {"1".."5": text}, automaticFails: [{key, label, mistakeTag}],
--    checklist: [{title, rules: [{title, scope}]}]}
-- Sort is the position in the array, from 1, as in the seed. A draft may be incomplete (a blank
-- criterion, or a fail publishing would refuse): publish_draft checks that, not this. What is
-- refused here is a payload of the wrong shape, a criterion on more than one line (Q107), a fail
-- adding any Mistakes tag but its own (Q108/Q109), and anything the table checks refuse (text too
-- long or not trimmed, a blank title or label). Any refusal leaves the draft as it was.
create function public.save_draft(p_version uuid, p_content jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v public.strategy_versions;
  version_model text;
  criteria jsonb := p_content -> 'criteria';
  fails jsonb := p_content -> 'automaticFails';
  checklist jsonb := p_content -> 'checklist';
  item jsonb;
  r jsonb;
  g record;
  gid uuid;
  n integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  -- FOR UPDATE, as publish_draft and discard_draft take it, so a save never lands after Publish or
  -- Discard: it waits, then finds the version published (refused) or gone (not found).
  select * into v from public.strategy_versions where id = p_version and user_id = me for update;
  if v.id is null then
    raise exception 'Version not found' using errcode = 'P0002';
  end if;
  if v.status <> 'draft' then
    raise exception 'A published version cannot change' using errcode = '23514';
  end if;

  -- The shape, checked in full before anything is written.
  if not public.jsonb_object_within(p_content, array['model', 'criteria', 'automaticFails', 'checklist']) then
    raise exception 'The content has an unknown field' using errcode = '23514';
  end if;

  if p_content ? 'model' then
    select s.model into version_model from public.strategies s where s.id = v.strategy_id and s.user_id = me;
    if pg_catalog.jsonb_typeof(p_content -> 'model') is distinct from 'string' or p_content ->> 'model' is distinct from version_model then
      raise exception 'The content is for another model' using errcode = '23514';
    end if;
  end if;

  -- Two ifs, so jsonb_each only ever sees an object.
  if not public.jsonb_object_within(criteria, array['1', '2', '3', '4', '5']) then
    raise exception 'The content needs a criterion for each star, 1 to 5' using errcode = '23514';
  end if;
  if (select pg_catalog.count(*) from pg_catalog.jsonb_each(criteria) e where pg_catalog.jsonb_typeof(e.value) = 'string') <> 5 then
    raise exception 'The content needs a criterion for each star, 1 to 5' using errcode = '23514';
  end if;
  -- Q107: one line each, even in a draft (a draft can be blank, but not a shape §1 can't hold).
  if exists (select 1 from pg_catalog.jsonb_each_text(criteria) e where e.value ~ '[\r\n]') then
    raise exception 'A criterion must be one line' using errcode = '23514';
  end if;

  if pg_catalog.jsonb_typeof(fails) is distinct from 'array' then
    raise exception 'The automatic fails must be a list' using errcode = '23514';
  end if;
  for item in select x from pg_catalog.jsonb_array_elements(fails) x loop
    if not public.jsonb_object_within(item, array['key', 'label', 'mistakeTag'])
       or pg_catalog.jsonb_typeof(item -> 'key') is distinct from 'string'
       or pg_catalog.jsonb_typeof(item -> 'label') is distinct from 'string'
       or pg_catalog.jsonb_typeof(item -> 'mistakeTag') is distinct from 'string' then
      raise exception 'Each automatic fail needs a key, a label and a Mistakes tag' using errcode = '23514';
    end if;
    if public.auto_fail_mistake_tag(item ->> 'key') is null then
      raise exception 'Unknown automatic fail' using errcode = '23514';
    end if;
    -- Q108/Q109: the fail adds its own Mistakes tag and no other.
    if item ->> 'mistakeTag' is distinct from public.auto_fail_mistake_tag(item ->> 'key') then
      raise exception 'Each automatic fail adds only its own Mistakes tag' using errcode = '23514';
    end if;
  end loop;
  if (select pg_catalog.count(distinct x ->> 'key') from pg_catalog.jsonb_array_elements(fails) x) <> pg_catalog.jsonb_array_length(fails) then
    raise exception 'An automatic fail is listed twice' using errcode = '23514';
  end if;

  if pg_catalog.jsonb_typeof(checklist) is distinct from 'array' then
    raise exception 'The checklist must be a list' using errcode = '23514';
  end if;
  if pg_catalog.jsonb_array_length(checklist) > 50 then
    raise exception 'A checklist has at most 50 groups' using errcode = '23514';
  end if;
  for item in select x from pg_catalog.jsonb_array_elements(checklist) x loop
    if not public.jsonb_object_within(item, array['title', 'rules'])
       or pg_catalog.jsonb_typeof(item -> 'title') is distinct from 'string'
       or pg_catalog.jsonb_typeof(item -> 'rules') is distinct from 'array' then
      raise exception 'Each checklist group needs a title and a list of rules' using errcode = '23514';
    end if;
    if pg_catalog.jsonb_array_length(item -> 'rules') > 100 then
      raise exception 'A checklist group has at most 100 rules' using errcode = '23514';
    end if;
    for r in select x from pg_catalog.jsonb_array_elements(item -> 'rules') x loop
      if not public.jsonb_object_within(r, array['title', 'scope'])
         or pg_catalog.jsonb_typeof(r -> 'title') is distinct from 'string'
         or pg_catalog.jsonb_typeof(r -> 'scope') is distinct from 'string' then
        raise exception 'Each checklist rule needs a title and an outcome scope' using errcode = '23514';
      end if;
      if r ->> 'scope' not in ('always', 'winner', 'loser', 'breakeven') then
        raise exception 'Unknown outcome scope' using errcode = '23514';
      end if;
    end loop;
    -- The unique indexes would refuse these too, but as 23505; one code for every refusal.
    if (select pg_catalog.count(distinct pg_catalog.lower(x ->> 'title')) from pg_catalog.jsonb_array_elements(item -> 'rules') x)
       <> pg_catalog.jsonb_array_length(item -> 'rules') then
      raise exception 'Two rules in a group share a title' using errcode = '23514';
    end if;
  end loop;
  if (select pg_catalog.count(distinct pg_catalog.lower(x ->> 'title')) from pg_catalog.jsonb_array_elements(checklist) x)
     <> pg_catalog.jsonb_array_length(checklist) then
    raise exception 'Two checklist groups share a title' using errcode = '23514';
  end if;

  -- The write. Each row guard (0012) share-locks this version, which this transaction already holds
  -- FOR UPDATE, and lets the change through because the version is a draft.

  -- A draft always has its five criterion rows (start_draft copies them); only their text changes.
  update public.rubric_criteria c
  set criterion = criteria ->> c.star::text
  where c.version_id = p_version and c.user_id = me;
  get diagnostics n = row_count;
  if n <> 5 then
    raise exception 'The draft is missing a criterion' using errcode = '23514';
  end if;

  delete from public.auto_fail_rules where version_id = p_version and user_id = me;
  insert into public.auto_fail_rules (user_id, version_id, key, label, mistake_tag, sort)
  select me, p_version, f.item ->> 'key', f.item ->> 'label', f.item ->> 'mistakeTag', f.ord::int
  from pg_catalog.jsonb_array_elements(fails) with ordinality as f(item, ord);

  delete from public.rules where version_id = p_version and user_id = me;
  delete from public.rule_groups where version_id = p_version and user_id = me;
  for g in select x.item, x.ord from pg_catalog.jsonb_array_elements(checklist) with ordinality as x(item, ord) loop
    insert into public.rule_groups (user_id, version_id, title, sort)
    values (me, p_version, g.item ->> 'title', g.ord::int)
    returning id into gid;

    insert into public.rules (user_id, version_id, group_id, title, outcome_scope, sort)
    select me, p_version, gid, x.item ->> 'title', x.item ->> 'scope', x.ord::int
    from pg_catalog.jsonb_array_elements(g.item -> 'rules') with ordinality as x(item, ord);
  end loop;
end;
$$;

revoke execute on function public.save_draft(uuid, jsonb) from public, anon;
grant execute on function public.save_draft(uuid, jsonb) to authenticated;

-- save_draft is now the only way to write a model version's rows. 0012 let users write them
-- directly; nothing in the app does, and leaving it open would let a caller skip the shape checks
-- above and could deadlock with save_draft (a direct write locks the child row, then waits for the
-- version; save_draft holds the version, then waits for the child row). A table-level revoke also
-- removes the column grants. Reads are unchanged. The taxonomy tables keep their grants until
-- 3C-ii brings their own save function.
revoke insert, update, delete on table public.rubric_criteria, public.auto_fail_rules, public.rule_groups, public.rules
from authenticated;

-- Q104 for drafts started before this migration: none is expected (no screen starts one yet), but
-- one would otherwise publish with a source line it didn't come from. The lock lets drafts change.
update public.strategy_versions set source = '' where status = 'draft' and source <> '';
update public.taxonomy_versions set source = '' where status = 'draft' and source <> '';
