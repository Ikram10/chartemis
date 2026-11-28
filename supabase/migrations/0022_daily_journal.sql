-- 0022: the day journal and the Progress Tracker's rules (Phase 4D-i).
--
-- - daily_entries: one per user per trading day, across all accounts (Ikram, 27 Nov): the plan
--   (the memo), when it was FIRST saved (Q72: set once, never overwritten, guarded by a trigger),
--   mood, sleep and confidence (1-10), the day note, and when the day was closed.
-- - progress_rules: the five master-plan rules per user, each on or off, Journal by with its time.
--   Results are never stored: core works each day out from the journal, the trades and their grades
--   on read (Ikram, 27 Nov), so an import or a re-grade can't leave a stale result.
-- - A day is a date in your time zone (trading_settings.time_zone): no saving a day in the future,
--   or more than 31 days back (a typo guard). A closed day is read only until it is reopened, and
--   only today can be reopened (a past day's results stay as decided, Q72).
-- - The plan's first-saved time is stamped only on the day itself (your today): a plan written later
--   for a past day is kept as text but never counts for Journal by (db-security, 27 Nov).
--
-- House style: tables are select-only; every write is a definer function that checks auth.uid(),
-- takes the user's advisory lock and checks the row's rev (40001 when it changed elsewhere).

create table public.daily_entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  plan text check (plan is null or char_length(plan) <= 20000),
  plan_first_saved_at timestamptz,
  plan_saved_at timestamptz,
  mood smallint check (mood is null or mood between 1 and 10),
  sleep smallint check (sleep is null or sleep between 1 and 10),
  confidence smallint check (confidence is null or confidence between 1 and 10),
  note text check (note is null or char_length(note) <= 20000),
  closed_at timestamptz,
  rev integer not null default 1 check (rev >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, day),
  check (plan_first_saved_at is null or plan_saved_at is not null),
  check (plan_first_saved_at is null or plan_first_saved_at <= plan_saved_at)
);

create table public.progress_rules (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key in ('journal-by', 'playbook-match', 'stop-loss-match', 'max-loss-per-trade', 'max-loss-per-day')),
  enabled boolean not null default true,
  -- Journal by's time, "HH:MM" in your zone; the other rules have none.
  limit_time text check (limit_time is null or limit_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  rev integer not null default 1 check (rev >= 1),
  updated_at timestamptz not null default now(),
  primary key (user_id, key),
  check ((key = 'journal-by') = (limit_time is not null))
);

alter table public.daily_entries enable row level security;
alter table public.progress_rules enable row level security;
revoke all on table public.daily_entries, public.progress_rules from anon, authenticated;
grant select on table public.daily_entries, public.progress_rules to authenticated;
create policy "Users read their own day entries" on public.daily_entries for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own progress rules" on public.progress_rules for select to authenticated using (user_id = (select auth.uid()));

-- Q72: the plan's first-saved time is set once and never moves (nor is it cleared).
create function public.daily_entries_first_saved_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.plan_first_saved_at is not null and new.plan_first_saved_at is distinct from old.plan_first_saved_at then
    raise exception 'The plan''s first-saved time never changes.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger daily_entries_first_saved_guard before update on public.daily_entries
  for each row execute function public.daily_entries_first_saved_guard();

-- The caller's day check: settings saved (for the zone), and the day not in the future nor over 31 days back.
create function public.journal_day_problem(p_me uuid, p_day date)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  tz text;
  today date;
begin
  select time_zone into tz from public.trading_settings where user_id = p_me;
  if tz is null then
    return 'Set your time zone first (Settings → Sessions & windows).';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then
    return 'Set your time zone again (Settings → Sessions & windows).';
  end if;
  today := (pg_catalog.now() at time zone tz)::date;
  if p_day is null or p_day > today then
    return 'That day hasn''t started yet.';
  end if;
  if p_day < today - 31 then
    return 'Only the last 31 days can be changed.';
  end if;
  return null;
end;
$$;

-- Today in the caller's zone (journal_day_problem has checked the zone first).
create function public.journal_today(p_me uuid)
returns date
language sql
stable
set search_path = ''
as $$
  select (pg_catalog.now() at time zone s.time_zone)::date from public.trading_settings s where s.user_id = p_me;
$$;

-- Save a day's journal: {plan, mood, sleep, confidence, note}, exactly these keys (null clears).
-- The plan's first-saved time is set on its first non-blank save (Q72). A closed day is refused.
-- p_rev is 0 for a day not saved yet. Returns the new rev.
create function public.save_daily_entry(p_day date, p jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.daily_entries;
  problem text;
  v_plan text;
  v_note text;
  num text;
  v_rev integer;
  has_plan boolean;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_day is null or p_rev is null or p_rev < 0 or pg_catalog.jsonb_typeof(p) is distinct from 'object'
     or not (p ?& array['plan', 'mood', 'sleep', 'confidence', 'note'])
     or exists (select 1 from pg_catalog.jsonb_object_keys(p) k where k not in ('plan', 'mood', 'sleep', 'confidence', 'note'))
     or coalesce(pg_catalog.jsonb_typeof(p -> 'plan'), '') not in ('null', 'string')
     or coalesce(pg_catalog.jsonb_typeof(p -> 'note'), '') not in ('null', 'string') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  foreach num in array array['mood', 'sleep', 'confidence'] loop
    if pg_catalog.jsonb_typeof(p -> num) = 'null' then continue; end if;
    if pg_catalog.jsonb_typeof(p -> num) is distinct from 'number' or (p ->> num) !~ '^([1-9]|10)$' then
      raise exception 'Mood, sleep and confidence are whole numbers from 1 to 10.' using errcode = '23514';
    end if;
  end loop;
  v_plan := p ->> 'plan';
  v_note := p ->> 'note';
  if pg_catalog.char_length(coalesce(v_plan, '')) > 20000 or pg_catalog.char_length(coalesce(v_note, '')) > 20000 then
    raise exception 'A plan or note is at most 20,000 characters.' using errcode = '23514';
  end if;
  problem := public.journal_day_problem(me, p_day);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('journal:' || me::text, 0));
  select * into cur from public.daily_entries where user_id = me and day = p_day for update;
  if coalesce(cur.rev, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if cur.closed_at is not null then
    raise exception 'This day is closed. Reopen it to change it.' using errcode = '23514';
  end if;
  -- A plan counts once it has a visible character (spaces, line breaks, no-break and zero-width
  -- spaces don't), and only on the day itself: a past day's plan never counts for Journal by.
  has_plan := coalesce(v_plan, '') ~ '[^[:space:]\u00a0\u200b\u200c\u200d\u2060\ufeff]' and p_day = public.journal_today(me);
  insert into public.daily_entries as d (user_id, day, plan, plan_first_saved_at, plan_saved_at, mood, sleep, confidence, note)
  values (me, p_day, v_plan, case when has_plan then pg_catalog.now() end, case when has_plan then pg_catalog.now() end,
          (p ->> 'mood')::smallint, (p ->> 'sleep')::smallint, (p ->> 'confidence')::smallint, v_note)
  on conflict (user_id, day) do update set
    plan = excluded.plan,
    -- Set once, on the first non-blank plan; never moved or cleared (Q72).
    plan_first_saved_at = coalesce(d.plan_first_saved_at, excluded.plan_first_saved_at),
    plan_saved_at = case when d.plan is distinct from excluded.plan and has_plan then pg_catalog.now() else d.plan_saved_at end,
    mood = excluded.mood, sleep = excluded.sleep, confidence = excluded.confidence, note = excluded.note,
    rev = d.rev + 1, updated_at = pg_catalog.now()
  returning rev into v_rev;
  return v_rev;
end;
$$;

-- Close a day, or reopen it. A day with no entry yet gets one (closing a no-trade day with no plan).
create function public.set_day_closed(p_day date, p_closed boolean, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.daily_entries;
  problem text;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_day is null or p_rev is null or p_rev < 0 or p_closed is null then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  problem := public.journal_day_problem(me, p_day);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('journal:' || me::text, 0));
  select * into cur from public.daily_entries where user_id = me and day = p_day for update;
  if coalesce(cur.rev, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if not p_closed and p_day <> public.journal_today(me) then
    raise exception 'Only today can be reopened: a past day keeps its results.' using errcode = '23514';
  end if;
  -- Already as asked: nothing changes (no new rev, so another tab doesn't conflict).
  if (cur.closed_at is not null) = p_closed and (p_closed or cur.user_id is not null) then
    return p_rev;
  end if;
  insert into public.daily_entries as d (user_id, day, closed_at)
  values (me, p_day, case when p_closed then pg_catalog.now() end)
  on conflict (user_id, day) do update set
    closed_at = case when p_closed then coalesce(d.closed_at, pg_catalog.now()) end,
    rev = d.rev + 1, updated_at = pg_catalog.now()
  returning rev into v_rev;
  return v_rev;
end;
$$;

-- The five rules, added once per user (Q14 pattern: idempotent, no trigger on auth.users).
create function public.ensure_progress_rules()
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
  insert into public.progress_rules (user_id, key, limit_time)
  values (me, 'journal-by', '07:00'), (me, 'playbook-match', null), (me, 'stop-loss-match', null),
         (me, 'max-loss-per-trade', null), (me, 'max-loss-per-day', null)
  on conflict (user_id, key) do nothing;
end;
$$;

-- Turn one rule on or off, and set Journal by's time. Returns the rule's new rev.
create function public.save_progress_rule(p_key text, p_enabled boolean, p_limit_time text, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur public.progress_rules;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_rev is null or p_rev < 1 or p_enabled is null then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if (p_key = 'journal-by') <> (p_limit_time is not null) or (p_limit_time is not null and p_limit_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then
    raise exception 'Journal by needs a time as HH:MM; the other rules take none.' using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('progress:' || me::text, 0));
  select * into cur from public.progress_rules where user_id = me and key = p_key for update;
  if not found then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if cur.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  update public.progress_rules set enabled = p_enabled, limit_time = p_limit_time, rev = rev + 1, updated_at = pg_catalog.now()
  where user_id = me and key = p_key
  returning rev into v_rev;
  return v_rev;
end;
$$;

revoke execute on function
  public.daily_entries_first_saved_guard(),
  public.journal_day_problem(uuid, date),
  public.journal_today(uuid)
from public, anon, authenticated;
revoke execute on function
  public.save_daily_entry(date, jsonb, integer),
  public.set_day_closed(date, boolean, integer),
  public.ensure_progress_rules(),
  public.save_progress_rule(text, boolean, text, integer)
from public, anon;
grant execute on function
  public.save_daily_entry(date, jsonb, integer),
  public.set_day_closed(date, boolean, integer),
  public.ensure_progress_rules(),
  public.save_progress_rule(text, boolean, text, integer)
to authenticated;
