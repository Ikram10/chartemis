-- 0012: models (strategies) and the tag taxonomy, versioned (docs/phases/phase-3.md, 3A).
--
-- SLQ, Traditional SMC and SMC 2.0 are one strategy each (the UI calls them "Models"). A model
-- version holds the five rubric criteria, the automatic fails that apply to it, and its own
-- checklist (Q99). The taxonomy has its own versions, shared by every model and by discretion
-- trades, because tags are shared (Q69).
--
-- Draft, then publish (Phase 3 choice 2): an edit starts a draft copy; publishing numbers it and
-- locks it. A published version and its rows never change again (CLAUDE.md non-negotiable 3), so a
-- review keeps the criteria it was graded on. Only the definer functions below create versions or
-- publish them; users edit a draft's rows directly, under row-level security and the lock.
--
-- Seeds come from core (`seedPayload()`), not SQL text, so the seed and the docs can't drift
-- (choice 3). Every table has user_id with row-level security; composite foreign keys stop a row
-- from pointing at another user's rows.

-- Tables -----------------------------------------------------------------------------------------

create table public.strategies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The three models are fixed in V1 (choice 4); the label and colour can change.
  model text not null check (model in ('slq', 'smc', 'smc 2.0')),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 60),
  -- A design token name, never a raw colour.
  colour text check (colour ~ '^[a-z][a-z0-9-]{0,31}$'),
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, model)
);

create table public.strategy_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  strategy_id uuid not null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  number integer check (number >= 1),
  published_at timestamptz,
  change_note text not null default '' check (char_length(change_note) <= 1000),
  based_on_id uuid,
  -- The doc the content was copied from, e.g. "audit_rubric.md v3.4 §1".
  source text not null default '' check (char_length(source) <= 200),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (strategy_id, number),
  foreign key (strategy_id, user_id) references public.strategies (id, user_id) on delete cascade,
  foreign key (based_on_id, user_id) references public.strategy_versions (id, user_id) on delete no action,
  constraint strategy_version_published_complete check ((status = 'published') = (number is not null and published_at is not null))
);

create unique index strategy_versions_one_draft on public.strategy_versions (strategy_id) where status = 'draft';
create index strategy_versions_strategy_idx on public.strategy_versions (strategy_id, user_id, number desc);

create table public.rubric_criteria (
  version_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  star smallint not null check (star between 1 and 5),
  -- A draft may be blank while it is edited; publishing needs all five filled.
  criterion text not null default '' check (char_length(criterion) <= 2000),
  primary key (version_id, star),
  foreign key (version_id, user_id) references public.strategy_versions (id, user_id) on delete cascade
);

create table public.auto_fail_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  version_id uuid not null,
  -- A row exists only when the fail applies to the model.
  key text not null check (key in ('no-dxy-confirmation', 'dual-sweep', 'wrong-trigger')),
  label text not null check (label = btrim(label) and char_length(label) between 1 and 200),
  -- The Mistakes tag the fail adds (Q18).
  mistake_tag text not null check (mistake_tag = btrim(mistake_tag) and char_length(mistake_tag) between 1 and 80),
  sort integer not null default 0,
  unique (version_id, key),
  foreign key (version_id, user_id) references public.strategy_versions (id, user_id) on delete cascade
);

create index auto_fail_rules_version_idx on public.auto_fail_rules (version_id, user_id);

-- The model's own checklist (Q99): groups of rules, each scoped to an outcome.
create table public.rule_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  version_id uuid not null,
  title text not null check (title = btrim(title) and char_length(title) between 1 and 120),
  sort integer not null default 0,
  unique (id, version_id, user_id),
  foreign key (version_id, user_id) references public.strategy_versions (id, user_id) on delete cascade
);

create unique index rule_groups_version_title_key on public.rule_groups (version_id, lower(title));

create table public.rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  version_id uuid not null,
  group_id uuid not null,
  title text not null check (title = btrim(title) and char_length(title) between 1 and 200),
  outcome_scope text not null default 'always' check (outcome_scope in ('always', 'winner', 'loser', 'breakeven')),
  sort integer not null default 0,
  -- A rule sits in a group of the same version.
  foreign key (group_id, version_id, user_id) references public.rule_groups (id, version_id, user_id) on delete cascade
);

create unique index rules_group_title_key on public.rules (group_id, lower(title));
create index rules_version_idx on public.rules (version_id, user_id);

create table public.taxonomy_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'published')),
  number integer check (number >= 1),
  published_at timestamptz,
  change_note text not null default '' check (char_length(change_note) <= 1000),
  based_on_id uuid,
  source text not null default '' check (char_length(source) <= 200),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, number),
  foreign key (based_on_id, user_id) references public.taxonomy_versions (id, user_id) on delete no action,
  constraint taxonomy_version_published_complete check ((status = 'published') = (number is not null and published_at is not null))
);

create unique index taxonomy_versions_one_draft on public.taxonomy_versions (user_id) where status = 'draft';

create table public.tag_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  taxonomy_version_id uuid not null,
  key text not null check (key ~ '^[a-z][A-Za-z0-9]{0,39}$'),
  label text not null check (label = btrim(label) and char_length(label) between 1 and 60),
  description text check (char_length(description) <= 1000),
  src text not null default '' check (char_length(src) <= 200),
  -- The trades that carry the category; null = every model and discretion trades.
  models text[] check (cardinality(models) >= 1 and models <@ array['slq', 'smc', 'smc 2.0', 'discretion']),
  sort integer not null default 0,
  unique (taxonomy_version_id, key),
  unique (id, taxonomy_version_id, user_id),
  foreign key (taxonomy_version_id, user_id) references public.taxonomy_versions (id, user_id) on delete cascade
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  taxonomy_version_id uuid not null,
  category_id uuid not null,
  value text not null check (value = btrim(value) and char_length(value) between 1 and 80),
  description text check (char_length(description) <= 1000),
  -- Older names that map onto this tag (rubric "recommended merges").
  aliases text[] not null default '{}' check (cardinality(aliases) <= 10),
  -- For Setups: the model the setup belongs to, or discretion.
  setup_model text check (setup_model in ('slq', 'smc', 'smc 2.0', 'discretion')),
  -- Mutually exclusive context tags (playbook §8), and whether one is required.
  pick_group text check (char_length(pick_group) between 1 and 60),
  pick_required boolean,
  models text[] check (cardinality(models) >= 1 and models <@ array['slq', 'smc', 'smc 2.0', 'discretion']),
  sort integer not null default 0,
  unique (category_id, value),
  foreign key (category_id, taxonomy_version_id, user_id) references public.tag_categories (id, taxonomy_version_id, user_id) on delete cascade,
  constraint tag_pick_complete check ((pick_group is null) = (pick_required is null))
);

create index tags_version_idx on public.tags (taxonomy_version_id, user_id);

-- The lock ---------------------------------------------------------------------------------------
-- A published version can't be changed or deleted, and nothing can be added to, changed in or removed
-- from it.
--
-- The row guards lock the parent version row (FOR SHARE) before reading its status, and the publish
-- functions lock it FOR UPDATE. So an edit still in flight when Publish starts either finishes first
-- (and is counted in what is published) or waits, sees "published" and is refused. A plain read
-- would let an autosave land after publishing (rules audit, 24 Nov 2026). FOR SHARE needs update
-- rights on the version, so the guards are security definer.
--
-- Removing a whole user still works. A cascade runs one trigger level deeper than a direct delete
-- (as in 0011), and is let through only when the user, the model or the parent version is gone, or
-- the parent is a draft.

create function public.guard_published_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and pg_catalog.pg_trigger_depth() > 1
     and (not exists (select 1 from auth.users u where u.id = old.user_id)
          or (tg_table_name = 'strategy_versions'
              and not exists (select 1 from public.strategies s where s.id = (to_jsonb(old) ->> 'strategy_id')::uuid))) then
    return old;
  end if;
  if old.status = 'published' then
    raise exception 'A published version cannot change' using errcode = '23514';
  end if;
  return coalesce(new, old);
end;
$$;

create function public.guard_published_strategy_rows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_status text;
begin
  if tg_op <> 'INSERT' then
    select v.status into parent_status from public.strategy_versions v where v.id = old.version_id and v.user_id = old.user_id for share;
    if tg_op = 'DELETE' and pg_catalog.pg_trigger_depth() > 1
       and (parent_status is distinct from 'published' or not exists (select 1 from auth.users u where u.id = old.user_id)) then
      return old;
    end if;
    if parent_status = 'published' then
      raise exception 'A published version cannot change' using errcode = '23514';
    end if;
  end if;
  if tg_op <> 'DELETE' then
    select v.status into parent_status from public.strategy_versions v where v.id = new.version_id and v.user_id = new.user_id for share;
    if parent_status = 'published' then
      raise exception 'A published version cannot change' using errcode = '23514';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

create function public.guard_published_taxonomy_rows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_status text;
begin
  if tg_op <> 'INSERT' then
    select v.status into parent_status from public.taxonomy_versions v where v.id = old.taxonomy_version_id and v.user_id = old.user_id for share;
    if tg_op = 'DELETE' and pg_catalog.pg_trigger_depth() > 1
       and (parent_status is distinct from 'published' or not exists (select 1 from auth.users u where u.id = old.user_id)) then
      return old;
    end if;
    if parent_status = 'published' then
      raise exception 'A published version cannot change' using errcode = '23514';
    end if;
  end if;
  if tg_op <> 'DELETE' then
    select v.status into parent_status from public.taxonomy_versions v where v.id = new.taxonomy_version_id and v.user_id = new.user_id for share;
    if parent_status = 'published' then
      raise exception 'A published version cannot change' using errcode = '23514';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

revoke execute on function public.guard_published_version() from public, anon, authenticated;
revoke execute on function public.guard_published_strategy_rows() from public, anon, authenticated;
revoke execute on function public.guard_published_taxonomy_rows() from public, anon, authenticated;

create trigger strategy_versions_lock before update or delete on public.strategy_versions
  for each row execute function public.guard_published_version();
create trigger taxonomy_versions_lock before update or delete on public.taxonomy_versions
  for each row execute function public.guard_published_version();

create trigger rubric_criteria_lock before insert or update or delete on public.rubric_criteria
  for each row execute function public.guard_published_strategy_rows();
create trigger auto_fail_rules_lock before insert or update or delete on public.auto_fail_rules
  for each row execute function public.guard_published_strategy_rows();
create trigger rule_groups_lock before insert or update or delete on public.rule_groups
  for each row execute function public.guard_published_strategy_rows();
create trigger rules_lock before insert or update or delete on public.rules
  for each row execute function public.guard_published_strategy_rows();

create trigger tag_categories_lock before insert or update or delete on public.tag_categories
  for each row execute function public.guard_published_taxonomy_rows();
create trigger tags_lock before insert or update or delete on public.tags
  for each row execute function public.guard_published_taxonomy_rows();

-- Row-level security and grants ------------------------------------------------------------------

alter table public.strategies enable row level security;
alter table public.strategy_versions enable row level security;
alter table public.rubric_criteria enable row level security;
alter table public.auto_fail_rules enable row level security;
alter table public.rule_groups enable row level security;
alter table public.rules enable row level security;
alter table public.taxonomy_versions enable row level security;
alter table public.tag_categories enable row level security;
alter table public.tags enable row level security;

revoke all on table
  public.strategies, public.strategy_versions, public.rubric_criteria, public.auto_fail_rules,
  public.rule_groups, public.rules, public.taxonomy_versions, public.tag_categories, public.tags
from anon, authenticated;

grant select on table
  public.strategies, public.strategy_versions, public.rubric_criteria, public.auto_fail_rules,
  public.rule_groups, public.rules, public.taxonomy_versions, public.tag_categories, public.tags
to authenticated;

-- Versions are created, published and discarded only through the functions below.
grant update (name, colour, sort) on table public.strategies to authenticated;
-- A draft always has its five criteria; only their text changes.
grant update (criterion) on table public.rubric_criteria to authenticated;

grant insert (user_id, version_id, key, label, mistake_tag, sort) on table public.auto_fail_rules to authenticated;
grant update (label, mistake_tag, sort) on table public.auto_fail_rules to authenticated;
grant delete on table public.auto_fail_rules to authenticated;

grant insert (user_id, version_id, title, sort) on table public.rule_groups to authenticated;
grant update (title, sort) on table public.rule_groups to authenticated;
grant delete on table public.rule_groups to authenticated;

grant insert (user_id, version_id, group_id, title, outcome_scope, sort) on table public.rules to authenticated;
grant update (title, outcome_scope, sort) on table public.rules to authenticated;
grant delete on table public.rules to authenticated;

grant insert (user_id, taxonomy_version_id, key, label, description, src, models, sort) on table public.tag_categories to authenticated;
grant update (label, description, models, sort) on table public.tag_categories to authenticated;
grant delete on table public.tag_categories to authenticated;

grant insert (user_id, taxonomy_version_id, category_id, value, description, aliases, setup_model, pick_group, pick_required, models, sort)
  on table public.tags to authenticated;
grant update (value, description, aliases, setup_model, pick_group, pick_required, models, sort) on table public.tags to authenticated;
grant delete on table public.tags to authenticated;

create policy "Users read their own strategies" on public.strategies for select to authenticated using (user_id = (select auth.uid()));
create policy "Users change their own strategies" on public.strategies for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Users read their own strategy versions" on public.strategy_versions for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own taxonomy versions" on public.taxonomy_versions for select to authenticated using (user_id = (select auth.uid()));

create policy "Users read their own rubric criteria" on public.rubric_criteria for select to authenticated using (user_id = (select auth.uid()));
create policy "Users change their own rubric criteria" on public.rubric_criteria for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Users read their own automatic fails" on public.auto_fail_rules for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their own automatic fails" on public.auto_fail_rules for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their own automatic fails" on public.auto_fail_rules for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users remove their own automatic fails" on public.auto_fail_rules for delete to authenticated using (user_id = (select auth.uid()));

create policy "Users read their own rule groups" on public.rule_groups for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their own rule groups" on public.rule_groups for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their own rule groups" on public.rule_groups for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users remove their own rule groups" on public.rule_groups for delete to authenticated using (user_id = (select auth.uid()));

create policy "Users read their own rules" on public.rules for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their own rules" on public.rules for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their own rules" on public.rules for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users remove their own rules" on public.rules for delete to authenticated using (user_id = (select auth.uid()));

create policy "Users read their own tag categories" on public.tag_categories for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their own tag categories" on public.tag_categories for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their own tag categories" on public.tag_categories for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users remove their own tag categories" on public.tag_categories for delete to authenticated using (user_id = (select auth.uid()));

create policy "Users read their own tags" on public.tags for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their own tags" on public.tags for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their own tags" on public.tags for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users remove their own tags" on public.tags for delete to authenticated using (user_id = (select auth.uid()));

-- Functions --------------------------------------------------------------------------------------
-- Security definer, because users can't create or publish versions themselves. Each one checks the
-- caller and touches only the caller's rows.

-- Copies the taxonomy rows of one version into another (new drafts). Called only from
-- start_taxonomy_draft, which has already checked the caller.
create function public.copy_taxonomy_rows(p_from uuid, p_to uuid, p_user uuid)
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

    insert into public.tags (user_id, taxonomy_version_id, category_id, value, description, aliases, setup_model, pick_group, pick_required, models, sort)
    select p_user, p_to, new_category, t.value, t.description, t.aliases, t.setup_model, t.pick_group, t.pick_required, t.models, t.sort
    from public.tags t
    where t.category_id = c.id and t.user_id = p_user;
  end loop;
end;
$$;

revoke execute on function public.copy_taxonomy_rows(uuid, uuid, uuid) from public, anon, authenticated;

-- A jsonb array of strings as text[], or null when the value is not an array.
create function public.jsonb_text_array(p jsonb)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case when pg_catalog.jsonb_typeof(p) = 'array'
    then array(select pg_catalog.jsonb_array_elements_text(p))
  end;
$$;

revoke execute on function public.jsonb_text_array(jsonb) from public, anon, authenticated;

-- What stops a model version from being published (null = nothing). Shared by the seed and
-- publish_draft, and mirrored by core `strategyProblems`:
--   * five filled criteria;
--   * dual sweep is not an automatic fail on Traditional SMC (audit_rubric §1 names SLQ and SMC 2.0);
--   * each fail's Mistakes tag is in the latest published taxonomy (Q18: the fail adds that tag).
create function public.strategy_version_problem(p_version uuid, p_user uuid)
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
begin
  if (select count(*) from public.rubric_criteria c
      where c.version_id = p_version and c.user_id = p_user and pg_catalog.btrim(c.criterion) <> '') <> 5 then
    return 'A version needs five criteria';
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
  return null;
end;
$$;

-- What stops a taxonomy version from being published (null = nothing), mirrored by core
-- `taxonomyProblems`:
--   * it has a Setups and a Mistakes category;
--   * every Setups tag names its model, and no other tag does;
--   * a pick group is all required or all optional;
--   * no model is listed twice on a category or tag;
--   * it keeps every Mistakes tag that an automatic fail of a model's latest published version adds.
create function public.taxonomy_version_problem(p_version uuid, p_user uuid)
returns text
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  missing text;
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
  where f.user_id = p_user and v.status = 'published'
    and v.number = (select max(v2.number) from public.strategy_versions v2 where v2.strategy_id = v.strategy_id and v2.status = 'published')
    and not exists (
      select 1 from public.tags g join public.tag_categories c on c.id = g.category_id
      where g.taxonomy_version_id = p_version and g.user_id = p_user and c.key = 'mistakes' and g.value = f.mistake_tag
    )
  limit 1;
  if missing is not null then
    return 'The Mistakes tag "' || missing || '" is used by an automatic fail';
  end if;
  return null;
end;
$$;

revoke execute on function public.strategy_version_problem(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.taxonomy_version_problem(uuid, uuid) from public, anon, authenticated;

-- Version 1 of the taxonomy and of the three models, from core `seedPayload()` (Q14 pattern: an
-- idempotent step on first use). Once the user has any model it does nothing, so an edited or
-- renamed model never comes back.
create function public.seed_strategies(p_payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  tv uuid;
  sid uuid;
  vid uuid;
  gid uuid;
  cat jsonb;
  s jsonb;
  g jsonb;
  new_category uuid;
  problem text;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  -- Two first loads at once seed once.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('seed_strategies:' || me::text, 0));
  if exists (select 1 from public.strategies where user_id = me) then
    return;
  end if;

  -- The payload's shape: three distinct models, each with stars 1 to 5 once, and some categories.
  if pg_catalog.jsonb_typeof(p_payload -> 'strategies') is distinct from 'array'
     or pg_catalog.jsonb_array_length(p_payload -> 'strategies') <> 3
     or (select count(distinct x ->> 'model') from pg_catalog.jsonb_array_elements(p_payload -> 'strategies') x
         where x ->> 'model' in ('slq', 'smc', 'smc 2.0')) <> 3 then
    raise exception 'The seed needs the three models' using errcode = '22023';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_payload -> 'strategies') x
    where pg_catalog.jsonb_typeof(x -> 'criteria') is distinct from 'array'
       or (select array_agg((c ->> 'star')::int order by (c ->> 'star')::int) from pg_catalog.jsonb_array_elements(x -> 'criteria') c)
          is distinct from array[1, 2, 3, 4, 5]
  ) then
    raise exception 'Each model needs stars 1 to 5' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_typeof(p_payload -> 'taxonomy' -> 'categories') is distinct from 'array'
     or pg_catalog.jsonb_array_length(p_payload -> 'taxonomy' -> 'categories') = 0 then
    raise exception 'The seed needs the tag categories' using errcode = '22023';
  end if;

  insert into public.taxonomy_versions (user_id, source)
  values (me, coalesce(p_payload -> 'taxonomy' ->> 'source', ''))
  returning id into tv;

  for cat in select * from pg_catalog.jsonb_array_elements(p_payload -> 'taxonomy' -> 'categories') loop
    insert into public.tag_categories (user_id, taxonomy_version_id, key, label, description, src, models, sort)
    values (me, tv, cat ->> 'key', cat ->> 'label', cat ->> 'description', coalesce(cat ->> 'src', ''),
            public.jsonb_text_array(cat -> 'models'), coalesce((cat ->> 'sort')::int, 0))
    returning id into new_category;

    insert into public.tags (user_id, taxonomy_version_id, category_id, value, description, aliases, setup_model, pick_group, pick_required, models, sort)
    select me, tv, new_category, t ->> 'value', t ->> 'description',
           coalesce(public.jsonb_text_array(t -> 'aliases'), '{}'), t ->> 'setup_model', t ->> 'pick_group',
           (t ->> 'pick_required')::boolean, public.jsonb_text_array(t -> 'models'), coalesce((t ->> 'sort')::int, 0)
    from pg_catalog.jsonb_array_elements(coalesce(cat -> 'tags', '[]'::jsonb)) t;
  end loop;

  problem := public.taxonomy_version_problem(tv, me);
  if problem is not null then
    raise exception '%', problem using errcode = '22023';
  end if;
  update public.taxonomy_versions set status = 'published', number = 1, published_at = now() where id = tv;

  for s in select * from pg_catalog.jsonb_array_elements(p_payload -> 'strategies') loop
    insert into public.strategies (user_id, model, name, sort)
    values (me, s ->> 'model', s ->> 'name', coalesce((s ->> 'sort')::int, 0))
    returning id into sid;

    insert into public.strategy_versions (user_id, strategy_id, source)
    values (me, sid, coalesce(s ->> 'source', ''))
    returning id into vid;

    insert into public.rubric_criteria (user_id, version_id, star, criterion)
    select me, vid, (c ->> 'star')::smallint, c ->> 'criterion'
    from pg_catalog.jsonb_array_elements(s -> 'criteria') c;

    insert into public.auto_fail_rules (user_id, version_id, key, label, mistake_tag, sort)
    select me, vid, f ->> 'key', f ->> 'label', f ->> 'mistake_tag', coalesce((f ->> 'sort')::int, 0)
    from pg_catalog.jsonb_array_elements(coalesce(s -> 'auto_fails', '[]'::jsonb)) f;

    for g in select * from pg_catalog.jsonb_array_elements(coalesce(s -> 'rule_groups', '[]'::jsonb)) loop
      insert into public.rule_groups (user_id, version_id, title, sort)
      values (me, vid, g ->> 'title', coalesce((g ->> 'sort')::int, 0))
      returning id into gid;

      insert into public.rules (user_id, version_id, group_id, title, outcome_scope, sort)
      select me, vid, gid, r ->> 'title', coalesce(r ->> 'outcome_scope', 'always'), coalesce((r ->> 'sort')::int, 0)
      from pg_catalog.jsonb_array_elements(coalesce(g -> 'rules', '[]'::jsonb)) r;
    end loop;

    problem := public.strategy_version_problem(vid, me);
    if problem is not null then
      raise exception '%', problem using errcode = '22023';
    end if;

    update public.strategy_versions set status = 'published', number = 1, published_at = now() where id = vid;
  end loop;
end;
$$;

-- The model's draft: the existing one, or a copy of its latest published version.
create function public.start_draft(p_strategy uuid)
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
  values (me, p_strategy, latest.id, latest.source)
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

-- Numbers the draft, locks it and returns {id, number, published_at}. Five filled criteria and a
-- change note are required.
create function public.publish_draft(p_version uuid, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v public.strategy_versions;
  next_number integer;
  problem text;
  note text := pg_catalog.btrim(coalesce(p_note, ''));
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  -- Same lock as publish_taxonomy_draft, taken first in both, so a fail's Mistakes tag can't be dropped
  -- by a taxonomy publish running at the same moment.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('taxonomy:' || me::text, 0));
  select * into v from public.strategy_versions where id = p_version and user_id = me for update;
  if v.id is null then
    raise exception 'Version not found' using errcode = 'P0002';
  end if;
  if v.status <> 'draft' then
    raise exception 'Already published' using errcode = '23514';
  end if;
  if char_length(note) = 0 then
    raise exception 'A change note is required' using errcode = '23514';
  end if;
  perform 1 from public.strategies where id = v.strategy_id and user_id = me for update;
  problem := public.strategy_version_problem(p_version, me);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  select coalesce(max(number), 0) + 1 into next_number from public.strategy_versions where strategy_id = v.strategy_id and user_id = me;

  update public.strategy_versions
  set status = 'published', number = next_number, published_at = now(), change_note = note
  where id = p_version
  returning * into v;

  return pg_catalog.jsonb_build_object('id', v.id, 'number', v.number, 'published_at', v.published_at);
end;
$$;

create function public.discard_draft(p_version uuid)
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
  delete from public.strategy_versions where id = p_version and user_id = me and status = 'draft';
  if not found then
    raise exception 'Draft not found' using errcode = 'P0002';
  end if;
end;
$$;

create function public.start_taxonomy_draft()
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
  values (me, latest.id, latest.source)
  returning id into draft;

  perform public.copy_taxonomy_rows(latest.id, draft, me);
  return draft;
end;
$$;

create function public.publish_taxonomy_draft(p_version uuid, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v public.taxonomy_versions;
  next_number integer;
  problem text;
  note text := pg_catalog.btrim(coalesce(p_note, ''));
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('taxonomy:' || me::text, 0));
  select * into v from public.taxonomy_versions where id = p_version and user_id = me for update;
  if v.id is null then
    raise exception 'Version not found' using errcode = 'P0002';
  end if;
  if v.status <> 'draft' then
    raise exception 'Already published' using errcode = '23514';
  end if;
  if char_length(note) = 0 then
    raise exception 'A change note is required' using errcode = '23514';
  end if;
  problem := public.taxonomy_version_problem(p_version, me);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;

  select coalesce(max(number), 0) + 1 into next_number from public.taxonomy_versions where user_id = me;

  update public.taxonomy_versions
  set status = 'published', number = next_number, published_at = now(), change_note = note
  where id = p_version
  returning * into v;

  return pg_catalog.jsonb_build_object('id', v.id, 'number', v.number, 'published_at', v.published_at);
end;
$$;

create function public.discard_taxonomy_draft(p_version uuid)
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
  delete from public.taxonomy_versions where id = p_version and user_id = me and status = 'draft';
  if not found then
    raise exception 'Draft not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.seed_strategies(jsonb) from public, anon;
revoke execute on function public.start_draft(uuid) from public, anon;
revoke execute on function public.publish_draft(uuid, text) from public, anon;
revoke execute on function public.discard_draft(uuid) from public, anon;
revoke execute on function public.start_taxonomy_draft() from public, anon;
revoke execute on function public.publish_taxonomy_draft(uuid, text) from public, anon;
revoke execute on function public.discard_taxonomy_draft(uuid) from public, anon;

grant execute on function public.seed_strategies(jsonb) to authenticated;
grant execute on function public.start_draft(uuid) to authenticated;
grant execute on function public.publish_draft(uuid, text) to authenticated;
grant execute on function public.discard_draft(uuid) to authenticated;
grant execute on function public.start_taxonomy_draft() to authenticated;
grant execute on function public.publish_taxonomy_draft(uuid, text) to authenticated;
grant execute on function public.discard_taxonomy_draft(uuid) to authenticated;
