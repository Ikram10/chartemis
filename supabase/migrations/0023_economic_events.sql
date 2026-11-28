-- 0023: the economic calendar (Phase 4D-ii).
--
-- - economic_events: release times from the official schedules (BLS, BEA, Census, the Fed Board,
--   the Bank of Canada, the ECB, Statistics Canada), shared by everyone. It is the second table
--   without user_id (CLAUDE.md non-negotiable 4): signed-in users read it, anon gets nothing, and only
--   the daily job writes it.
-- - The job connects as calendar_writer, a role that holds no table privileges: it can only run
--   replace_economic_events, which swaps one source's future events for the newly fetched list.
--   Past events are kept as history (for a day's Progress and the trade page later). The role is
--   created NOLOGIN here, with tight limits; turning on its login and password is a manual step on
--   each project (docs/phases/phase-4.md, 4D-ii, "calendar_writer login"), so no password is ever in
--   the repo.
-- - A fetch that parses to nothing is refused, so a source changing format never empties its rows.

create table public.economic_events (
  id bigint generated always as identity primary key,
  source text not null check (source in ('bls', 'bea', 'census', 'fed', 'boc', 'ecb', 'statcan')),
  source_id text not null check (char_length(source_id) between 1 and 500),
  -- One line, no control characters (as 0015 refuses line breaks everywhere).
  title text not null check (char_length(title) between 1 and 500 and title !~ ('[[:cntrl:]' || chr(133) || chr(8232) || chr(8233) || ']')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  at timestamptz not null,
  -- 'usual': the source gives only the date, and the time is the institution's standing time.
  time_basis text not null check (time_basis in ('published', 'usual')),
  fetched_at timestamptz not null default now(),
  unique (source, source_id, at)
);

create index economic_events_at_idx on public.economic_events (at);

alter table public.economic_events enable row level security;
revoke all on table public.economic_events from public, anon, authenticated;
grant select on table public.economic_events to authenticated;
revoke all on sequence public.economic_events_id_seq from public, anon, authenticated;
create policy "Signed-in users read the economic calendar" on public.economic_events for select to authenticated using (true);

-- Supabase's migration owner isn't a superuser, so it can't name SUPERUSER in CREATE or ALTER ROLE;
-- a new role is never a superuser by default, and a role that already exists with superuser,
-- replication or bypassrls stops the migration (a leaked URL must be able to do little).
do $roles$
begin
  if not exists (select 1 from pg_roles where rolname = 'calendar_writer') then
    create role calendar_writer nologin noinherit nocreatedb nocreaterole noreplication nobypassrls connection limit 3;
  elsif exists (
    select 1 from pg_roles
    where rolname = 'calendar_writer' and (rolsuper or rolreplication or rolbypassrls)
  ) then
    raise exception 'calendar_writer already exists with superuser, replication or bypassrls; remove those first';
  end if;
end;
$roles$;
alter role calendar_writer nocreatedb nocreaterole noinherit connection limit 3;
alter role calendar_writer set statement_timeout = '30s';
alter role calendar_writer set idle_in_transaction_session_timeout = '30s';
alter role calendar_writer set lock_timeout = '10s';
-- So the migration owner can run the staging checks as this role (SET ROLE needs membership on Supabase).
grant calendar_writer to postgres;
grant usage on schema public to calendar_writer;
revoke all on table public.economic_events from calendar_writer;

-- Replace one source's events from the earliest time sent (or now, if later) with p_events, so a
-- release the job resends with a corrected time never stays twice; older history is kept. Every
-- time must lie within 40 days back and 2 years ahead, and at least one must be upcoming. Returns
-- the number of events now stored for the source from now on.
-- p_events: [{ "source_id", "title", "currency", "at" (ISO timestamp), "time_basis" }], 1–5000 items.
create function public.replace_economic_events(p_source text, p_events jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  e jsonb;
  stamp timestamptz := now();
  at_value timestamptz;
  from_at timestamptz;
  upcoming boolean := false;
  n integer;
begin
  if p_source is null or p_source not in ('bls', 'bea', 'census', 'fed', 'boc', 'ecb', 'statcan') then
    raise exception 'Unknown calendar source.' using errcode = '22023';
  end if;
  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    raise exception 'Events must be a list.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_events) = 0 then
    raise exception 'No events: the source may have changed format, so its rows are kept.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_events) > 5000 then
    raise exception 'Too many events in one call.' using errcode = '22023';
  end if;
  for e in select value from jsonb_array_elements(p_events) loop
    if jsonb_typeof(e) <> 'object'
      or jsonb_typeof(e -> 'source_id') is distinct from 'string'
      or jsonb_typeof(e -> 'title') is distinct from 'string'
      or jsonb_typeof(e -> 'currency') is distinct from 'string'
      or jsonb_typeof(e -> 'at') is distinct from 'string'
      or jsonb_typeof(e -> 'time_basis') is distinct from 'string'
      or (e ->> 'at') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$' then
      raise exception 'Each event needs source_id, title, currency, an ISO time and time_basis.' using errcode = '22023';
    end if;
    begin
      at_value := (e ->> 'at')::timestamptz;
    exception when others then
      raise exception 'Each event needs source_id, title, currency, an ISO time and time_basis.' using errcode = '22023';
    end;
    if at_value < stamp - interval '40 days' or at_value > stamp + interval '2 years' then
      raise exception 'Each event must be within 40 days back and 2 years ahead.' using errcode = '22023';
    end if;
    upcoming := upcoming or at_value >= stamp;
    from_at := least(coalesce(from_at, at_value), at_value);
  end loop;
  if not upcoming then
    raise exception 'No upcoming events: the source may have changed format, so its rows are kept.' using errcode = '22023';
  end if;
  from_at := least(from_at, stamp);

  perform pg_advisory_xact_lock(hashtext('economic_events:' || p_source));
  delete from public.economic_events where source = p_source and at >= from_at;
  insert into public.economic_events (source, source_id, title, currency, at, time_basis, fetched_at)
  select p_source, x ->> 'source_id', x ->> 'title', x ->> 'currency', (x ->> 'at')::timestamptz, x ->> 'time_basis', stamp
  from jsonb_array_elements(p_events) as t(x)
  on conflict (source, source_id, at) do nothing;
  -- History older than about 13 months is not needed (Progress reads 13 weeks).
  delete from public.economic_events where source = p_source and at < stamp - interval '400 days';

  select count(*) into n from public.economic_events where source = p_source and at >= stamp;
  return n;
end;
$$;

revoke all on function public.replace_economic_events(text, jsonb) from public, anon, authenticated;
grant execute on function public.replace_economic_events(text, jsonb) to calendar_writer;
