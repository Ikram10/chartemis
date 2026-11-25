-- 0015: user-owned models and one tag library, edited live (Phase 3R-i-c, docs/phases/phase-3r.md).
--
-- Replaces the versioned layer of 0012–0014 (strategies, versions, drafts, taxonomy versions).
-- Prod had one user, seeded models and no trades when this ran; the pre-flight in the PR checks
-- that nothing but the seed is lost.
--
-- Shape:
-- - models → rule_groups → rules; each row has a stable id (Q-D) and a `rev` for optimistic
--   concurrency: every op that changes a row names the rev it saw, and a stale one is refused
--   with 40001 (another tab changed it).
-- - tag_categories → tags, with scope rows in tag_category_models / tag_models (no rows = every
--   model) and `no_model` for trades with no model (Q101).
-- - Removing is archiving, so history stays; only an archived model can be deleted.
--
-- Writes go only through the functions below. They are `security definer` so the tables can stay
-- select-only for users (no direct writes, as in 0012–0014); each checks auth.uid() itself and
-- touches only the caller's rows. Internal helpers are invoker and not executable by users.

-- 1. Retire 0012–0014 -------------------------------------------------------------------------

-- Only the first-visit seed may be lost: an edited or draft model or taxonomy version stops the
-- migration, since the drop can't be undone. To go ahead after exporting those rows, apply an edited
-- copy of this file that sets chartemis.allow_model_data_loss = 'on' (set local) at the top.
do $guard$
declare
  kept boolean := false;
begin
  if pg_catalog.current_setting('chartemis.allow_model_data_loss', true) is not distinct from 'on' then
    return;
  end if;
  if pg_catalog.to_regclass('public.strategy_versions') is not null then
    execute 'select exists (select 1 from public.strategy_versions where status = ''draft'' or number > 1)' into kept;
  end if;
  if not kept and pg_catalog.to_regclass('public.taxonomy_versions') is not null then
    execute 'select exists (select 1 from public.taxonomy_versions where status = ''draft'' or number > 1)' into kept;
  end if;
  if kept then
    raise exception '0015 would drop edited models or tags (a version above 1, or a draft). Export them first.'
      using errcode = '55000';
  end if;
end
$guard$;

drop table if exists
  public.tags, public.tag_categories, public.taxonomy_versions,
  public.rules, public.rule_groups, public.auto_fail_rules, public.rubric_criteria,
  public.strategy_versions, public.strategies
cascade;

do $retire$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array[
        'seed_strategies', 'start_draft', 'save_draft', 'publish_draft', 'discard_draft',
        'start_taxonomy_draft', 'save_taxonomy_draft', 'publish_taxonomy_draft', 'discard_taxonomy_draft',
        'copy_taxonomy_rows', 'strategy_version_problem', 'taxonomy_version_problem', 'taxonomy_category_json',
        'has_plain_setup', 'jsonb_text_array', 'auto_fail_mistake_tag', 'jsonb_object_within',
        'jsonb_is_text_array', 'same_scope',
        'guard_published_version', 'guard_published_strategy_rows', 'guard_published_taxonomy_rows'
      ])
  loop
    execute pg_catalog.format('drop function %s', f.sig);
  end loop;
end
$retire$;

-- 2. Tables ------------------------------------------------------------------------------------

create table public.models (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60 and name !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  -- Kept across renames, so links stay.
  slug text not null check (char_length(slug) <= 70 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '' check (char_length(description) <= 1000),
  icon text check (icon is null or char_length(icon) <= 40),
  colour text check (colour is null or colour in ('gold', 'bronze', 'laurel', 'terracotta', 'moonlight', 'ochre')),
  sort integer not null default 0,
  min_r numeric check (min_r is null or (min_r <> 'NaN' and min_r > 0 and min_r <= 100)),
  -- The lowest passing score as a fraction; below it the verdict is "Rule break".
  pass_mark numeric check (pass_mark is null or (pass_mark <> 'NaN' and pass_mark > 0 and pass_mark <= 1)),
  template_key text check (template_key is null or char_length(template_key) <= 40),
  archived_at timestamptz,
  rev integer not null default 1,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, slug)
);
create unique index models_active_name on public.models (user_id, lower(btrim(name))) where archived_at is null;

create table public.tag_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 60 and label !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  description text check (description is null or char_length(description) <= 1000),
  kind text not null check (kind in ('mistakes', 'setups', 'custom')),
  pick_one boolean not null default false,
  required boolean not null default false,
  no_model boolean not null default true,
  template_key text check (template_key is null or char_length(template_key) <= 80),
  sort integer not null default 0,
  archived_at timestamptz,
  rev integer not null default 1,
  -- The Mistakes category is built in: rules point at its tags.
  check (kind <> 'mistakes' or archived_at is null),
  unique (id, user_id),
  unique (user_id, template_key)
);
create unique index tag_categories_one_mistakes on public.tag_categories (user_id) where kind = 'mistakes';
create unique index tag_categories_active_label on public.tag_categories (user_id, lower(btrim(label))) where archived_at is null;

-- Each older name of a tag is 1–60 characters on one line, at most 20 of them.
create function public.models_aliases_ok(p_aliases text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.cardinality(p_aliases) <= 20 and not exists (
    select 1 from pg_catalog.unnest(p_aliases) a
    where a is null or pg_catalog.char_length(pg_catalog.btrim(a)) not between 1 and 60
      or a ~ '[\r\n\v\f\u0085\u2028\u2029]'
  );
$$;

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null,
  value text not null check (char_length(btrim(value)) between 1 and 60 and value !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  description text check (description is null or char_length(description) <= 1000),
  aliases text[] not null default '{}' check (public.models_aliases_ok(aliases)),
  no_model boolean not null default true,
  template_key text check (template_key is null or char_length(template_key) <= 120),
  sort integer not null default 0,
  archived_at timestamptz,
  rev integer not null default 1,
  unique (id, user_id),
  unique (user_id, template_key),
  foreign key (category_id, user_id) references public.tag_categories (id, user_id) on delete cascade
);
create index tags_category_idx on public.tags (category_id);
create unique index tags_active_value on public.tags (category_id, lower(btrim(value))) where archived_at is null;

create table public.tag_category_models (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null,
  model_id uuid not null,
  primary key (category_id, model_id),
  foreign key (category_id, user_id) references public.tag_categories (id, user_id) on delete cascade,
  foreign key (model_id, user_id) references public.models (id, user_id) on delete cascade
);
create index tag_category_models_model_idx on public.tag_category_models (model_id);

create table public.tag_models (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tag_id uuid not null,
  model_id uuid not null,
  primary key (tag_id, model_id),
  foreign key (tag_id, user_id) references public.tags (id, user_id) on delete cascade,
  foreign key (model_id, user_id) references public.models (id, user_id) on delete cascade
);
create index tag_models_model_idx on public.tag_models (model_id);

create table public.rule_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  model_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 80 and title !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  -- A graded section passes only when every applicable rule in it is met (Q-B).
  graded boolean not null default false,
  sort integer not null default 0,
  archived_at timestamptz,
  rev integer not null default 1,
  unique (id, user_id),
  unique (id, model_id, user_id),
  foreign key (model_id, user_id) references public.models (id, user_id) on delete cascade
);
create index rule_groups_model_idx on public.rule_groups (model_id);

create table public.rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  model_id uuid not null,
  group_id uuid not null,
  text text not null check (char_length(btrim(text)) between 1 and 200 and text !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  detail text check (detail is null or char_length(detail) <= 2000),
  kind text not null check (kind in ('check', 'hard', 'info')),
  applies_to text not null default 'always' check (applies_to in ('always', 'winner', 'loser', 'breakeven')),
  -- Added on a miss; never on an Info rule, which is never graded.
  mistake_tag_id uuid,
  sort integer not null default 0,
  archived_at timestamptz,
  rev integer not null default 1,
  check (kind <> 'info' or mistake_tag_id is null),
  unique (id, user_id),
  foreign key (group_id, model_id, user_id) references public.rule_groups (id, model_id, user_id) on delete cascade,
  -- Tags are never deleted by users; a removed user takes both in one statement.
  foreign key (mistake_tag_id, user_id) references public.tags (id, user_id) on delete no action
);
create index rules_group_idx on public.rules (group_id);
create index rules_model_idx on public.rules (model_id);
create index rules_mistake_tag_idx on public.rules (mistake_tag_id);

alter table public.models enable row level security;
alter table public.tag_categories enable row level security;
alter table public.tags enable row level security;
alter table public.tag_category_models enable row level security;
alter table public.tag_models enable row level security;
alter table public.rule_groups enable row level security;
alter table public.rules enable row level security;

revoke all on table public.models, public.tag_categories, public.tags, public.tag_category_models,
  public.tag_models, public.rule_groups, public.rules from anon, authenticated;
grant select on table public.models, public.tag_categories, public.tags, public.tag_category_models,
  public.tag_models, public.rule_groups, public.rules to authenticated;

create policy "Users read their own models" on public.models for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own tag categories" on public.tag_categories for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own tags" on public.tags for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own category scopes" on public.tag_category_models for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own tag scopes" on public.tag_models for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own rule groups" on public.rule_groups for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own rules" on public.rules for select to authenticated using (user_id = (select auth.uid()));

-- 3. Internal helpers (not callable by users) ---------------------------------------------------

-- The list with p_id moved before p_before, or to the end when p_before is null or absent.
create function public.models_place(p_ids uuid[], p_id uuid, p_before uuid)
returns uuid[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  ids uuid[] := pg_catalog.array_remove(p_ids, p_id);
  pos integer;
begin
  if p_before is not null then
    pos := pg_catalog.array_position(ids, p_before);
  end if;
  if pos is null then
    return ids || p_id;
  end if;
  return ids[1:pos - 1] || p_id || ids[pos:];
end;
$$;

-- Whether a tag applies to a model, by its own scope and its category's.
create function public.models_tag_in_scope(p_me uuid, p_tag uuid, p_model uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select
    (not exists (select 1 from public.tag_models x where x.tag_id = t.id and x.user_id = p_me)
      or exists (select 1 from public.tag_models x where x.tag_id = t.id and x.model_id = p_model and x.user_id = p_me))
    and
    (not exists (select 1 from public.tag_category_models x where x.category_id = t.category_id and x.user_id = p_me)
      or exists (select 1 from public.tag_category_models x where x.category_id = t.category_id and x.model_id = p_model and x.user_id = p_me))
  from public.tags t
  where t.id = p_tag and t.user_id = p_me;
$$;

-- Why a rule of p_model can't add p_tag when missed, or null when it can.
create function public.models_tag_problem(p_me uuid, p_model uuid, p_tag uuid)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  t record;
begin
  if p_tag is null then
    return null;
  end if;
  select tg.value, tg.archived_at, c.kind into t
  from public.tags tg
  join public.tag_categories c on c.id = tg.category_id and c.user_id = p_me
  where tg.id = p_tag and tg.user_id = p_me;
  if not found or t.kind <> 'mistakes' then
    return 'Its tag is not in your Mistakes category.';
  end if;
  if t.archived_at is not null then
    return pg_catalog.format('The Mistakes tag "%s" is archived.', t.value);
  end if;
  if not public.models_tag_in_scope(p_me, p_tag, p_model) then
    return pg_catalog.format('The Mistakes tag "%s" doesn''t apply to this model.', t.value);
  end if;
  return null;
end;
$$;

-- A slug for a new model: from its name, with -2, -3… when taken (archived models included).
create function public.models_free_slug(p_me uuid, p_name text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  base text := pg_catalog.left(
    pg_catalog.btrim(pg_catalog.regexp_replace(pg_catalog.lower(p_name), '[^a-z0-9]+', '-', 'g'), '-'), 60);
  candidate text;
  n integer := 1;
begin
  base := pg_catalog.btrim(base, '-');
  -- "new" is the New model page's own address.
  if base = '' or base = 'new' then
    base := base || case when base = '' then 'model' else '-model' end;
  end if;
  candidate := base;
  while exists (select 1 from public.models where user_id = p_me and slug = candidate) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  return candidate;
end;
$$;

-- A name no active model has: p_base, then "p_base (2)", "p_base (3)"…
create function public.models_free_name(p_me uuid, p_base text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  base text := pg_catalog.left(pg_catalog.btrim(p_base), 52);
  candidate text := base;
  n integer := 1;
begin
  while exists (
    select 1 from public.models
    where user_id = p_me and archived_at is null and lower(btrim(name)) = lower(candidate)
  ) loop
    n := n + 1;
    candidate := base || ' (' || n || ')';
  end loop;
  return candidate;
end;
$$;

-- A category label no active category has: p_base, then "p_base (2)"…
create function public.models_free_label(p_me uuid, p_base text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  base text := pg_catalog.left(pg_catalog.btrim(p_base), 52);
  candidate text := base;
  n integer := 1;
begin
  while exists (
    select 1 from public.tag_categories
    where user_id = p_me and archived_at is null and lower(btrim(label)) = lower(candidate)
  ) loop
    n := n + 1;
    candidate := base || ' (' || n || ')';
  end loop;
  return candidate;
end;
$$;

-- A tag value no active tag in p_category has: p_base, then "p_base (2)"…
create function public.models_free_value(p_category uuid, p_base text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  base text := pg_catalog.left(pg_catalog.btrim(p_base), 52);
  candidate text := base;
  n integer := 1;
begin
  while exists (
    select 1 from public.tags
    where category_id = p_category and archived_at is null and lower(btrim(value)) = lower(candidate)
  ) loop
    n := n + 1;
    candidate := base || ' (' || n || ')';
  end loop;
  return candidate;
end;
$$;

-- The first active rule (in an active group and model; only p_model's when given) whose Mistakes
-- tag no longer applies to its model, as a message, or null. Run after anything that narrows a
-- scope or brings a rule back (restore, duplicate). An archived tag is allowed: the rule keeps it.
create function public.models_scope_problem(p_me uuid, p_model uuid)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  bad record;
begin
  select tg.value, m.name into bad
  from public.rules r
  join public.rule_groups g on g.id = r.group_id and g.user_id = p_me
  join public.models m on m.id = r.model_id and m.user_id = p_me
  join public.tags tg on tg.id = r.mistake_tag_id and tg.user_id = p_me
  where r.user_id = p_me and r.archived_at is null and g.archived_at is null and m.archived_at is null
    and (p_model is null or r.model_id = p_model)
    and not public.models_tag_in_scope(p_me, r.mistake_tag_id, r.model_id)
  order by m.sort, g.sort, r.sort
  limit 1;
  if found then
    return pg_catalog.format('"%s" is added by a rule in %s, so it must apply to %s.', bad.value, bad.name, bad.name);
  end if;
  return null;
end;
$$;

-- Refuses unknown keys in an op's "fields" object.
create function public.models_check_fields(p_fields jsonb, p_allowed text[])
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_fields is null or pg_catalog.jsonb_typeof(p_fields) is distinct from 'object' then
    raise exception 'Bad payload: fields must be an object' using errcode = '22023';
  end if;
  if exists (select 1 from pg_catalog.jsonb_object_keys(p_fields) k where k <> all (p_allowed)) then
    raise exception 'Bad payload: unknown field' using errcode = '22023';
  end if;
end;
$$;

-- Stale-rev check shared by every update.
create function public.models_check_rev(p_seen jsonb, p_rev integer)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_seen is null or pg_catalog.jsonb_typeof(p_seen) is distinct from 'number' or (p_seen #>> '{}')::integer <> p_rev then
    raise exception 'Changed in another tab' using errcode = '40001';
  end if;
end;
$$;

-- Finds or adds a template's category for the user and returns its id. Matches by template key,
-- then the user's Mistakes category (by kind), then an empty Setups default, then an active
-- category with the same name; otherwise inserts. Existing settings are kept.
create function public.models_template_category(p_me uuid, p_cat jsonb, out category_id uuid, out inserted boolean)
language plpgsql
set search_path = ''
as $$
declare
  key text := p_cat ->> 'key';
begin
  inserted := false;
  select c.id into category_id from public.tag_categories c where c.user_id = p_me and c.template_key = key;
  if category_id is null and p_cat ->> 'kind' = 'mistakes' then
    select c.id into category_id from public.tag_categories c where c.user_id = p_me and c.kind = 'mistakes';
  end if;
  if category_id is null and p_cat ->> 'kind' = 'setups' then
    select c.id into category_id from public.tag_categories c
    where c.user_id = p_me and c.kind = 'setups' and c.template_key is null and c.archived_at is null
      and not exists (select 1 from public.tags t where t.category_id = c.id)
    order by c.sort limit 1;
    if category_id is not null then
      update public.tag_categories
      set pick_one = (p_cat ->> 'pickOne')::boolean, required = (p_cat ->> 'required')::boolean,
          no_model = (p_cat ->> 'noModel')::boolean, description = p_cat ->> 'description'
      where id = category_id;
    end if;
  end if;
  if category_id is null then
    select c.id into category_id from public.tag_categories c
    where c.user_id = p_me and c.template_key is null and c.archived_at is null
      and c.kind = case when p_cat ->> 'kind' in ('mistakes', 'setups') then p_cat ->> 'kind' else 'custom' end
      and lower(btrim(c.label)) = lower(btrim(p_cat ->> 'label'));
  end if;
  if category_id is null then
    insert into public.tag_categories (user_id, label, description, kind, pick_one, required, no_model, template_key, sort)
    values (
      p_me, public.models_free_label(p_me, p_cat ->> 'label'), p_cat ->> 'description',
      case when p_cat ->> 'kind' in ('mistakes', 'setups') then p_cat ->> 'kind' else 'custom' end,
      (p_cat ->> 'pickOne')::boolean, (p_cat ->> 'required')::boolean, (p_cat ->> 'noModel')::boolean, key,
      coalesce((select max(sort) + 1 from public.tag_categories where user_id = p_me), 1)
    )
    returning id into category_id;
    inserted := true;
  else
    -- A category the user archived comes back with the template that needs it, under a free label
    -- if an active category has taken its name since.
    update public.tag_categories
    set template_key = coalesce(template_key, key),
        label = case when archived_at is null then label else public.models_free_label(p_me, label) end,
        archived_at = null
    where id = category_id;
  end if;
end;
$$;

-- Finds or adds a template's tag in its category and returns its id (template key, then an
-- active tag with the same value; an archived match comes back).
create function public.models_template_tag(p_me uuid, p_category uuid, p_tag jsonb, out tag_id uuid, out inserted boolean)
language plpgsql
set search_path = ''
as $$
declare
  key text := p_tag ->> 'key';
begin
  inserted := false;
  select t.id into tag_id from public.tags t where t.user_id = p_me and t.template_key = key;
  if tag_id is null then
    select t.id into tag_id from public.tags t
    where t.user_id = p_me and t.category_id = p_category and t.template_key is null and t.archived_at is null
      and lower(btrim(t.value)) = lower(btrim(p_tag ->> 'value'));
  end if;
  if tag_id is null then
    insert into public.tags (user_id, category_id, value, description, aliases, no_model, template_key, sort)
    values (
      p_me, p_category, public.models_free_value(p_category, p_tag ->> 'value'), p_tag ->> 'description',
      coalesce((select pg_catalog.array_agg(a) from pg_catalog.jsonb_array_elements_text(p_tag -> 'aliases') a), '{}'),
      (p_tag ->> 'noModel')::boolean, key,
      coalesce((select max(sort) + 1 from public.tags where category_id = p_category), 1)
    )
    returning id into tag_id;
    inserted := true;
  else
    update public.tags
    set template_key = coalesce(template_key, key),
        value = case when archived_at is null then value else public.models_free_value(category_id, value) end,
        archived_at = null
    where id = tag_id;
  end if;
end;
$$;

-- Inserts a new model with its groups, rules and template tags. The caller holds the lock.
create function public.models_insert(p_me uuid, p_id uuid, p_payload jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_slug text;
  v_name text;
  cat jsonb;
  tag jsonb;
  grp jsonb;
  r_rule jsonb;
  c record;
  t record;
  v_group uuid;
  v_tag uuid;
  problem text;
  gn integer;
  rn integer;
begin
  if pg_catalog.jsonb_typeof(p_payload) is distinct from 'object'
    or pg_catalog.jsonb_typeof(p_payload -> 'groups') is distinct from 'array'
    or pg_catalog.jsonb_array_length(p_payload -> 'groups') > 50
    or pg_catalog.jsonb_typeof(coalesce(p_payload -> 'categories', '[]')) is distinct from 'array'
    or pg_catalog.jsonb_array_length(coalesce(p_payload -> 'categories', '[]')) > 50 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  -- At most 500 tags and 500 rules in one model's payload.
  if (select coalesce(sum(pg_catalog.jsonb_array_length(x.value -> 'tags')), 0)
      from pg_catalog.jsonb_array_elements(coalesce(p_payload -> 'categories', '[]')) x
      where pg_catalog.jsonb_typeof(x.value -> 'tags') = 'array') > 500
    or (select coalesce(sum(pg_catalog.jsonb_array_length(y.value -> 'rules')), 0)
      from pg_catalog.jsonb_array_elements(p_payload -> 'groups') y
      where pg_catalog.jsonb_typeof(y.value -> 'rules') = 'array') > 500 then
    raise exception 'Bad payload: too large' using errcode = '22023';
  end if;
  v_name := public.models_free_name(p_me, coalesce(p_payload ->> 'name', 'New model'));
  v_slug := public.models_free_slug(p_me, v_name);
  insert into public.models (id, user_id, name, slug, description, sort, min_r, pass_mark, template_key)
  values (
    p_id, p_me, v_name, v_slug, coalesce(p_payload ->> 'description', ''),
    coalesce((select max(sort) + 1 from public.models where user_id = p_me), 1),
    (p_payload ->> 'minR')::numeric, (p_payload ->> 'passMark')::numeric, p_payload ->> 'templateKey'
  );

  for cat in select value from pg_catalog.jsonb_array_elements(coalesce(p_payload -> 'categories', '[]')) loop
    if pg_catalog.jsonb_typeof(cat -> 'tags') is distinct from 'array' or pg_catalog.jsonb_array_length(cat -> 'tags') > 200 then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    select * into c from public.models_template_category(p_me, cat);
    -- A new scoped category starts with the new model. One the user already has gains it when it is
    -- scoped (whatever the template says), and stays every-model when it is every-model.
    if (c.inserted and (cat ->> 'scoped')::boolean)
      or (not c.inserted and exists (select 1 from public.tag_category_models x where x.category_id = c.category_id)) then
      insert into public.tag_category_models (user_id, category_id, model_id) values (p_me, c.category_id, p_id) on conflict do nothing;
    end if;
    for tag in select value from pg_catalog.jsonb_array_elements(cat -> 'tags') loop
      select * into t from public.models_template_tag(p_me, c.category_id, tag);
      if (t.inserted and (tag ->> 'scoped')::boolean)
        or (not t.inserted and exists (select 1 from public.tag_models x where x.tag_id = t.tag_id)) then
        insert into public.tag_models (user_id, tag_id, model_id) values (p_me, t.tag_id, p_id) on conflict do nothing;
      end if;
    end loop;
  end loop;

  gn := 0;
  for grp in select value from pg_catalog.jsonb_array_elements(p_payload -> 'groups') loop
    gn := gn + 1;
    if pg_catalog.jsonb_typeof(grp -> 'rules') is distinct from 'array' or pg_catalog.jsonb_array_length(grp -> 'rules') > 100 then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    insert into public.rule_groups (user_id, model_id, title, graded, sort)
    values (p_me, p_id, grp ->> 'title', coalesce((grp ->> 'graded')::boolean, false), gn)
    returning id into v_group;
    rn := 0;
    for r_rule in select value from pg_catalog.jsonb_array_elements(grp -> 'rules') loop
      rn := rn + 1;
      v_tag := null;
      if r_rule ->> 'mistakeTag' is not null then
        select id into v_tag from public.tags where user_id = p_me and template_key = r_rule ->> 'mistakeTag';
        if v_tag is null then
          raise exception 'Bad payload: unknown Mistakes tag' using errcode = '22023';
        end if;
      end if;
      insert into public.rules (user_id, model_id, group_id, text, detail, kind, applies_to, mistake_tag_id, sort)
      values (
        p_me, p_id, v_group, r_rule ->> 'text', r_rule ->> 'detail', r_rule ->> 'kind',
        coalesce(r_rule ->> 'appliesTo', 'always'), v_tag, rn
      );
      problem := public.models_tag_problem(p_me, p_id, v_tag);
      if problem is not null then
        raise exception '%', problem using errcode = '23514';
      end if;
    end loop;
  end loop;
  return v_slug;
end;
$$;

revoke execute on function
  public.models_place(uuid[], uuid, uuid),
  public.models_tag_in_scope(uuid, uuid, uuid),
  public.models_tag_problem(uuid, uuid, uuid),
  public.models_scope_problem(uuid, uuid),
  public.models_aliases_ok(text[]),
  public.models_free_label(uuid, text),
  public.models_free_value(uuid, text),
  public.models_free_slug(uuid, text),
  public.models_free_name(uuid, text),
  public.models_check_fields(jsonb, text[]),
  public.models_check_rev(jsonb, integer),
  public.models_template_category(uuid, jsonb),
  public.models_template_tag(uuid, uuid, jsonb),
  public.models_insert(uuid, uuid, jsonb)
from public, anon, authenticated;

-- 4. Functions for signed-in users --------------------------------------------------------------

-- Empty Mistakes and Setups categories on first use (Q14: idempotent, no trigger on auth.users).
create function public.ensure_user_defaults()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('models:' || me::text, 0));
  if not exists (select 1 from public.tag_categories where user_id = me and kind = 'mistakes') then
    insert into public.tag_categories (user_id, label, kind, no_model, sort)
    values (me, public.models_free_label(me, 'Mistakes'), 'mistakes', true, coalesce((select max(sort) + 1 from public.tag_categories where user_id = me), 1));
  end if;
  if not exists (select 1 from public.tag_categories where user_id = me and kind = 'setups') then
    insert into public.tag_categories (user_id, label, kind, pick_one, no_model, sort)
    values (me, public.models_free_label(me, 'Setups'), 'setups', true, true, coalesce((select max(sort) + 1 from public.tag_categories where user_id = me), 1));
  end if;
end;
$$;

-- A new model: blank or from a template payload. Idempotent on p_id. Returns the slug.
create function public.create_model(p_id uuid, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  existing text;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('models:' || me::text, 0));
  select slug into existing from public.models where id = p_id and user_id = me;
  if existing is not null then
    return existing;
  end if;
  return public.models_insert(me, p_id, p_payload);
end;
$$;

-- A ready-made setup: adds each of its models the user doesn't already have active (found by
-- template key), so a second click, or two tabs, adds nothing. Returns the slug of the first model.
create function public.apply_setup(p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  m jsonb;
  v_slug text;
  first_slug text;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if pg_catalog.jsonb_typeof(p_payload -> 'models') is distinct from 'array' or pg_catalog.jsonb_array_length(p_payload -> 'models') > 10
    or coalesce(p_payload ->> 'key', '') !~ '^[a-z0-9-]{1,40}$'
    or exists (
      select 1 from pg_catalog.jsonb_array_elements(p_payload -> 'models') x
      where coalesce(x.value ->> 'templateKey', '') !~ '^[a-z0-9-]{1,40}$'
    ) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('models:' || me::text, 0));
  for m in select value from pg_catalog.jsonb_array_elements(p_payload -> 'models') loop
    v_slug := null;
    select slug into v_slug from public.models
    where user_id = me and template_key = m ->> 'templateKey' and archived_at is null
    order by sort, id limit 1;
    if v_slug is null then
      v_slug := public.models_insert(me, gen_random_uuid(), m);
    end if;
    first_slug := coalesce(first_slug, v_slug);
  end loop;
  return first_slug;
end;
$$;

-- A copy of a model (rules and tag scopes), named "<name> (copy)". Idempotent on p_id.
create function public.duplicate_model(p_source uuid, p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  src public.models;
  v_name text;
  v_slug text;
  g record;
  v_group uuid;
  problem text;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('models:' || me::text, 0));
  select slug into v_slug from public.models where id = p_id and user_id = me;
  if v_slug is not null then
    return v_slug;
  end if;
  select * into src from public.models where id = p_source and user_id = me;
  if not found then
    raise exception 'Model not found' using errcode = 'P0002';
  end if;
  v_name := public.models_free_name(me, src.name || ' (copy)');
  v_slug := public.models_free_slug(me, v_name);
  insert into public.models (id, user_id, name, slug, description, icon, colour, sort, min_r, pass_mark, template_key)
  values (p_id, me, v_name, v_slug, src.description, src.icon, src.colour,
    coalesce((select max(sort) + 1 from public.models where user_id = me), 1), src.min_r, src.pass_mark, src.template_key);
  for g in select * from public.rule_groups where model_id = p_source and user_id = me order by sort, id loop
    insert into public.rule_groups (user_id, model_id, title, graded, sort, archived_at)
    values (me, p_id, g.title, g.graded, g.sort, g.archived_at)
    returning id into v_group;
    insert into public.rules (user_id, model_id, group_id, text, detail, kind, applies_to, mistake_tag_id, sort, archived_at)
    select me, p_id, v_group, r.text, r.detail, r.kind, r.applies_to, r.mistake_tag_id, r.sort, r.archived_at
    from public.rules r where r.group_id = g.id and r.user_id = me;
  end loop;
  insert into public.tag_category_models (user_id, category_id, model_id)
  select me, x.category_id, p_id from public.tag_category_models x where x.model_id = p_source and x.user_id = me;
  insert into public.tag_models (user_id, tag_id, model_id)
  select me, x.tag_id, p_id from public.tag_models x where x.model_id = p_source and x.user_id = me;
  -- A copy of an archived model may bring back a rule whose tag was narrowed since.
  problem := public.models_scope_problem(me, p_id);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  return v_slug;
end;
$$;

-- Live edits of one model, in order, in one transaction (core ModelOp). Every op that changes an
-- existing row carries the rev it saw. Returns the new revs by row id.
create function public.apply_model_ops(p_model uuid, p_ops jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  m public.models;
  op jsonb;
  f jsonb;
  v_op text;
  v_id uuid;
  v_group uuid;
  v_old_group uuid;
  v_rev integer;
  v_model uuid;
  v_tag uuid;
  problem text;
  ids uuid[];
  revs jsonb := '{}';
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if pg_catalog.jsonb_typeof(p_ops) is distinct from 'array' or pg_catalog.jsonb_array_length(p_ops) > 500 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('models:' || me::text, 0));
  select * into m from public.models where id = p_model and user_id = me for update;
  if not found then
    raise exception 'Model not found' using errcode = 'P0002';
  end if;
  if m.archived_at is not null then
    raise exception 'Restore the model to edit it.' using errcode = '23514';
  end if;

  for op in select value from pg_catalog.jsonb_array_elements(p_ops) loop
    v_op := op ->> 'op';
    case v_op

    when 'model.update' then
      f := op -> 'fields';
      perform public.models_check_fields(f, array['name', 'description', 'passMark', 'minR']);
      perform public.models_check_rev(op -> 'rev', m.rev);
      if f ? 'name' and exists (
        select 1 from public.models
        where user_id = me and archived_at is null and id <> p_model and lower(btrim(name)) = lower(btrim(f ->> 'name'))
      ) then
        raise exception 'Another model has this name.' using errcode = '23514';
      end if;
      update public.models set
        name = case when f ? 'name' then f ->> 'name' else name end,
        description = case when f ? 'description' then coalesce(f ->> 'description', '') else description end,
        pass_mark = case when f ? 'passMark' then (f ->> 'passMark')::numeric else pass_mark end,
        min_r = case when f ? 'minR' then (f ->> 'minR')::numeric else min_r end,
        rev = rev + 1
      where id = p_model
      returning * into m;
      revs := revs || pg_catalog.jsonb_build_object(p_model::text, m.rev);

    when 'group.create' then
      v_id := (op ->> 'id')::uuid;
      select g.model_id, g.rev into v_model, v_rev from public.rule_groups g where g.id = v_id and g.user_id = me;
      if v_model is not null and v_model <> p_model then
        raise exception 'Bad payload: group belongs to another model' using errcode = '22023';
      end if;
      if v_model is null then
        insert into public.rule_groups (id, user_id, model_id, title, graded, sort)
        values (v_id, me, p_model, op ->> 'title', coalesce((op ->> 'graded')::boolean, false), 0);
        select coalesce(pg_catalog.array_agg(id order by sort, id), '{}') into ids
        from public.rule_groups where model_id = p_model and user_id = me and id <> v_id;
        ids := public.models_place(ids, v_id, (op ->> 'beforeId')::uuid);
        update public.rule_groups g set sort = o.n from unnest(ids) with ordinality as o(id, n) where g.id = o.id and g.user_id = me;
        v_rev := 1;
      end if;
      revs := revs || pg_catalog.jsonb_build_object(v_id::text, v_rev);

    when 'group.update', 'group.move', 'group.archive', 'group.restore' then
      v_id := (op ->> 'id')::uuid;
      select g.rev into v_rev from public.rule_groups g where g.id = v_id and g.model_id = p_model and g.user_id = me for update;
      if not found then
        raise exception 'Group not found' using errcode = 'P0002';
      end if;
      perform public.models_check_rev(op -> 'rev', v_rev);
      if v_op = 'group.update' then
        f := op -> 'fields';
        perform public.models_check_fields(f, array['title', 'graded']);
        update public.rule_groups set
          title = case when f ? 'title' then f ->> 'title' else title end,
          graded = case when f ? 'graded' then (f ->> 'graded')::boolean else graded end
        where id = v_id;
      elsif v_op = 'group.move' then
        select coalesce(pg_catalog.array_agg(id order by sort, id), '{}') into ids
        from public.rule_groups where model_id = p_model and user_id = me;
        ids := public.models_place(ids, v_id, (op ->> 'beforeId')::uuid);
        update public.rule_groups g set sort = o.n from unnest(ids) with ordinality as o(id, n) where g.id = o.id and g.user_id = me;
      else
        update public.rule_groups set archived_at = case when v_op = 'group.archive' then now() else null end where id = v_id;
      end if;
      update public.rule_groups set rev = rev + 1 where id = v_id returning rev into v_rev;
      revs := revs || pg_catalog.jsonb_build_object(v_id::text, v_rev);

    when 'rule.create' then
      v_id := (op ->> 'id')::uuid;
      v_group := (op ->> 'groupId')::uuid;
      f := op -> 'rule';
      perform public.models_check_fields(f, array['text', 'detail', 'kind', 'appliesTo', 'mistakeTagId']);
      select r.model_id, r.rev into v_model, v_rev from public.rules r where r.id = v_id and r.user_id = me;
      if v_model is not null and v_model <> p_model then
        raise exception 'Bad payload: rule belongs to another model' using errcode = '22023';
      end if;
      if v_model is null then
        if not exists (select 1 from public.rule_groups where id = v_group and model_id = p_model and user_id = me) then
          raise exception 'Group not found' using errcode = 'P0002';
        end if;
        if exists (select 1 from public.rule_groups where id = v_group and archived_at is not null) then
          raise exception 'Restore the group to add a rule to it.' using errcode = '23514';
        end if;
        v_tag := (f ->> 'mistakeTagId')::uuid;
        problem := public.models_tag_problem(me, p_model, v_tag);
        if problem is not null then
          raise exception '%', problem using errcode = '23514';
        end if;
        insert into public.rules (id, user_id, model_id, group_id, text, detail, kind, applies_to, mistake_tag_id, sort)
        values (v_id, me, p_model, v_group, f ->> 'text', f ->> 'detail', f ->> 'kind', coalesce(f ->> 'appliesTo', 'always'), v_tag, 0);
        select coalesce(pg_catalog.array_agg(id order by sort, id), '{}') into ids
        from public.rules where group_id = v_group and user_id = me and id <> v_id;
        ids := public.models_place(ids, v_id, (op ->> 'beforeId')::uuid);
        update public.rules r set sort = o.n from unnest(ids) with ordinality as o(id, n) where r.id = o.id and r.user_id = me;
        v_rev := 1;
      end if;
      revs := revs || pg_catalog.jsonb_build_object(v_id::text, v_rev);

    when 'rule.update', 'rule.move', 'rule.archive', 'rule.restore' then
      v_id := (op ->> 'id')::uuid;
      select r.rev, r.group_id into v_rev, v_old_group from public.rules r where r.id = v_id and r.model_id = p_model and r.user_id = me for update;
      if not found then
        raise exception 'Rule not found' using errcode = 'P0002';
      end if;
      perform public.models_check_rev(op -> 'rev', v_rev);
      if v_op = 'rule.update' then
        f := op -> 'fields';
        perform public.models_check_fields(f, array['text', 'detail', 'kind', 'appliesTo', 'mistakeTagId']);
        if f ? 'mistakeTagId' then
          v_tag := (f ->> 'mistakeTagId')::uuid;
          if exists (select 1 from public.tags where id = v_tag and user_id = me and archived_at is not null) then
            -- An Undo can bring back a tag archived since; the rule kept it, so only its category counts here
            -- (the scope is checked at the end).
            if not exists (
              select 1 from public.tags tg join public.tag_categories c on c.id = tg.category_id and c.user_id = me
              where tg.id = v_tag and tg.user_id = me and c.kind = 'mistakes'
            ) then
              raise exception 'Its tag is not in your Mistakes category.' using errcode = '23514';
            end if;
          else
            problem := public.models_tag_problem(me, p_model, v_tag);
            if problem is not null then
              raise exception '%', problem using errcode = '23514';
            end if;
          end if;
        end if;
        update public.rules set
          text = case when f ? 'text' then f ->> 'text' else text end,
          detail = case when f ? 'detail' then nullif(f ->> 'detail', '') else detail end,
          kind = case when f ? 'kind' then f ->> 'kind' else kind end,
          applies_to = case when f ? 'appliesTo' then f ->> 'appliesTo' else applies_to end,
          mistake_tag_id = case when f ? 'mistakeTagId' then (f ->> 'mistakeTagId')::uuid else mistake_tag_id end
        where id = v_id;
      elsif v_op = 'rule.move' then
        v_group := (op ->> 'groupId')::uuid;
        if not exists (select 1 from public.rule_groups where id = v_group and model_id = p_model and user_id = me) then
          raise exception 'Group not found' using errcode = 'P0002';
        end if;
        if exists (select 1 from public.rule_groups where id = v_group and archived_at is not null) then
          raise exception 'Restore the group to move a rule into it.' using errcode = '23514';
        end if;
        update public.rules set group_id = v_group where id = v_id;
        select coalesce(pg_catalog.array_agg(id order by sort, id), '{}') into ids
        from public.rules where group_id = v_group and user_id = me;
        ids := public.models_place(ids, v_id, (op ->> 'beforeId')::uuid);
        update public.rules r set sort = o.n from unnest(ids) with ordinality as o(id, n) where r.id = o.id and r.user_id = me;
        if v_old_group <> v_group then
          select coalesce(pg_catalog.array_agg(id order by sort, id), '{}') into ids
          from public.rules where group_id = v_old_group and user_id = me;
          update public.rules r set sort = o.n from unnest(ids) with ordinality as o(id, n) where r.id = o.id and r.user_id = me;
        end if;
      else
        update public.rules set archived_at = case when v_op = 'rule.archive' then now() else null end where id = v_id;
      end if;
      update public.rules set rev = rev + 1 where id = v_id returning rev into v_rev;
      revs := revs || pg_catalog.jsonb_build_object(v_id::text, v_rev);

    else
      raise exception 'Bad payload: unknown op' using errcode = '22023';
    end case;
  end loop;
  -- A rule or group brought back must still have a Mistakes tag that applies to this model.
  problem := public.models_scope_problem(me, p_model);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  return pg_catalog.jsonb_build_object('revs', revs);
end;
$$;

-- Archive or restore a model. A restored model's name must be free among active models.
create function public.set_model_archived(p_id uuid, p_archived boolean, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  m public.models;
  problem text;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('models:' || me::text, 0));
  select * into m from public.models where id = p_id and user_id = me for update;
  if not found then
    raise exception 'Model not found' using errcode = 'P0002';
  end if;
  perform public.models_check_rev(pg_catalog.to_jsonb(p_rev), m.rev);
  if not p_archived and m.archived_at is not null and exists (
    select 1 from public.models
    where user_id = me and archived_at is null and lower(btrim(name)) = lower(btrim(m.name))
  ) then
    raise exception 'Another model has this name. Rename that one first.' using errcode = '23514';
  end if;
  update public.models
  set archived_at = case when p_archived then coalesce(archived_at, now()) else null end, rev = rev + 1
  where id = p_id
  returning * into m;
  if not p_archived then
    problem := public.models_scope_problem(me, p_id);
    if problem is not null then
      raise exception '%', problem using errcode = '23514';
    end if;
  end if;
  return m.rev;
end;
$$;

-- The models in the order given; any left out keep their order after them.
create function public.reorder_models(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  ids uuid[];
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_ids is null or pg_catalog.cardinality(p_ids) > 500 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('models:' || me::text, 0));
  select coalesce(pg_catalog.array_agg(x.id order by x.n), '{}') into ids
  from (select distinct on (u.id) u.id, u.n from unnest(p_ids) with ordinality as u(id, n) order by u.id, u.n) x
  where exists (select 1 from public.models where id = x.id and user_id = me);
  ids := ids || coalesce((select pg_catalog.array_agg(id order by sort, id) from public.models where user_id = me and id <> all (ids)), '{}');
  update public.models m set sort = o.n from unnest(ids) with ordinality as o(id, n) where m.id = o.id and m.user_id = me;
end;
$$;

-- Deletes an archived model and its rules. (Phase 4 refuses one that trades or reviews use.)
create function public.delete_model(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  m public.models;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('models:' || me::text, 0));
  select * into m from public.models where id = p_id and user_id = me for update;
  if not found then
    raise exception 'Model not found' using errcode = 'P0002';
  end if;
  if m.archived_at is null then
    raise exception 'Archive the model before deleting it.' using errcode = '23514';
  end if;
  -- No scope rows means every model, so a tag or category that applied only to this model would
  -- apply to all of them once its rows go with the model. It is archived instead.
  if exists (
    select 1 from public.tag_categories c
    where c.user_id = me and c.kind = 'mistakes'
      and exists (select 1 from public.tag_category_models x where x.category_id = c.id and x.model_id = p_id)
      and not exists (select 1 from public.tag_category_models x where x.category_id = c.id and x.model_id <> p_id)
  ) then
    raise exception 'Your Mistakes category applies only to this model. Change its models first.' using errcode = '23514';
  end if;
  update public.tags t set archived_at = now(), rev = t.rev + 1
  where t.user_id = me and t.archived_at is null
    and exists (select 1 from public.tag_models x where x.tag_id = t.id and x.model_id = p_id)
    and not exists (select 1 from public.tag_models x where x.tag_id = t.id and x.model_id <> p_id);
  update public.tag_categories c set archived_at = now(), rev = c.rev + 1
  where c.user_id = me and c.archived_at is null and c.kind <> 'mistakes'
    and exists (select 1 from public.tag_category_models x where x.category_id = c.id and x.model_id = p_id)
    and not exists (select 1 from public.tag_category_models x where x.category_id = c.id and x.model_id <> p_id);
  delete from public.models where id = p_id and user_id = me;
end;
$$;

-- Live edits of the tag library, in order, in one transaction (core TagOp). Returns new revs.
create function public.apply_tag_ops(p_ops jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  op jsonb;
  f jsonb;
  v_op text;
  v_id uuid;
  v_category uuid;
  v_rev integer;
  v_owner uuid;
  ids uuid[];
  problem text;
  revs jsonb := '{}';
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if pg_catalog.jsonb_typeof(p_ops) is distinct from 'array' or pg_catalog.jsonb_array_length(p_ops) > 500 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('models:' || me::text, 0));

  for op in select value from pg_catalog.jsonb_array_elements(p_ops) loop
    v_op := op ->> 'op';
    case v_op

    when 'category.create' then
      v_id := (op ->> 'id')::uuid;
      f := op -> 'category';
      perform public.models_check_fields(f, array['label', 'description', 'pickOne', 'required', 'models', 'noModel']);
      select c.rev into v_rev from public.tag_categories c where c.id = v_id and c.user_id = me;
      if not found then
        insert into public.tag_categories (id, user_id, label, description, kind, pick_one, required, no_model, sort)
        values (v_id, me, f ->> 'label', f ->> 'description', 'custom',
          coalesce((f ->> 'pickOne')::boolean, false), coalesce((f ->> 'required')::boolean, false),
          coalesce((f ->> 'noModel')::boolean, true), 0);
        insert into public.tag_category_models (user_id, category_id, model_id)
        select me, v_id, x::uuid from pg_catalog.jsonb_array_elements_text(coalesce(f -> 'models', '[]')) x;
        select coalesce(pg_catalog.array_agg(id order by sort, id), '{}') into ids
        from public.tag_categories where user_id = me and id <> v_id;
        ids := public.models_place(ids, v_id, (op ->> 'beforeId')::uuid);
        update public.tag_categories c set sort = o.n from unnest(ids) with ordinality as o(id, n) where c.id = o.id and c.user_id = me;
        v_rev := 1;
      end if;
      revs := revs || pg_catalog.jsonb_build_object(v_id::text, v_rev);

    when 'category.update', 'category.move', 'category.archive', 'category.restore' then
      v_id := (op ->> 'id')::uuid;
      select c.rev into v_rev from public.tag_categories c where c.id = v_id and c.user_id = me for update;
      if not found then
        raise exception 'Category not found' using errcode = 'P0002';
      end if;
      perform public.models_check_rev(op -> 'rev', v_rev);
      if v_op = 'category.update' then
        f := op -> 'fields';
        perform public.models_check_fields(f, array['label', 'description', 'pickOne', 'required', 'models', 'noModel']);
        update public.tag_categories set
          label = case when f ? 'label' then f ->> 'label' else label end,
          description = case when f ? 'description' then nullif(f ->> 'description', '') else description end,
          pick_one = case when f ? 'pickOne' then (f ->> 'pickOne')::boolean else pick_one end,
          required = case when f ? 'required' then (f ->> 'required')::boolean else required end,
          no_model = case when f ? 'noModel' then (f ->> 'noModel')::boolean else no_model end
        where id = v_id;
        if f ? 'models' then
          delete from public.tag_category_models where category_id = v_id and user_id = me;
          insert into public.tag_category_models (user_id, category_id, model_id)
          select me, v_id, x::uuid from pg_catalog.jsonb_array_elements_text(f -> 'models') x;
        end if;
      elsif v_op = 'category.move' then
        select coalesce(pg_catalog.array_agg(id order by sort, id), '{}') into ids from public.tag_categories where user_id = me;
        ids := public.models_place(ids, v_id, (op ->> 'beforeId')::uuid);
        update public.tag_categories c set sort = o.n from unnest(ids) with ordinality as o(id, n) where c.id = o.id and c.user_id = me;
      else
        if exists (select 1 from public.tag_categories where id = v_id and kind = 'mistakes') and v_op = 'category.archive' then
          raise exception 'The Mistakes category can''t be archived.' using errcode = '23514';
        end if;
        update public.tag_categories set archived_at = case when v_op = 'category.archive' then now() else null end where id = v_id;
      end if;
      update public.tag_categories set rev = rev + 1 where id = v_id returning rev into v_rev;
      revs := revs || pg_catalog.jsonb_build_object(v_id::text, v_rev);

    when 'tag.create' then
      v_id := (op ->> 'id')::uuid;
      v_category := (op ->> 'categoryId')::uuid;
      f := op -> 'tag';
      perform public.models_check_fields(f, array['value', 'description', 'aliases', 'models', 'noModel']);
      select t.category_id, t.rev into v_owner, v_rev from public.tags t where t.id = v_id and t.user_id = me;
      if v_owner is not null and v_owner <> v_category then
        raise exception 'Bad payload: tag belongs to another category' using errcode = '22023';
      end if;
      if v_owner is null then
        if not exists (select 1 from public.tag_categories where id = v_category and user_id = me) then
          raise exception 'Category not found' using errcode = 'P0002';
        end if;
        if exists (select 1 from public.tag_categories where id = v_category and archived_at is not null) then
          raise exception 'Restore the category to add a tag to it.' using errcode = '23514';
        end if;
        insert into public.tags (id, user_id, category_id, value, description, aliases, no_model, sort)
        values (v_id, me, v_category, f ->> 'value', f ->> 'description',
          coalesce((select pg_catalog.array_agg(a) from pg_catalog.jsonb_array_elements_text(coalesce(f -> 'aliases', '[]')) a), '{}'),
          coalesce((f ->> 'noModel')::boolean, true), 0);
        insert into public.tag_models (user_id, tag_id, model_id)
        select me, v_id, x::uuid from pg_catalog.jsonb_array_elements_text(coalesce(f -> 'models', '[]')) x;
        select coalesce(pg_catalog.array_agg(id order by sort, id), '{}') into ids
        from public.tags where category_id = v_category and user_id = me and id <> v_id;
        ids := public.models_place(ids, v_id, (op ->> 'beforeId')::uuid);
        update public.tags t set sort = o.n from unnest(ids) with ordinality as o(id, n) where t.id = o.id and t.user_id = me;
        v_rev := 1;
      end if;
      revs := revs || pg_catalog.jsonb_build_object(v_id::text, v_rev);

    when 'tag.update', 'tag.move', 'tag.archive', 'tag.restore' then
      v_id := (op ->> 'id')::uuid;
      select t.rev, t.category_id into v_rev, v_category from public.tags t where t.id = v_id and t.user_id = me for update;
      if not found then
        raise exception 'Tag not found' using errcode = 'P0002';
      end if;
      perform public.models_check_rev(op -> 'rev', v_rev);
      if v_op = 'tag.update' then
        f := op -> 'fields';
        perform public.models_check_fields(f, array['value', 'description', 'aliases', 'models', 'noModel']);
        update public.tags set
          value = case when f ? 'value' then f ->> 'value' else value end,
          description = case when f ? 'description' then nullif(f ->> 'description', '') else description end,
          aliases = case when f ? 'aliases' then
            coalesce((select pg_catalog.array_agg(a) from pg_catalog.jsonb_array_elements_text(coalesce(f -> 'aliases', '[]')) a), '{}')
            else aliases end,
          no_model = case when f ? 'noModel' then (f ->> 'noModel')::boolean else no_model end
        where id = v_id;
        if f ? 'models' then
          delete from public.tag_models where tag_id = v_id and user_id = me;
          insert into public.tag_models (user_id, tag_id, model_id)
          select me, v_id, x::uuid from pg_catalog.jsonb_array_elements_text(f -> 'models') x;
        end if;
      elsif v_op = 'tag.move' then
        select coalesce(pg_catalog.array_agg(id order by sort, id), '{}') into ids from public.tags where category_id = v_category and user_id = me;
        ids := public.models_place(ids, v_id, (op ->> 'beforeId')::uuid);
        update public.tags t set sort = o.n from unnest(ids) with ordinality as o(id, n) where t.id = o.id and t.user_id = me;
      else
        -- Archiving a linked Mistakes tag is allowed: the app warns first, and the rules keep it.
        update public.tags set archived_at = case when v_op = 'tag.archive' then now() else null end where id = v_id;
      end if;
      update public.tags set rev = rev + 1 where id = v_id returning rev into v_rev;
      revs := revs || pg_catalog.jsonb_build_object(v_id::text, v_rev);

    else
      raise exception 'Bad payload: unknown op' using errcode = '22023';
    end case;
  end loop;

  -- A Mistakes tag a rule adds must still apply to that rule's model (scope narrowed under it).
  problem := public.models_scope_problem(me, null);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  return pg_catalog.jsonb_build_object('revs', revs);
end;
$$;

revoke execute on function
  public.ensure_user_defaults(),
  public.create_model(uuid, jsonb),
  public.apply_setup(jsonb),
  public.duplicate_model(uuid, uuid),
  public.apply_model_ops(uuid, jsonb),
  public.set_model_archived(uuid, boolean, integer),
  public.reorder_models(uuid[]),
  public.delete_model(uuid),
  public.apply_tag_ops(jsonb)
from public, anon;
grant execute on function
  public.ensure_user_defaults(),
  public.create_model(uuid, jsonb),
  public.apply_setup(jsonb),
  public.duplicate_model(uuid, uuid),
  public.apply_model_ops(uuid, jsonb),
  public.set_model_archived(uuid, boolean, integer),
  public.reorder_models(uuid[]),
  public.delete_model(uuid),
  public.apply_tag_ops(jsonb)
to authenticated;
