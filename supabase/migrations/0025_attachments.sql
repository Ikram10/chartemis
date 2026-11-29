-- 0025: attachments (Phase 4E-ii): screenshots on a trade, a journal day or a note of yours.
--
-- - The private Storage bucket `attachments`: PNG and JPG only, 10 MB a file (design-direction §2.6).
--   Every file sits in your own folder as `<user_id>/<attachment id>.<png|jpg>`.
-- - An upload is reserved first: reserve_attachment checks the owner and the caps (pending uploads
--   count too) and returns the path; Storage then accepts a file only at a reserved path of yours,
--   unexpired (an hour). So nobody can fill the bucket around the caps (db-security, 28 Nov).
-- - register_attachment checks the stored file (yours, in place, PNG or JPG as named, at most 10 MB)
--   against its reservation, and records it. delete_attachment removes the row and returns the path,
--   so the app removes the file through the Storage API (Supabase refuses direct deletes of storage
--   rows). A recorded file can't be removed around the app (the Storage delete policy refuses it).
-- - Deleting a note for good returns its screenshots' paths from the same transaction (delete_note
--   and empty_note_trash are redefined), so the app removes exactly those files.
-- - Caps: 20 files on one trade, day or note; 900 MB in all per user (Supabase Free has 1 GB).
-- - Undo import refuses to delete a trade with screenshots, as it does a trade with a note (0024).
--
-- House style: tables are select-only; writes are definer functions that check auth.uid() and take
-- the user's advisory lock. Refusals are 23514 in core's words (packages/core/src/attachments).

-- register_attachment reads storage.objects (owned by Storage, with RLS on) as this migration's owner:
-- refuse to install a feature that could never find a file.
do $guard$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = current_user and (rolbypassrls or rolsuper))
     or not has_table_privilege(current_user, 'storage.objects', 'select') then
    raise exception '0025 needs its owner to read storage.objects past row-level security';
  end if;
end;
$guard$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760, array['image/png', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = array['image/png', 'image/jpeg'];

-- The composite key the attachments' note reference needs (0024's notes has its id as the primary key only).
alter table public.notes add constraint notes_id_user_id_key unique (id, user_id);

-- One owner of exactly one kind; the path is the user's folder, the id and the extension.
create table public.attachment_uploads (
  id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trade_id uuid,
  day date,
  note_id uuid,
  path text not null check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg)$'),
  expires_at timestamptz not null,
  primary key (id),
  unique (path),
  foreign key (trade_id, user_id) references public.trades (id, user_id) on delete cascade,
  foreign key (note_id, user_id) references public.notes (id, user_id) on delete cascade,
  check (num_nonnulls(trade_id, day, note_id) = 1),
  check (split_part(path, '/', 1) = user_id::text and split_part(split_part(path, '/', 2), '.', 1) = id::text)
);
create index attachment_uploads_user on public.attachment_uploads (user_id);

create table public.attachments (
  id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trade_id uuid,
  day date,
  note_id uuid,
  path text not null check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg)$'),
  mime text not null check (mime in ('image/png', 'image/jpeg')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  created_at timestamptz not null default now(),
  primary key (id),
  unique (path),
  foreign key (trade_id, user_id) references public.trades (id, user_id) on delete cascade,
  foreign key (note_id, user_id) references public.notes (id, user_id) on delete cascade,
  check (num_nonnulls(trade_id, day, note_id) = 1),
  check (split_part(path, '/', 1) = user_id::text and split_part(split_part(path, '/', 2), '.', 1) = id::text)
);
create index attachments_user on public.attachments (user_id);
create index attachments_trade on public.attachments (trade_id) where trade_id is not null;
create index attachments_day on public.attachments (user_id, day) where day is not null;
create index attachments_note on public.attachments (note_id) where note_id is not null;

alter table public.attachments enable row level security;
alter table public.attachment_uploads enable row level security;
revoke all on table public.attachments, public.attachment_uploads from anon, authenticated;
-- Read by the Storage policies below, which run as the signed-in user.
grant select on table public.attachments, public.attachment_uploads to authenticated;
create policy "Users read their own attachments" on public.attachments for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own reserved uploads" on public.attachment_uploads for select to authenticated using (user_id = (select auth.uid()));

-- Storage: add a file only at a reserved, unexpired path of yours (no overwrite: no update policy);
-- read your own folder; remove a file of yours only once no attachment row points at it.
create policy "Users add reserved attachments in their own folder" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.attachment_uploads u where u.path = name and u.user_id = (select auth.uid()) and u.expires_at > pg_catalog.now())
  );
create policy "Users read their own attachments" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users remove their own unrecorded attachments" on storage.objects for delete to authenticated
  using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.attachments a where a.path = name)
  );

-- What's wrong with an attachment's owner, or null: core attachmentOwnerProblem, same words and order.
create function public.attachment_owner_problem(p jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p is null or pg_catalog.jsonb_typeof(p) is distinct from 'object'
         or (p ->> 'kind') is null or (p ->> 'kind') not in ('trade', 'day', 'note')
         or pg_catalog.jsonb_typeof(p -> 'id') is distinct from 'string'
      then 'A screenshot belongs to a trade, a day or a note.'
    when (p ->> 'kind') = 'day' and (p ->> 'id') !~ '^\d{4}-\d{2}-\d{2}$'
      then 'A screenshot belongs to a trade, a day or a note.'
    when (p ->> 'kind') <> 'day' and (p ->> 'id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then 'A screenshot belongs to a trade, a day or a note.'
  end;
$$;

-- The owner as columns, checked to be the caller's (a trade; a note of yours, not trashed and not a
-- trade's note, whose screenshots belong to the trade; a real day no later than tomorrow). Locks the
-- trade or note against a delete or trash in flight. Raises in core's words.
create function public.attachment_owner(p_me uuid, p_owner jsonb, out o_trade uuid, out o_day date, out o_note uuid)
language plpgsql
set search_path = ''
as $$
declare
  problem text := public.attachment_owner_problem(p_owner);
begin
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  if (p_owner ->> 'kind') = 'trade' then
    o_trade := (p_owner ->> 'id')::uuid;
    perform 1 from public.trades where id = o_trade and user_id = p_me for key share;
    if not found then raise exception 'Bad payload' using errcode = '22023'; end if;
  elsif (p_owner ->> 'kind') = 'note' then
    o_note := (p_owner ->> 'id')::uuid;
    perform 1 from public.notes where id = o_note and user_id = p_me and trashed_at is null and trade_id is null for share;
    if not found then raise exception 'Bad payload' using errcode = '22023'; end if;
  else
    begin
      o_day := (p_owner ->> 'id')::date;
    exception when others then
      raise exception 'A screenshot belongs to a trade, a day or a note.' using errcode = '23514';
    end;
    if o_day::text <> (p_owner ->> 'id') or o_day > (pg_catalog.now() + interval '1 day')::date then
      raise exception 'A screenshot belongs to a trade, a day or a note.' using errcode = '23514';
    end if;
  end if;
end;
$$;

-- Reserve a place for a new file: checks the owner and the caps, counting your pending uploads
-- (each as a full 10 MB) beside your recorded files. Returns the path to upload to, open an hour.
create function public.reserve_attachment(p_id uuid, p_ext text, p_owner jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  o record;
  v_path text;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_ext is null or p_ext not in ('png', 'jpg') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('attachments:' || me::text, 0));
  select * into o from public.attachment_owner(me, p_owner);
  delete from public.attachment_uploads where user_id = me and expires_at <= pg_catalog.now();
  if exists (select 1 from public.attachments where id = p_id) or exists (select 1 from public.attachment_uploads where id = p_id) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if (select count(*) from public.attachments a where a.user_id = me and (a.trade_id = o.o_trade or a.day = o.o_day or a.note_id = o.o_note))
     + (select count(*) from public.attachment_uploads u where u.user_id = me and (u.trade_id = o.o_trade or u.day = o.o_day or u.note_id = o.o_note)) >= 20 then
    raise exception 'This already has 20 screenshots, the most there can be.' using errcode = '23514';
  end if;
  if coalesce((select sum(size_bytes) from public.attachments where user_id = me), 0)
     + 10485760::bigint * ((select count(*) from public.attachment_uploads where user_id = me) + 1) > 943718400 then
    raise exception 'Your screenshots use 900 MB, the most there can be. Delete some first.' using errcode = '23514';
  end if;
  v_path := me::text || '/' || p_id::text || '.' || p_ext;
  insert into public.attachment_uploads (id, user_id, trade_id, day, note_id, path, expires_at)
  values (p_id, me, o.o_trade, o.o_day, o.o_note, v_path, pg_catalog.now() + interval '1 hour');
  return v_path;
end;
$$;

-- Record a file uploaded to its reserved path: the reservation must be yours and for this owner; the
-- stored file uploaded by you, PNG or JPG as named, at most 10 MB; within the caps. The reservation goes.
create function public.register_attachment(p_id uuid, p_ext text, p_owner jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  o record;
  r public.attachment_uploads;
  obj record;
  v_path text;
  v_mime text;
  v_size bigint;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_ext is null or p_ext not in ('png', 'jpg') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('attachments:' || me::text, 0));
  select * into o from public.attachment_owner(me, p_owner);
  v_path := me::text || '/' || p_id::text || '.' || p_ext;
  select * into r from public.attachment_uploads where id = p_id and user_id = me and path = v_path for update;
  if not found or r.trade_id is distinct from o.o_trade or r.day is distinct from o.o_day or r.note_id is distinct from o.o_note then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  select ob.owner_id, ob.metadata into obj from storage.objects ob where ob.bucket_id = 'attachments' and ob.name = v_path for share;
  if not found or obj.owner_id is distinct from me::text then
    raise exception 'The screenshot didn''t upload. Try again.' using errcode = '23514';
  end if;
  v_mime := obj.metadata ->> 'mimetype';
  v_size := coalesce((obj.metadata ->> 'size')::bigint, 0);
  if v_mime is distinct from (case p_ext when 'png' then 'image/png' else 'image/jpeg' end) then
    raise exception 'A screenshot is a PNG or JPG image.' using errcode = '23514';
  end if;
  if v_size < 1 or v_size > 10485760 then
    raise exception 'A screenshot is at most 10 MB.' using errcode = '23514';
  end if;
  if (select count(*) from public.attachments a
      where a.user_id = me and (a.trade_id = o.o_trade or a.day = o.o_day or a.note_id = o.o_note)) >= 20 then
    raise exception 'This already has 20 screenshots, the most there can be.' using errcode = '23514';
  end if;
  if coalesce((select sum(size_bytes) from public.attachments where user_id = me), 0) + v_size > 943718400 then
    raise exception 'Your screenshots use 900 MB, the most there can be. Delete some first.' using errcode = '23514';
  end if;
  insert into public.attachments (id, user_id, trade_id, day, note_id, path, mime, size_bytes)
  values (p_id, me, o.o_trade, o.o_day, o.o_note, v_path, v_mime, v_size::integer);
  delete from public.attachment_uploads where id = p_id;
end;
$$;

-- Delete your attachment's row; returns its path, for the app to remove the file from Storage.
create function public.delete_attachment(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_path text;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('attachments:' || me::text, 0));
  delete from public.attachments where id = p_id and user_id = me returning path into v_path;
  if v_path is null then
    raise exception 'Gone' using errcode = 'P0002';
  end if;
  return v_path;
end;
$$;

-- 0024's delete_note and empty_note_trash, now returning the deleted notes' screenshot paths, read
-- and deleted in one transaction under both locks, for the app to remove exactly those files.
drop function public.delete_note(uuid, integer);
create function public.delete_note(p_id uuid, p_rev integer)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.notes;
  paths text[];
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_rev is null or p_rev < 1 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('attachments:' || me::text, 0));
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
  select coalesce(pg_catalog.array_agg(path), '{}') into paths from public.attachments where user_id = me and note_id = p_id;
  delete from public.notes where id = p_id and user_id = me;
  return paths;
end;
$$;

drop function public.empty_note_trash();
create function public.empty_note_trash()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  n integer;
  paths text[];
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('notebook:' || me::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('attachments:' || me::text, 0));
  select coalesce(pg_catalog.array_agg(a.path), '{}') into paths
  from public.attachments a join public.notes nt on nt.id = a.note_id and nt.user_id = me
  where a.user_id = me and nt.trashed_at is not null;
  delete from public.notes where user_id = me and trashed_at is not null;
  get diagnostics n = row_count;
  return pg_catalog.jsonb_build_object('deleted', n, 'paths', pg_catalog.to_jsonb(paths));
end;
$$;

-- Undo import refuses to delete a trade with screenshots while its user exists (as 0024 for notes):
-- the rows would go, and the files with them out of reach. Removing a whole user cascades past it.
create function public.trades_attachment_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.attachments a where a.user_id = old.user_id and a.trade_id = old.id for share;
  if found and exists (select 1 from auth.users u where u.id = old.user_id) then
    raise exception 'This import has a trade with screenshots, so it can''t be undone. Delete its screenshots first.' using errcode = '23514';
  end if;
  return old;
end;
$$;
create trigger trades_attachment_guard before delete on public.trades
  for each row execute function public.trades_attachment_guard();

revoke execute on function
  public.attachment_owner_problem(jsonb),
  public.attachment_owner(uuid, jsonb),
  public.trades_attachment_guard()
from public, anon, authenticated;
revoke execute on function
  public.reserve_attachment(uuid, text, jsonb),
  public.register_attachment(uuid, text, jsonb),
  public.delete_attachment(uuid),
  public.delete_note(uuid, integer),
  public.empty_note_trash()
from public, anon;
grant execute on function
  public.reserve_attachment(uuid, text, jsonb),
  public.register_attachment(uuid, text, jsonb),
  public.delete_attachment(uuid),
  public.delete_note(uuid, integer),
  public.empty_note_trash()
to authenticated;
