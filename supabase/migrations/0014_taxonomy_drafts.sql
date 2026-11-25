-- 0014: saving a taxonomy draft in one call (docs/phases/phase-3.md, 3C-ii).
--
-- Q103 (24 Nov 2026): each tag gets a stable lineage_id, its identity across taxonomy versions. A new
-- tag gets a new one; start_taxonomy_draft copies it, so a renamed or re-described tag keeps it.
-- Reports group by category key + lineage.
--
-- save_taxonomy_draft replaces a draft's categories and tags in one transaction, as save_draft (0013)
-- does for a model version, and becomes the only way to write those rows (direct writes revoked at
-- the end, as 0013 promised).
--
-- The editor can't change the categories the app derives or fixes (core LOCKED_CATEGORIES): Model
-- (the three models are fixed in V1), Execution Window and Session (derived from the open time,
-- design-direction §4). A category's source line can't change; a new category has none.
--
-- And at publish (taxonomy_version_problem), Q55 in reverse: a Mistakes tag that a model's current
-- automatic fail adds must stay used on that model, so narrowing `wrong trigger` (or Mistakes) off
-- Traditional SMC is refused while SMC's fail adds it.
--
-- Q110 (Ikram, 24 Nov 2026): what the playbook states as structure is enforced, not edited. Against
-- the version the draft came from: a kept category keeps the models it is used on; a kept tag keeps
-- its models, its setup's model and its pick group; no new tag joins a pick group; a pick-group tag
-- can't be removed; and a model or discretion that had a setup tag keeps one (playbook §8). A pick
-- group only exists in Setups. Names, descriptions, new tags and other removals stay editable.

-- Q103: the lineage. Adding the column fills every existing row with its own id; rows are only ever
-- version 1 or a copy of it, so the one fix needed is a draft copied before this migration, which
-- takes its base's lineage by category key and value.
-- The backfill below is right only while no user has published a second taxonomy version (no screen
-- could, before 3C-ii). Stop rather than give such a version lineages unrelated to version 1.
do $guard$
begin
  if exists (select 1 from public.taxonomy_versions where status = 'published' and number > 1) then
    raise exception '0014: a taxonomy version after 1 exists; its tags need their lineage set by hand first';
  end if;
end;
$guard$;

alter table public.tags add column lineage_id uuid not null default gen_random_uuid();

update public.tags d
set lineage_id = b.lineage_id
from public.tag_categories dc, public.taxonomy_versions dv, public.tag_categories bc, public.tags b
where dc.id = d.category_id and dv.id = d.taxonomy_version_id and dv.status = 'draft'
  and bc.taxonomy_version_id = dv.based_on_id and bc.user_id = d.user_id and bc.key = dc.key
  and b.category_id = bc.id and b.value = d.value;

alter table public.tags add constraint tags_category_lineage_unique unique (category_id, lineage_id);
create index tags_lineage_idx on public.tags (user_id, lineage_id);

-- As 0012, with the lineage copied. `create or replace` keeps the grants (none).
create or replace function public.copy_taxonomy_rows(p_from uuid, p_to uuid, p_user uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c record;
  new_category uuid;
begin
  for c in select * from public.tag_categories where taxonomy_version_id = p_from and user_id = p_user order by sort, key loop
    insert into public.tag_categories (user_id, taxonomy_version_id, key, label, description, src, models, sort)
    values (p_user, p_to, c.key, c.label, c.description, c.src, c.models, c.sort)
    returning id into new_category;

    insert into public.tags (user_id, taxonomy_version_id, category_id, value, description, aliases, setup_model, pick_group, pick_required, models, sort, lineage_id)
    select p_user, p_to, new_category, t.value, t.description, t.aliases, t.setup_model, t.pick_group, t.pick_required, t.models, t.sort, t.lineage_id
    from public.tags t
    where t.category_id = c.id and t.user_id = p_user;
  end loop;
end;
$$;

-- One category of a version as JSON, in a fixed shape, so two versions' copies can be compared.
create function public.taxonomy_category_json(p_version uuid, p_user uuid, p_key text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'label', c.label, 'description', c.description, 'src', c.src, 'models', pg_catalog.to_jsonb(c.models),
    'tags', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'value', t.value, 'description', t.description, 'aliases', pg_catalog.to_jsonb(t.aliases), 'setup_model', t.setup_model,
        'pick_group', t.pick_group, 'pick_required', t.pick_required, 'models', pg_catalog.to_jsonb(t.models), 'lineage', t.lineage_id
      ) order by t.sort, t.value)
      from public.tags t where t.category_id = c.id and t.user_id = p_user
    ), '[]'::jsonb))
  from public.tag_categories c
  where c.taxonomy_version_id = p_version and c.user_id = p_user and c.key = p_key;
$$;

revoke execute on function public.taxonomy_category_json(uuid, uuid, text) from public, anon, authenticated;

-- True when p is null, absent (SQL null) or a JSON array of strings.
create function public.jsonb_is_text_array(p jsonb, p_allow_null boolean)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p is null or pg_catalog.jsonb_typeof(p) = 'null' then
    return p_allow_null;
  end if;
  if pg_catalog.jsonb_typeof(p) <> 'array' then
    return false;
  end if;
  return not exists (select 1 from pg_catalog.jsonb_array_elements(p) x where pg_catalog.jsonb_typeof(x) <> 'string');
end;
$$;

revoke execute on function public.jsonb_is_text_array(jsonb, boolean) from public, anon, authenticated;

-- Replaces a taxonomy draft's content in one transaction. p_content is core `TaxonomyContent`:
--   {categories: [{id, label, src?, description?, models?,
--                  tags: [{value, description?, aliases?, model?, pick?: {group, required}, models?, lineage?}]}]}
-- `id` is the category key. Sort is the position in the array, from 1. A tag's lineage is one of the
-- base version's lineages in the same category (Q103), or absent for a new tag. A draft may be
-- incomplete (a dropped Mistakes tag a fail uses): publish checks that, not this. Refused here: the
-- wrong shape; duplicate keys, names or lineages; a name on more than one line; a lineage from
-- elsewhere; a changed source line; an edit of a locked category; and anything the table checks
-- refuse. Any refusal leaves the draft as it was.
create function public.save_taxonomy_draft(p_version uuid, p_content jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v public.taxonomy_versions;
  cats jsonb := p_content -> 'categories';
  cat jsonb;
  t jsonb;
  c record;
  new_category uuid;
  locked_key text;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  -- FOR UPDATE, as publish_taxonomy_draft and discard take it, so a save never lands after them.
  select * into v from public.taxonomy_versions where id = p_version and user_id = me for update;
  if v.id is null then
    raise exception 'Version not found' using errcode = 'P0002';
  end if;
  if v.status <> 'draft' then
    raise exception 'A published version cannot change' using errcode = '23514';
  end if;
  if v.based_on_id is null then
    raise exception 'The draft has no version it came from' using errcode = '23514';
  end if;

  -- The shape, checked in full before anything is written.
  if not public.jsonb_object_within(p_content, array['categories']) or pg_catalog.jsonb_typeof(cats) is distinct from 'array' then
    raise exception 'The content needs a list of categories' using errcode = '23514';
  end if;
  if pg_catalog.jsonb_array_length(cats) > 40 then
    raise exception 'A taxonomy has at most 40 categories' using errcode = '23514';
  end if;
  for cat in select x from pg_catalog.jsonb_array_elements(cats) x loop
    if not public.jsonb_object_within(cat, array['id', 'label', 'src', 'description', 'models', 'tags'])
       or pg_catalog.jsonb_typeof(cat -> 'id') is distinct from 'string'
       or pg_catalog.jsonb_typeof(cat -> 'label') is distinct from 'string'
       or (cat ? 'src' and pg_catalog.jsonb_typeof(cat -> 'src') not in ('string', 'null'))
       or (cat ? 'description' and pg_catalog.jsonb_typeof(cat -> 'description') not in ('string', 'null'))
       or not public.jsonb_is_text_array(cat -> 'models', true)
       or pg_catalog.jsonb_typeof(cat -> 'tags') is distinct from 'array' then
      raise exception 'Each category needs a key, a name and a list of tags' using errcode = '23514';
    end if;
    if cat ->> 'id' !~ '^[a-z][A-Za-z0-9]{0,39}$' then
      raise exception 'A category key is letters and digits, starting with a lower-case letter' using errcode = '23514';
    end if;
    if cat ->> 'label' ~ '[\r\n]' then
      raise exception 'A name must be one line' using errcode = '23514';
    end if;
    if pg_catalog.jsonb_array_length(cat -> 'tags') > 200 then
      raise exception 'A category has at most 200 tags' using errcode = '23514';
    end if;
    for t in select x from pg_catalog.jsonb_array_elements(cat -> 'tags') x loop
      if not public.jsonb_object_within(t, array['value', 'description', 'aliases', 'model', 'pick', 'models', 'lineage'])
         or pg_catalog.jsonb_typeof(t -> 'value') is distinct from 'string'
         or (t ? 'description' and pg_catalog.jsonb_typeof(t -> 'description') not in ('string', 'null'))
         or not public.jsonb_is_text_array(t -> 'aliases', true)
         or (t ? 'model' and pg_catalog.jsonb_typeof(t -> 'model') not in ('string', 'null'))
         or not public.jsonb_is_text_array(t -> 'models', true)
         or (t ? 'lineage' and pg_catalog.jsonb_typeof(t -> 'lineage') not in ('string', 'null')) then
        raise exception 'Each tag needs a name' using errcode = '23514';
      end if;
      if t ? 'pick' and pg_catalog.jsonb_typeof(t -> 'pick') <> 'null'
         and (not public.jsonb_object_within(t -> 'pick', array['group', 'required'])
              or pg_catalog.jsonb_typeof(t -> 'pick' -> 'group') is distinct from 'string'
              or pg_catalog.jsonb_typeof(t -> 'pick' -> 'required') is distinct from 'boolean') then
        raise exception 'A pick group needs a name and whether it is required' using errcode = '23514';
      end if;
      if t ->> 'value' ~ '[\r\n]' then
        raise exception 'A name must be one line' using errcode = '23514';
      end if;
      -- Older names follow the tag-name rules: trimmed, 1 to 80 characters, one line, no repeats.
      if exists (
        select 1 from pg_catalog.jsonb_array_elements_text(coalesce(t -> 'aliases', '[]'::jsonb)) a
        where a <> pg_catalog.btrim(a) or pg_catalog.char_length(a) not between 1 and 80 or a ~ '[\r\n]'
      ) or (
        select pg_catalog.count(*) - pg_catalog.count(distinct pg_catalog.lower(a)) from pg_catalog.jsonb_array_elements_text(coalesce(t -> 'aliases', '[]'::jsonb)) a
      ) > 0 then
        raise exception 'An older name must be one trimmed line of 1 to 80 characters, listed once' using errcode = '23514';
      end if;
      if t ->> 'lineage' is not null and t ->> 'lineage' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'A tag came from another category or version' using errcode = '23514';
      end if;
    end loop;
    -- The unique constraints would refuse some of these, but as 23505 and case-sensitively.
    if (select pg_catalog.count(distinct pg_catalog.lower(pg_catalog.btrim(x ->> 'value'))) from pg_catalog.jsonb_array_elements(cat -> 'tags') x)
       <> pg_catalog.jsonb_array_length(cat -> 'tags') then
      raise exception 'Two tags in a category share a name' using errcode = '23514';
    end if;
    if (select pg_catalog.count(*) - pg_catalog.count(distinct x ->> 'lineage') from pg_catalog.jsonb_array_elements(cat -> 'tags') x where x ->> 'lineage' is not null) > 0 then
      raise exception 'Two tags in a category are the same tag' using errcode = '23514';
    end if;
    -- Q103: a kept tag is one the base had, in the same category.
    if exists (
      select 1 from pg_catalog.jsonb_array_elements(cat -> 'tags') x
      where x ->> 'lineage' is not null
        and not exists (
          select 1 from public.tags b join public.tag_categories bc on bc.id = b.category_id
          where b.taxonomy_version_id = v.based_on_id and b.user_id = me and bc.key = cat ->> 'id' and b.lineage_id = (x ->> 'lineage')::uuid
        )
    ) then
      raise exception 'A tag came from another category or version' using errcode = '23514';
    end if;
    -- A category's source line is the doc it came from; it can't change, and a new category has none.
    if cat ->> 'src' is not null and cat ->> 'src' is distinct from coalesce(
      (select bc.src from public.tag_categories bc where bc.taxonomy_version_id = v.based_on_id and bc.user_id = me and bc.key = cat ->> 'id'), '') then
      raise exception 'A category''s source can''t change' using errcode = '23514';
    end if;
  end loop;
  if (select pg_catalog.count(distinct pg_catalog.lower(x ->> 'id')) from pg_catalog.jsonb_array_elements(cats) x) <> pg_catalog.jsonb_array_length(cats) then
    raise exception 'Two categories share a key' using errcode = '23514';
  end if;
  if (select pg_catalog.count(distinct pg_catalog.lower(pg_catalog.btrim(x ->> 'label'))) from pg_catalog.jsonb_array_elements(cats) x) <> pg_catalog.jsonb_array_length(cats) then
    raise exception 'Two categories share a name' using errcode = '23514';
  end if;

  -- The write. Each row guard (0012) share-locks this version, which this transaction holds FOR
  -- UPDATE, and lets the change through because the version is a draft. Deleting a category takes
  -- its tags with it.
  delete from public.tag_categories where taxonomy_version_id = p_version and user_id = me;
  for c in select x.item, x.ord from pg_catalog.jsonb_array_elements(cats) with ordinality as x(item, ord) loop
    insert into public.tag_categories (user_id, taxonomy_version_id, key, label, description, src, models, sort)
    values (
      me, p_version, c.item ->> 'id', c.item ->> 'label', nullif(c.item ->> 'description', ''),
      coalesce((select bc.src from public.tag_categories bc where bc.taxonomy_version_id = v.based_on_id and bc.user_id = me and bc.key = c.item ->> 'id'), ''),
      public.jsonb_text_array(c.item -> 'models'), c.ord::int
    )
    returning id into new_category;

    insert into public.tags (user_id, taxonomy_version_id, category_id, value, description, aliases, setup_model, pick_group, pick_required, models, sort, lineage_id)
    select me, p_version, new_category, x.item ->> 'value', nullif(x.item ->> 'description', ''),
           coalesce(public.jsonb_text_array(x.item -> 'aliases'), '{}'), x.item ->> 'model',
           x.item -> 'pick' ->> 'group', (x.item -> 'pick' ->> 'required')::boolean,
           public.jsonb_text_array(x.item -> 'models'), x.ord::int,
           coalesce((x.item ->> 'lineage')::uuid, pg_catalog.gen_random_uuid())
    from pg_catalog.jsonb_array_elements(c.item -> 'tags') with ordinality as x(item, ord);
  end loop;

  -- The locked categories, written as sent, must come out the same as the base's (or the base had
  -- none). Checked on the rows, so it compares exactly what is stored; a refusal rolls it all back.
  foreach locked_key in array array['model', 'executionWindow', 'session'] loop
    if exists (select 1 from public.tag_categories bc where bc.taxonomy_version_id = v.based_on_id and bc.user_id = me and bc.key = locked_key)
       and public.taxonomy_category_json(p_version, me, locked_key) is distinct from public.taxonomy_category_json(v.based_on_id, me, locked_key) then
      raise exception 'The Model, Execution Window and Session categories can''t be edited or removed' using errcode = '23514';
    end if;
  end loop;
end;
$$;

revoke execute on function public.save_taxonomy_draft(uuid, jsonb) from public, anon;
grant execute on function public.save_taxonomy_draft(uuid, jsonb) to authenticated;

-- Q110 helpers. Two model lists are the same set (null = every model).
create function public.same_scope(a text[], b text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select (a is null and b is null)
    or (a is not null and b is not null
        and (select coalesce(pg_catalog.array_agg(x order by x), '{}') from pg_catalog.unnest(a) x)
          = (select coalesce(pg_catalog.array_agg(x order by x), '{}') from pg_catalog.unnest(b) x));
$$;

-- True when the version has a setup tag of the scope that is not a context pick (pro trend, counter
-- trend, pd swept), in a Setups category that applies to the scope.
create function public.has_plain_setup(p_version uuid, p_user uuid, p_scope text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.tags g join public.tag_categories c on c.id = g.category_id
    where g.taxonomy_version_id = p_version and g.user_id = p_user and c.key = 'setups'
      and (c.models is null or p_scope = any (c.models))
      and g.setup_model = p_scope and g.pick_group is null
      and (g.models is null or p_scope = any (g.models))
  );
$$;

revoke execute on function public.same_scope(text[], text[]) from public, anon, authenticated;
revoke execute on function public.has_plain_setup(uuid, uuid, text) from public, anon, authenticated;

-- As 0012, plus Q55 in reverse and Q110 at the end. `create or replace` keeps the grants (none).
create or replace function public.taxonomy_version_problem(p_version uuid, p_user uuid)
returns text
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  missing text;
  narrowed record;
  base_id uuid;
begin
  if not exists (select 1 from public.tag_categories c where c.taxonomy_version_id = p_version and c.user_id = p_user and c.key = 'setups')
     or not exists (select 1 from public.tag_categories c where c.taxonomy_version_id = p_version and c.user_id = p_user and c.key = 'mistakes') then
    return 'A taxonomy needs its Setups and Mistakes categories';
  end if;

  if exists (
    select 1 from public.tags g join public.tag_categories c on c.id = g.category_id
    where g.taxonomy_version_id = p_version and g.user_id = p_user
      and ((c.key = 'setups') <> (g.setup_model is not null))
  ) then
    return 'Every Setups tag, and only a Setups tag, names its model';
  end if;

  if exists (
    select 1 from public.tags g
    where g.taxonomy_version_id = p_version and g.user_id = p_user and g.pick_group is not null
    group by g.pick_group having count(distinct g.pick_required) > 1
  ) then
    return 'A pick group is either required or optional';
  end if;

  if exists (
    select 1 from public.tag_categories c
    where c.taxonomy_version_id = p_version and c.user_id = p_user and c.models is not null
      and cardinality(c.models) <> (select count(distinct m) from unnest(c.models) m)
  ) or exists (
    select 1 from public.tags g
    where g.taxonomy_version_id = p_version and g.user_id = p_user and g.models is not null
      and cardinality(g.models) <> (select count(distinct m) from unnest(g.models) m)
  ) then
    return 'A model is listed twice';
  end if;

  select f.mistake_tag into missing
  from public.auto_fail_rules f
  join public.strategy_versions v on v.id = f.version_id and v.user_id = f.user_id
  join public.strategies s on s.id = v.strategy_id and s.user_id = v.user_id
  where f.user_id = p_user and v.status = 'published'
    and v.number = (select max(v2.number) from public.strategy_versions v2 where v2.strategy_id = v.strategy_id and v2.status = 'published')
    and not exists (
      select 1 from public.tags g join public.tag_categories c on c.id = g.category_id
      where g.taxonomy_version_id = p_version and g.user_id = p_user and c.key = 'mistakes' and g.value = f.mistake_tag
    )
  order by s.sort, f.sort
  limit 1;
  if missing is not null then
    return 'The Mistakes tag "' || missing || '" is used by an automatic fail';
  end if;

  -- Q55 in reverse: the tag is still there, but scoped (on the tag or the category) away from a
  -- model whose current fail adds it.
  select f.mistake_tag, s.model into narrowed
  from public.auto_fail_rules f
  join public.strategy_versions v on v.id = f.version_id and v.user_id = f.user_id
  join public.strategies s on s.id = v.strategy_id and s.user_id = v.user_id
  where f.user_id = p_user and v.status = 'published'
    and v.number = (select max(v2.number) from public.strategy_versions v2 where v2.strategy_id = v.strategy_id and v2.status = 'published')
    and not exists (
      select 1 from public.tags g join public.tag_categories c on c.id = g.category_id
      where g.taxonomy_version_id = p_version and g.user_id = p_user and c.key = 'mistakes' and g.value = f.mistake_tag
        and (c.models is null or s.model = any (c.models))
        and (g.models is null or s.model = any (g.models))
    )
  order by s.sort, f.sort
  limit 1;
  if narrowed.mistake_tag is not null then
    return 'The Mistakes tag "' || narrowed.mistake_tag || '" is added by an automatic fail on '
      || case narrowed.model when 'slq' then 'SLQ' when 'smc' then 'Traditional SMC' else 'SMC 2.0' end
      || ', so it must stay used there';
  end if;

  -- Q110.
  if exists (
    select 1 from public.tags g join public.tag_categories c on c.id = g.category_id
    where g.taxonomy_version_id = p_version and g.user_id = p_user and g.pick_group is not null and c.key <> 'setups'
  ) then
    return 'Only Setups tags have a pick group (playbook §8)';
  end if;

  select v.based_on_id into base_id from public.taxonomy_versions v where v.id = p_version and v.user_id = p_user;
  if base_id is not null then
    if exists (
      select 1 from public.tag_categories c
      join public.tag_categories b on b.taxonomy_version_id = base_id and b.user_id = p_user and b.key = c.key
      where c.taxonomy_version_id = p_version and c.user_id = p_user and not public.same_scope(c.models, b.models)
    ) then
      return 'The models a category is used on are set by the playbook, so they can''t change';
    end if;

    if exists (
      select 1 from public.tags g
      join public.tag_categories c on c.id = g.category_id
      join public.tag_categories bc on bc.taxonomy_version_id = base_id and bc.user_id = p_user and bc.key = c.key
      join public.tags bt on bt.category_id = bc.id and bt.user_id = p_user and bt.lineage_id = g.lineage_id
      where g.taxonomy_version_id = p_version and g.user_id = p_user
        and (not public.same_scope(g.models, bt.models) or g.setup_model is distinct from bt.setup_model
             or g.pick_group is distinct from bt.pick_group or g.pick_required is distinct from bt.pick_required)
    ) then
      return 'A tag''s models, setup and pick group are set by the playbook, so they can''t change';
    end if;

    if exists (
      select 1 from public.tags g join public.tag_categories c on c.id = g.category_id
      where g.taxonomy_version_id = p_version and g.user_id = p_user and g.pick_group is not null
        and not exists (
          select 1 from public.tags bt join public.tag_categories bc on bc.id = bt.category_id
          where bt.taxonomy_version_id = base_id and bt.user_id = p_user and bc.key = c.key and bt.lineage_id = g.lineage_id
        )
    ) then
      return 'A new tag can''t join a pick group';
    end if;

    if exists (
      select 1 from public.tags bt join public.tag_categories bc on bc.id = bt.category_id
      where bt.taxonomy_version_id = base_id and bt.user_id = p_user and bt.pick_group is not null
        and not exists (
          select 1 from public.tags g join public.tag_categories c on c.id = g.category_id
          where g.taxonomy_version_id = p_version and g.user_id = p_user and c.key = bc.key and g.lineage_id = bt.lineage_id
        )
    ) then
      return 'A pick-group tag can''t be removed';
    end if;

    if exists (
      select 1 from pg_catalog.unnest(array['slq', 'smc', 'smc 2.0', 'discretion']) s
      where public.has_plain_setup(base_id, p_user, s) and not public.has_plain_setup(p_version, p_user, s)
    ) then
      return 'Every model and discretion trade needs a setup tag, so the last one can''t be removed';
    end if;
  end if;
  return null;
end;
$$;

-- save_taxonomy_draft is now the only way to write a taxonomy version's rows, as save_draft is for a
-- model version (0013, same reasons: the shape checks can't be skipped, and no deadlock between a
-- direct write and a save). A table-level revoke also removes the column grants. Reads are unchanged.
revoke insert, update, delete on table public.tag_categories, public.tags from authenticated;
