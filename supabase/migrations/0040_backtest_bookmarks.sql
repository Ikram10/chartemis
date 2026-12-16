-- 0040: a backtest session's replay bookmark (N06, #181; decisions R1–R5 A, Ikram 15 Dec 2026).
-- Where you stopped the replay, so the next sitting, on any device, starts there. One per session (R5).
-- Skipped setups are notes on the bookmark, never missed trades, so they never reach Stats or Compare (R2).
-- The bookmark is kept apart from backtest_sessions: a save never bumps the session's rev, so it never
-- collides with Edit session. Select only for its owner; writes go through save_session_bookmark, which
-- refuses what core bookmarkProblems refuses (packages/core/src/backtest/bookmark.ts), in its words.

create table public.backtest_bookmarks (
  session_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body jsonb not null check (pg_catalog.jsonb_typeof(body) = 'object' and pg_catalog.octet_length(body::text) <= 16384),
  rev integer not null default 1 check (rev >= 1),
  updated_at timestamptz not null default now(),
  primary key (session_id),
  foreign key (session_id, user_id) references public.backtest_sessions (id, user_id) on delete cascade
);
create index backtest_bookmarks_user_idx on public.backtest_bookmarks (user_id);

alter table public.backtest_bookmarks enable row level security;
revoke all on table public.backtest_bookmarks from anon, authenticated;
grant select on table public.backtest_bookmarks to authenticated;
create policy "Users read their own bookmarks" on public.backtest_bookmarks for select to authenticated using (user_id = (select auth.uid()));

-- A market wall time "YYYY-MM-DDTHH:MM" in a zone: null when it reads, 'skipped' when the clock skipped
-- it (a DST change), 'malformed' otherwise (core parseWallTime). Internal: nobody else may call it.
create function public.bookmark_wall_problem(p_at text, p_zone text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  wall timestamp;
begin
  if p_at is null or p_at !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' then
    return 'malformed';
  end if;
  begin
    -- A plain timestamp, so the session's TimeZone setting never plays a part.
    wall := p_at::timestamp;
  exception when others then
    return 'malformed';
  end;
  -- The wall time must read back as typed.
  if pg_catalog.to_char(wall, 'YYYY-MM-DD"T"HH24:MI') <> p_at then
    return 'malformed';
  end if;
  -- A wall time the clock skipped doesn't come back from the zone unchanged.
  if ((wall at time zone p_zone) at time zone p_zone) <> wall then
    return 'skipped';
  end if;
  return null;
end;
$$;

revoke execute on function public.bookmark_wall_problem(text, text) from public, anon, authenticated;

-- One line of 1..max characters (core LINE_BREAK).
create function public.bookmark_line_ok(p jsonb, p_max integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_typeof(p) = 'string'
     and pg_catalog.char_length(p #>> '{}') between 1 and p_max
     and (p #>> '{}') !~ '[\r\n\v\f\u0085  ]';
$$;

revoke execute on function public.bookmark_line_ok(jsonb, integer) from public, anon, authenticated;

-- Save the replay bookmark of one of your sessions. p_rev is the rev it was based on, 0 for a first one.
-- Returns the new rev; a stale rev is refused with 40001 ("Changed elsewhere").
create function public.save_session_bookmark(p_session uuid, p_rev integer, p_body jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  keys constant text[] := array['at', 'zone', 'symbol', 'timeframe', 'chartUrl', 'skipped', 'next', 'openTrade'];
  v_archived timestamptz;
  cur integer;
  v_rev integer;
  zone_ok boolean;
  wall text;
  item jsonb;
  ot jsonb;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  -- The shape: exactly these keys, each of its type (the app checks with core first, so this is a guard).
  if p_session is null or p_rev is null or p_rev < 0
     or pg_catalog.jsonb_typeof(p_body) is distinct from 'object'
     or pg_catalog.octet_length(p_body::text) > 65536
     or exists (select 1 from pg_catalog.jsonb_object_keys(p_body) k where k <> all (keys))
     or exists (select 1 from pg_catalog.unnest(keys) k where not (p_body ? k))
     or pg_catalog.jsonb_typeof(p_body -> 'at') <> 'string'
     or pg_catalog.jsonb_typeof(p_body -> 'zone') <> 'string'
     or pg_catalog.jsonb_typeof(p_body -> 'symbol') <> 'string'
     or pg_catalog.jsonb_typeof(p_body -> 'timeframe') not in ('null', 'string')
     or pg_catalog.jsonb_typeof(p_body -> 'chartUrl') not in ('null', 'string')
     or pg_catalog.jsonb_typeof(p_body -> 'skipped') <> 'array'
     or pg_catalog.jsonb_typeof(p_body -> 'next') not in ('null', 'string')
     or pg_catalog.jsonb_typeof(p_body -> 'openTrade') not in ('null', 'object') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  for item in select * from pg_catalog.jsonb_array_elements(p_body -> 'skipped') loop
    if pg_catalog.jsonb_typeof(item) <> 'object'
       or exists (select 1 from pg_catalog.jsonb_object_keys(item) k where k not in ('at', 'note'))
       or pg_catalog.jsonb_typeof(item -> 'at') is distinct from 'string'
       or pg_catalog.jsonb_typeof(item -> 'note') is distinct from 'string' then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
  end loop;
  ot := p_body -> 'openTrade';
  if pg_catalog.jsonb_typeof(ot) = 'object'
     and (exists (select 1 from pg_catalog.jsonb_object_keys(ot) k where k not in ('direction', 'entry', 'plan'))
          or (ot ->> 'direction') is null or (ot ->> 'direction') not in ('long', 'short')
          or pg_catalog.jsonb_typeof(ot -> 'entry') is distinct from 'number'
          or pg_catalog.jsonb_typeof(ot -> 'plan') is distinct from 'string') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;

  -- Your session, held so it can't be archived while this saves.
  select s.archived_at into v_archived from public.backtest_sessions s where s.id = p_session and s.user_id = me for share;
  if not found then
    raise exception 'Session not found' using errcode = 'P0002';
  end if;
  if v_archived is not null then
    raise exception 'This session is archived. Restore it to change it.' using errcode = '23514';
  end if;

  -- Each problem in core's words (BOOKMARK_PROBLEMS), in its field order.
  zone_ok := pg_catalog.char_length(p_body ->> 'zone') between 1 and 64
             and exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_body ->> 'zone');
  wall := case when zone_ok then public.bookmark_wall_problem(p_body ->> 'at', p_body ->> 'zone')
               when (p_body ->> 'at') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' then null else 'malformed' end;
  if wall = 'skipped' then
    raise exception 'That time falls in the hour skipped by a clock change. Pick another minute.' using errcode = '23514';
  elsif wall is not null then
    raise exception 'Give the market date and time you stopped at.' using errcode = '23514';
  end if;
  if not zone_ok then
    raise exception 'The bookmark''s time zone isn''t one we know.' using errcode = '23514';
  end if;
  -- One of your active instruments (the workbench offers those).
  if not exists (select 1 from public.instruments i where i.user_id = me and i.archived_at is null and i.symbol = p_body ->> 'symbol') then
    raise exception 'Pick one of this session''s instruments.' using errcode = '23514';
  end if;
  if pg_catalog.jsonb_typeof(p_body -> 'timeframe') = 'string' and (p_body ->> 'timeframe') !~ '^[A-Za-z0-9]{1,8}$' then
    raise exception 'A timeframe is up to 8 letters or digits, such as M5 or H1.' using errcode = '23514';
  end if;
  -- https only, a host of letters, digits, dots and hyphens (no user:password@), an optional port, then a path.
  if pg_catalog.jsonb_typeof(p_body -> 'chartUrl') = 'string'
     and not (pg_catalog.char_length(p_body ->> 'chartUrl') <= 500
              and (p_body ->> 'chartUrl') !~ '\s'
              and (p_body ->> 'chartUrl') ~* '^https://[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:[0-9]{1,5})?([/?#]\S*)?$') then
    raise exception 'A chart link must start with https:// and be a full web address.' using errcode = '23514';
  end if;
  if pg_catalog.jsonb_array_length(p_body -> 'skipped') > 10 then
    raise exception 'Up to 10 skipped setups.' using errcode = '23514';
  end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_body -> 'skipped') e
             where not zone_ok or public.bookmark_wall_problem(e ->> 'at', p_body ->> 'zone') is not null) then
    raise exception 'Give each skipped setup a time (HH:MM).' using errcode = '23514';
  end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_body -> 'skipped') e where not public.bookmark_line_ok(e -> 'note', 140)) then
    raise exception 'Describe each skipped setup in one line of up to 140 characters.' using errcode = '23514';
  end if;
  if pg_catalog.jsonb_typeof(p_body -> 'next') = 'string' and not public.bookmark_line_ok(p_body -> 'next', 280) then
    raise exception 'Next focus is one line of up to 280 characters.' using errcode = '23514';
  end if;
  if pg_catalog.jsonb_typeof(ot) = 'object' then
    if (ot ->> 'entry')::numeric <= 0 then
      raise exception 'Give the open trade''s entry as a price above 0.' using errcode = '23514';
    end if;
    if not public.bookmark_line_ok(ot -> 'plan', 280) then
      raise exception 'The open trade''s plan is one line of up to 280 characters.' using errcode = '23514';
    end if;
  end if;
  if pg_catalog.octet_length(p_body::text) > 16384 then
    raise exception 'This bookmark is too long to save. Shorten the notes.' using errcode = '23514';
  end if;

  -- The rev: a stale one is refused, and two first saves never both land.
  select b.rev into cur from public.backtest_bookmarks b where b.session_id = p_session for update;
  if coalesce(cur, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if cur is null then
    insert into public.backtest_bookmarks (session_id, user_id, body) values (p_session, me, p_body)
    on conflict (session_id) do nothing
    returning rev into v_rev;
    if v_rev is null then
      raise exception 'Changed elsewhere' using errcode = '40001';
    end if;
  else
    update public.backtest_bookmarks b set body = p_body, rev = b.rev + 1, updated_at = pg_catalog.now()
    where b.session_id = p_session
    returning b.rev into v_rev;
  end if;
  return v_rev;
end;
$$;

revoke execute on function public.save_session_bookmark(uuid, integer, jsonb) from public, anon;
grant execute on function public.save_session_bookmark(uuid, integer, jsonb) to authenticated;
