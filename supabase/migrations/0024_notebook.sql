-- 0024: the Notebook (Phase 4E-i).
--
-- - templates: your own note templates (plain text). kind 'day' fills a day's plan, kind 'note' fills
--   a rich note one paragraph per line. You start with none; the London/NY FX templates are offered
--   to add (core templates/notes.ts), and an added one is yours to edit (template_key says where it
--   came from).
-- - note_folders: the four built-in folders (Trade Notes, Daily Journal, Sessions Recap, My notes),
--   added once per user by ensure_notebook (Q14 pattern), plus your own folders. Built-in folders
--   keep their names and can't be deleted; each folder may name a default template.
-- - notes: trade notes (one per trade) and your own notes (My notes, your folders). The body is the
--   rich-text editor's JSON; body_text is the text a reader sees, worked out here, for search. Daily
--   Journal and Sessions Recap notes are not rows: they read daily_entries (0022), nothing is copied
--   (Ikram, 28 Nov). Notes go to the trash first; only a trashed note is deleted for good.
-- - Undo import refuses to delete a trade you wrote a note on (as it refuses a graded trade).
-- - economic_events: service_role's default DELETE and TRUNCATE rights are revoked (4D-ii
--   db-security re-check), so only replace_economic_events writes it.
--
-- House style: tables are select-only; every write is a definer function that checks auth.uid(),
-- takes the user's advisory lock and checks the row's rev (40001 when it changed elsewhere).
-- Refusals are 23514 in core's words (packages/core/src/notebook: a drift test runs both).

revoke insert, update, delete, truncate, references, trigger on table public.economic_events from service_role;

create table public.templates (
  id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80 and name !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  kind text not null check (kind in ('day', 'note')),
  body text not null check (char_length(body) <= 20000),
  template_key text check (template_key is null or template_key ~ '^[a-z0-9-]{1,40}$'),
  rev integer not null default 1 check (rev >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (id),
  unique (id, user_id)
);

create table public.note_folders (
  id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60 and name !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  kind text not null check (kind in ('trade', 'day', 'recap', 'free', 'custom')),
  sort integer not null default 0,
  default_template_id uuid,
  rev integer not null default 1 check (rev >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (id),
  unique (id, user_id),
  foreign key (default_template_id, user_id) references public.templates (id, user_id) on delete set null (default_template_id),
  -- Sessions Recap is the Close review: there is nothing to fill.
  check (kind <> 'recap' or default_template_id is null)
);
create unique index note_folders_built_in on public.note_folders (user_id, kind) where kind <> 'custom';
create unique index note_folders_custom_name on public.note_folders (user_id, lower(name)) where kind = 'custom';

create table public.notes (
  id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  folder_id uuid not null,
  trade_id uuid,
  title text not null default '' check (char_length(title) <= 200 and title !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  -- The JSON itself is capped too (attributes carry no text): the app sends at most 400,000 characters.
  body jsonb not null check (pg_catalog.jsonb_typeof(body) = 'object' and pg_catalog.octet_length(body::text) <= 600000),
  body_text text not null default '',
  -- The list reads only this much of each note (preview and search), never the whole text.
  search_text text generated always as (left(body_text, 2000)) stored,
  favorite boolean not null default false,
  trashed_at timestamptz,
  rev integer not null default 1 check (rev >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (id),
  foreign key (folder_id, user_id) references public.note_folders (id, user_id) on delete cascade,
  foreign key (trade_id, user_id) references public.trades (id, user_id) on delete cascade
);
create unique index notes_one_per_trade on public.notes (user_id, trade_id) where trade_id is not null;
create index notes_user_updated on public.notes (user_id, updated_at desc);
create index notes_folder on public.notes (folder_id);

alter table public.templates enable row level security;
alter table public.note_folders enable row level security;
alter table public.notes enable row level security;
revoke all on table public.templates, public.note_folders, public.notes from anon, authenticated;
grant select on table public.templates, public.note_folders, public.notes to authenticated;
create policy "Users read their own templates" on public.templates for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own note folders" on public.note_folders for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own notes" on public.notes for select to authenticated using (user_id = (select auth.uid()));

-- ---------- Helpers (not callable by users) ----------

-- What's wrong with a note's body, or null: core noteBodyProblem, same words and order. A doc; the
-- node count and depth (as too long); each node's and mark's type; links; the text length.
create function public.note_body_problem(p_body jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  n_nodes integer;
  max_depth integer;
  bad_type boolean;
  bad_link boolean;
  n_text bigint;
begin
  if p_body is null or pg_catalog.jsonb_typeof(p_body) is distinct from 'object' or (p_body ->> 'type') is distinct from 'doc'
     or pg_catalog.jsonb_typeof(p_body -> 'type') is distinct from 'string' then
    return 'A note''s body is a document.';
  end if;
  -- The JSON itself, before walking it (attributes carry no text). The app sends at most 400,000
  -- characters (parseNoteBody), so core doesn't repeat this check.
  if pg_catalog.octet_length(p_body::text) > 600000 then
    return 'A note is at most 100,000 characters.';
  end if;
  -- One row per node, breadth-first; stops descending at the depth cap (40) and the node cap (20,000).
  with recursive walk(node, depth) as (
    select p_body, 0
    union all
    select c.value, w.depth + 1
    from walk w
    cross join lateral pg_catalog.jsonb_array_elements(
      case when pg_catalog.jsonb_typeof(w.node) = 'object' and pg_catalog.jsonb_typeof(w.node -> 'content') = 'array' then w.node -> 'content' else '[]'::jsonb end
    ) c
    where w.depth < 40
  )
  select count(*), max(depth),
         bool_or(pg_catalog.jsonb_typeof(node) <> 'object'
                 or pg_catalog.jsonb_typeof(node -> 'type') is distinct from 'string'
                 or (node ->> 'type') not in ('doc', 'paragraph', 'text', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'codeBlock', 'hardBreak', 'horizontalRule')
                 or ((node ->> 'type') = 'text' and pg_catalog.jsonb_typeof(node -> 'text') is distinct from 'string')
                 -- Shapes the editor can't open: an empty text node, a doc inside a doc, content on a leaf.
                 or ((node ->> 'type') = 'text' and (node ->> 'text') = '')
                 or ((node ->> 'type') = 'doc' and depth > 0)
                 or ((node ->> 'type') in ('text', 'hardBreak', 'horizontalRule') and node ? 'content')
                 or (node ? 'marks' and pg_catalog.jsonb_typeof(node -> 'marks') is distinct from 'array')
                 or (pg_catalog.jsonb_typeof(node -> 'marks') = 'array' and exists (
                       select 1 from pg_catalog.jsonb_array_elements(node -> 'marks') m
                       where pg_catalog.jsonb_typeof(m.value) <> 'object'
                          or pg_catalog.jsonb_typeof(m.value -> 'type') is distinct from 'string'
                          or (m.value ->> 'type') not in ('bold', 'italic', 'strike', 'underline', 'code', 'link')))),
         bool_or(pg_catalog.jsonb_typeof(node -> 'marks') = 'array' and exists (
                   select 1 from pg_catalog.jsonb_array_elements(node -> 'marks') m
                   where pg_catalog.jsonb_typeof(m.value) = 'object' and (m.value ->> 'type') = 'link'
                     and (pg_catalog.jsonb_typeof(m.value -> 'attrs' -> 'href') is distinct from 'string'
                          or (m.value -> 'attrs' ->> 'href') !~* '^(https?:|mailto:)'))),
         coalesce(sum(case when pg_catalog.jsonb_typeof(node) = 'object' and (node ->> 'type') = 'text' and pg_catalog.jsonb_typeof(node -> 'text') = 'string'
                           then pg_catalog.char_length(node ->> 'text') else 0 end), 0)
  into n_nodes, max_depth, bad_type, bad_link, n_text
  from (select node, depth from walk limit 20001) capped;
  if n_nodes > 20000 or max_depth >= 40 then
    return 'A note is at most 100,000 characters.';
  end if;
  if bad_type then
    return 'A note holds only text, headings, lists, quotes and code.';
  end if;
  if bad_link then
    return 'Links must start with http://, https:// or mailto:.';
  end if;
  if n_text > 100000 then
    return 'A note is at most 100,000 characters.';
  end if;
  return null;
end;
$$;

-- The text a reader sees, for search and the list's preview: core noteSearchText. In document
-- order: the text inside one block is joined as it reads (a bold half-word stays one word, a line
-- break is a space), and blocks are joined by spaces. A valid body only.
create function public.note_body_text(p_body jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  with recursive walk(node, path) as (
    select p_body, array[]::bigint[]
    union all
    select c.value, w.path || c.ord
    from walk w
    cross join lateral pg_catalog.jsonb_array_elements(
      case when pg_catalog.jsonb_typeof(w.node -> 'content') = 'array' then w.node -> 'content' else '[]'::jsonb end
    ) with ordinality c(value, ord)
    where pg_catalog.cardinality(w.path) < 40
  ),
  inline as (
    select w.path[1:pg_catalog.cardinality(w.path) - 1] as parent, w.path,
           case when (w.node ->> 'type') = 'hardBreak' then ' ' else w.node ->> 'text' end as t
    from walk w
    where (w.node ->> 'type') = 'text' or (w.node ->> 'type') = 'hardBreak'
  ),
  blocks as (
    select parent, pg_catalog.string_agg(t, '' order by path) as t from inline group by parent
  )
  select coalesce(pg_catalog.string_agg(t, ' ' order by parent), '') from blocks;
$$;

-- A note title, folder name or template: core noteTitleProblem, folderNameProblem, templateProblem.
create function public.note_title_problem(p_title text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_title is null or p_title ~ '[\r\n\v\f\u0085\u2028\u2029]' or pg_catalog.char_length(p_title) > 200
              then 'A title is one line of at most 200 characters.' end;
$$;

create function public.folder_name_problem(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name is null or pg_catalog.btrim(p_name, E' \t\r\n\u00a0') = '' then 'Name the folder.'
    when p_name ~ '[\r\n\v\f\u0085\u2028\u2029]' or pg_catalog.char_length(p_name) > 60 then 'A folder name is one line of at most 60 characters.'
  end;
$$;

create function public.template_problem(p_name text, p_body text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name is null or pg_catalog.btrim(p_name, E' \t\r\n\u00a0') = '' then 'Name the template.'
    when p_name ~ '[\r\n\v\f\u0085\u2028\u2029]' or pg_catalog.char_length(p_name) > 80 then 'A template name is one line of at most 80 characters.'
    when p_body is null or pg_catalog.char_length(p_body) > 20000 then 'A template is at most 20,000 characters.'
  end;
$$;

-- Undo import (or anything else) deleting a trade you wrote a note on is refused while you exist;
-- removing a whole user cascades past it.
create function public.trades_note_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- FOR SHARE waits for a save in flight and reads the note as it commits (db-security, 28 Nov).
  -- A trashed note with text counts too: empty the trash first.
  perform 1 from public.notes n
  where n.user_id = old.user_id and n.trade_id = old.id and (pg_catalog.btrim(n.body_text) <> '' or pg_catalog.btrim(n.title) <> '')
  for share;
  if found and exists (select 1 from auth.users u where u.id = old.user_id) then
    raise exception 'This import has a trade you wrote a note on, so it can''t be undone.' using errcode = '23514';
  end if;
  return old;
end;
$$;
create trigger trades_note_guard before delete on public.trades
  for each row execute function public.trades_note_guard();

-- ---------- Functions for signed-in users ----------

-- The four built-in folders, added once (idempotent).
create function public.ensure_notebook()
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
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  insert into public.note_folders (id, user_id, name, kind, sort)
  values (gen_random_uuid(), me, 'Trade Notes', 'trade', 1),
         (gen_random_uuid(), me, 'Daily Journal', 'day', 2),
         (gen_random_uuid(), me, 'Sessions Recap', 'recap', 3),
         (gen_random_uuid(), me, 'My notes', 'free', 4)
  on conflict (user_id, kind) where kind <> 'custom' do nothing;
end;
$$;

-- Save a note: {folder_id, trade_id, title, body}, exactly these keys. p_rev 0 creates it with the
-- given id. A trade note lives in Trade Notes, one per trade, and keeps its trade; your own notes
-- live in My notes or your folders and may move between them. A trashed note is read only.
create function public.save_note(p_id uuid, p jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.notes;
  f public.note_folders;
  v_trade uuid;
  v_title text;
  problem text;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_rev is null or p_rev < 0 or pg_catalog.jsonb_typeof(p) is distinct from 'object'
     or not (p ?& array['folder_id', 'trade_id', 'title', 'body'])
     or exists (select 1 from pg_catalog.jsonb_object_keys(p) k where k not in ('folder_id', 'trade_id', 'title', 'body'))
     or pg_catalog.jsonb_typeof(p -> 'folder_id') is distinct from 'string'
     or coalesce(pg_catalog.jsonb_typeof(p -> 'trade_id'), '') not in ('null', 'string')
     or pg_catalog.jsonb_typeof(p -> 'title') is distinct from 'string'
     or (p ->> 'folder_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or (pg_catalog.jsonb_typeof(p -> 'trade_id') = 'string' and (p ->> 'trade_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  v_title := p ->> 'title';
  v_trade := (p ->> 'trade_id')::uuid;
  problem := coalesce(public.note_title_problem(v_title), public.note_body_problem(p -> 'body'));
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  select * into f from public.note_folders where id = (p ->> 'folder_id')::uuid and user_id = me;
  if not found then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if f.kind in ('day', 'recap') then
    raise exception 'Daily Journal and Sessions Recap notes are written on Today.' using errcode = '23514';
  end if;
  if (f.kind = 'trade') <> (v_trade is not null) then
    raise exception 'A trade note lives in Trade Notes, and only trade notes do.' using errcode = '23514';
  end if;
  select * into cur from public.notes where id = p_id and user_id = me for update;
  if coalesce(cur.rev, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if p_rev = 0 then
    if exists (select 1 from public.notes where id = p_id) then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    -- Key-share locks the trade, so Undo import can't delete it while its note is created.
    if v_trade is not null then
      perform 1 from public.trades where id = v_trade and user_id = me for key share;
      if not found then
        raise exception 'Bad payload' using errcode = '22023';
      end if;
    end if;
    if v_trade is not null and exists (select 1 from public.notes where user_id = me and trade_id = v_trade and trashed_at is not null) then
      raise exception 'This trade''s note is in the trash. Restore it there.' using errcode = '23514';
    end if;
    if v_trade is not null and exists (select 1 from public.notes where user_id = me and trade_id = v_trade) then
      raise exception 'This trade already has a note. Reload to open it.' using errcode = '23514';
    end if;
    if (select count(*) from public.notes where user_id = me) >= 10000 then
      raise exception 'You have 10,000 notes, the most there can be. Delete some from the trash first.' using errcode = '23514';
    end if;
    insert into public.notes (id, user_id, folder_id, trade_id, title, body, body_text)
    values (p_id, me, f.id, v_trade, v_title, p -> 'body', public.note_body_text(p -> 'body'))
    returning rev into v_rev;
    return v_rev;
  end if;
  if cur.trashed_at is not null then
    raise exception 'This note is in the trash. Restore it to change it.' using errcode = '23514';
  end if;
  if cur.trade_id is distinct from v_trade then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if v_trade is not null then
    perform 1 from public.trades where id = v_trade and user_id = me for key share;
  end if;
  update public.notes set folder_id = f.id, title = v_title, body = p -> 'body', body_text = public.note_body_text(p -> 'body'),
         rev = rev + 1, updated_at = pg_catalog.now()
  where id = p_id and user_id = me
  returning rev into v_rev;
  return v_rev;
end;
$$;

-- Favourite a note, or not. A trashed note keeps its star.
create function public.set_note_favorite(p_id uuid, p_favorite boolean, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.notes;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_favorite is null or p_rev is null or p_rev < 1 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  select * into cur from public.notes where id = p_id and user_id = me for update;
  if not found then
    raise exception 'Gone' using errcode = 'P0002';
  end if;
  if cur.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if cur.favorite = p_favorite then
    return cur.rev;
  end if;
  update public.notes set favorite = p_favorite, rev = rev + 1, updated_at = pg_catalog.now()
  where id = p_id and user_id = me returning rev into v_rev;
  return v_rev;
end;
$$;

-- Move a note to the trash, or restore it (to its folder; a deleted folder already moved it to My notes).
create function public.set_note_trashed(p_id uuid, p_trashed boolean, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.notes;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_trashed is null or p_rev is null or p_rev < 1 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  select * into cur from public.notes where id = p_id and user_id = me for update;
  if not found then
    raise exception 'Gone' using errcode = 'P0002';
  end if;
  if cur.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if (cur.trashed_at is not null) = p_trashed then
    return cur.rev;
  end if;
  update public.notes set trashed_at = case when p_trashed then pg_catalog.now() end, rev = rev + 1, updated_at = pg_catalog.now()
  where id = p_id and user_id = me returning rev into v_rev;
  return v_rev;
end;
$$;

-- Delete a trashed note for good.
create function public.delete_note(p_id uuid, p_rev integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.notes;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_rev is null or p_rev < 1 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  select * into cur from public.notes where id = p_id and user_id = me for update;
  if not found then
    raise exception 'Gone' using errcode = 'P0002';
  end if;
  if cur.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if cur.trashed_at is null then
    raise exception 'Move the note to the trash first.' using errcode = '23514';
  end if;
  delete from public.notes where id = p_id and user_id = me;
end;
$$;

-- Delete every trashed note for good. Returns how many.
create function public.empty_note_trash()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  n integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  delete from public.notes where user_id = me and trashed_at is not null;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Save a folder: {name, default_template_id}, exactly these keys. p_rev 0 adds one of your own
-- folders with the given id. A built-in folder keeps its name; its default template must suit it
-- (a day template for Daily Journal, a note template elsewhere, none for Sessions Recap).
create function public.save_note_folder(p_id uuid, p jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.note_folders;
  v_name text;
  v_template uuid;
  v_kind text;
  problem text;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_rev is null or p_rev < 0 or pg_catalog.jsonb_typeof(p) is distinct from 'object'
     or not (p ?& array['name', 'default_template_id'])
     or exists (select 1 from pg_catalog.jsonb_object_keys(p) k where k not in ('name', 'default_template_id'))
     or pg_catalog.jsonb_typeof(p -> 'name') is distinct from 'string'
     or coalesce(pg_catalog.jsonb_typeof(p -> 'default_template_id'), '') not in ('null', 'string')
     or (pg_catalog.jsonb_typeof(p -> 'default_template_id') = 'string'
         and (p ->> 'default_template_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  v_name := p ->> 'name';
  v_template := (p ->> 'default_template_id')::uuid;
  problem := public.folder_name_problem(v_name);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  select * into cur from public.note_folders where id = p_id and user_id = me for update;
  if coalesce(cur.rev, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if v_template is not null then
    select kind into v_kind from public.templates where id = v_template and user_id = me;
    if not found then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    if coalesce(cur.kind, 'custom') = 'recap'
       or (coalesce(cur.kind, 'custom') = 'day') <> (v_kind = 'day') then
      raise exception 'Daily Journal takes a day template; other folders take a note template.' using errcode = '23514';
    end if;
  end if;
  if p_rev = 0 then
    if exists (select 1 from public.note_folders where id = p_id) then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    if (select count(*) from public.note_folders where user_id = me and kind = 'custom') >= 100 then
      raise exception 'You have 100 folders, the most there can be.' using errcode = '23514';
    end if;
    if exists (select 1 from public.note_folders where user_id = me and kind = 'custom' and lower(name) = lower(v_name)) then
      raise exception 'You already have a folder with that name.' using errcode = '23514';
    end if;
    insert into public.note_folders (id, user_id, name, kind, sort, default_template_id)
    values (p_id, me, v_name, 'custom', coalesce((select max(sort) from public.note_folders where user_id = me), 0) + 1, v_template)
    returning rev into v_rev;
    return v_rev;
  end if;
  if cur.kind <> 'custom' and v_name <> cur.name then
    raise exception 'A built-in folder keeps its name.' using errcode = '23514';
  end if;
  if cur.kind = 'custom' and exists (select 1 from public.note_folders where user_id = me and kind = 'custom' and id <> p_id and lower(name) = lower(v_name)) then
    raise exception 'You already have a folder with that name.' using errcode = '23514';
  end if;
  update public.note_folders set name = v_name, default_template_id = v_template, rev = rev + 1, updated_at = pg_catalog.now()
  where id = p_id and user_id = me returning rev into v_rev;
  return v_rev;
end;
$$;

-- Delete one of your own folders; its notes (trashed ones too) move to My notes. Returns how many moved.
create function public.delete_note_folder(p_id uuid, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.note_folders;
  free_id uuid;
  n integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_rev is null or p_rev < 1 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  select * into cur from public.note_folders where id = p_id and user_id = me for update;
  if not found then
    raise exception 'Gone' using errcode = 'P0002';
  end if;
  if cur.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if cur.kind <> 'custom' then
    raise exception 'A built-in folder can''t be deleted.' using errcode = '23514';
  end if;
  select id into free_id from public.note_folders where user_id = me and kind = 'free';
  if free_id is null then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  update public.notes set folder_id = free_id, rev = rev + 1, updated_at = pg_catalog.now() where user_id = me and folder_id = p_id;
  get diagnostics n = row_count;
  delete from public.note_folders where id = p_id and user_id = me;
  return n;
end;
$$;

-- Save a template: {name, kind, body, template_key}, exactly these keys. p_rev 0 adds it with the
-- given id; its kind and template_key are set then and never change.
create function public.save_template(p_id uuid, p jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.templates;
  problem text;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_rev is null or p_rev < 0 or pg_catalog.jsonb_typeof(p) is distinct from 'object'
     or not (p ?& array['name', 'kind', 'body', 'template_key'])
     or exists (select 1 from pg_catalog.jsonb_object_keys(p) k where k not in ('name', 'kind', 'body', 'template_key'))
     or pg_catalog.jsonb_typeof(p -> 'name') is distinct from 'string'
     or pg_catalog.jsonb_typeof(p -> 'body') is distinct from 'string'
     or (p ->> 'kind') is null or (p ->> 'kind') not in ('day', 'note')
     or coalesce(pg_catalog.jsonb_typeof(p -> 'template_key'), '') not in ('null', 'string')
     or (pg_catalog.jsonb_typeof(p -> 'template_key') = 'string' and (p ->> 'template_key') !~ '^[a-z0-9-]{1,40}$') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  problem := public.template_problem(p ->> 'name', p ->> 'body');
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  select * into cur from public.templates where id = p_id and user_id = me for update;
  if coalesce(cur.rev, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if p_rev = 0 then
    if exists (select 1 from public.templates where id = p_id) then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    if (select count(*) from public.templates where user_id = me) >= 100 then
      raise exception 'You have 100 templates, the most there can be.' using errcode = '23514';
    end if;
    insert into public.templates (id, user_id, name, kind, body, template_key)
    values (p_id, me, p ->> 'name', p ->> 'kind', p ->> 'body', p ->> 'template_key')
    returning rev into v_rev;
    return v_rev;
  end if;
  if cur.kind <> (p ->> 'kind') or cur.template_key is distinct from (p ->> 'template_key') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  update public.templates set name = p ->> 'name', body = p ->> 'body', rev = rev + 1, updated_at = pg_catalog.now()
  where id = p_id and user_id = me returning rev into v_rev;
  return v_rev;
end;
$$;

-- Delete a template; a folder that had it as its default keeps none.
create function public.delete_template(p_id uuid, p_rev integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.templates;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_rev is null or p_rev < 1 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  select * into cur from public.templates where id = p_id and user_id = me for update;
  if not found then
    raise exception 'Gone' using errcode = 'P0002';
  end if;
  if cur.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  update public.note_folders set rev = rev + 1, updated_at = pg_catalog.now() where user_id = me and default_template_id = p_id;
  delete from public.templates where id = p_id and user_id = me;
end;
$$;

revoke execute on function
  public.note_body_problem(jsonb),
  public.note_body_text(jsonb),
  public.note_title_problem(text),
  public.folder_name_problem(text),
  public.template_problem(text, text),
  public.trades_note_guard()
from public, anon, authenticated;
revoke execute on function
  public.ensure_notebook(),
  public.save_note(uuid, jsonb, integer),
  public.set_note_favorite(uuid, boolean, integer),
  public.set_note_trashed(uuid, boolean, integer),
  public.delete_note(uuid, integer),
  public.empty_note_trash(),
  public.save_note_folder(uuid, jsonb, integer),
  public.delete_note_folder(uuid, integer),
  public.save_template(uuid, jsonb, integer),
  public.delete_template(uuid, integer)
from public, anon;
grant execute on function
  public.ensure_notebook(),
  public.save_note(uuid, jsonb, integer),
  public.set_note_favorite(uuid, boolean, integer),
  public.set_note_trashed(uuid, boolean, integer),
  public.delete_note(uuid, integer),
  public.empty_note_trash(),
  public.save_note_folder(uuid, jsonb, integer),
  public.delete_note_folder(uuid, integer),
  public.save_template(uuid, jsonb, integer),
  public.delete_template(uuid, integer)
to authenticated;
