-- 0038 grading drafts on the server (Q137 reopened by the Codex trader review, Ikram 12 Dec 2026).
-- A grade started on one device can be finished on another. One draft per trade, with a rev so two
-- devices never overwrite each other silently: a save names the rev it was based on, and a stale one is
-- refused (the app then asks which draft to keep). The draft is the app's working state, kept as JSON
-- and checked by the app when read; a saved grade (save_review) removes it. Select only for its owner;
-- writes go through save_grading_draft and delete_grading_draft.

-- Revs come from one sequence, so a draft deleted (saved or discarded) and started again never reuses a
-- rev another device still holds: a stale device can't match a newer draft and overwrite it.
create sequence public.grading_draft_rev as bigint;
revoke all on sequence public.grading_draft_rev from public, anon, authenticated;

create table public.grading_drafts (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trade_id uuid not null,
  body jsonb not null check (pg_catalog.jsonb_typeof(body) = 'object' and pg_catalog.octet_length(body::text) <= 65536),
  rev bigint not null default pg_catalog.nextval('public.grading_draft_rev') check (rev >= 1),
  updated_at timestamptz not null default now(),
  primary key (user_id, trade_id),
  foreign key (trade_id, user_id) references public.trades (id, user_id) on delete cascade
);
create index grading_drafts_trade_idx on public.grading_drafts (trade_id);

alter table public.grading_drafts enable row level security;
revoke all on table public.grading_drafts from anon, authenticated;
grant select on table public.grading_drafts to authenticated;
create policy "Users read their own grading drafts" on public.grading_drafts for select to authenticated using (user_id = (select auth.uid()));

-- Save the draft of one of your trades. p_rev is the rev it was based on, 0 for a new draft.
-- Returns the new rev (from the sequence); a stale rev is refused with 40001 ("Changed elsewhere").
create function public.save_grading_draft(p_trade uuid, p_body jsonb, p_rev bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur bigint;
  v_rev bigint;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_trade is null or p_rev is null or p_rev < 0
     or pg_catalog.jsonb_typeof(p_body) is distinct from 'object'
     or pg_catalog.octet_length(p_body::text) > 65536 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('grading_draft:' || me::text || ':' || p_trade::text, 0));
  -- A taken trade of yours, not removed (held, so it can't be archived while this saves).
  perform 1 from public.trades t where t.id = p_trade and t.user_id = me and t.archived_at is null and t.trade_type = 'live' for share;
  if not found then
    raise exception 'Trade not found' using errcode = 'P0002';
  end if;
  select d.rev into cur from public.grading_drafts d where d.user_id = me and d.trade_id = p_trade for update;
  if coalesce(cur, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  insert into public.grading_drafts as d (user_id, trade_id, body)
  values (me, p_trade, p_body)
  on conflict (user_id, trade_id) do update set body = excluded.body, rev = pg_catalog.nextval('public.grading_draft_rev'), updated_at = pg_catalog.now()
  returning d.rev into v_rev;
  return v_rev;
end;
$$;

revoke execute on function public.save_grading_draft(uuid, jsonb, bigint) from public, anon;
grant execute on function public.save_grading_draft(uuid, jsonb, bigint) to authenticated;

-- Throw away the draft of one of your trades (Discard draft), on the rev this device last synced: a newer
-- draft from another device is kept. Nothing to delete is not an error.
create function public.delete_grading_draft(p_trade uuid, p_rev bigint)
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
  if p_trade is null or p_rev is null then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  delete from public.grading_drafts d where d.user_id = me and d.trade_id = p_trade and d.rev = p_rev;
end;
$$;

revoke execute on function public.delete_grading_draft(uuid, bigint) from public, anon;
grant execute on function public.delete_grading_draft(uuid, bigint) to authenticated;

-- A saved grade ends its draft, on every device.
create function public.grading_draft_done()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.grading_drafts d where d.user_id = new.user_id and d.trade_id = new.trade_id;
  return null;
end;
$$;

revoke execute on function public.grading_draft_done() from public, anon, authenticated;

create trigger trade_reviews_draft_done
after insert or update on public.trade_reviews
for each row execute function public.grading_draft_done();
