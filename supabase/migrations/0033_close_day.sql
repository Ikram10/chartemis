-- 0033: Close day becomes a summary (audit P1-3; Ikram, 9 Dec 2026).
--
-- - daily_entries.tomorrow: one line for tomorrow, written on Close and shown on the next day's
--   Prepare. At most 280 characters, no line break. save_daily_entry takes it as an OPTIONAL key:
--   left out, the stored line is kept, so the code before this migration keeps working.
-- - progress_rules: a sixth rule, 'day-closed' (Reflect: you closed the day on Today → Close),
--   added by ensure_progress_rules on first use, on by default. Scored on read in core
--   (progress/progress.ts dayClosed), like the other five; nothing else is stored.
--
-- Both functions keep their signatures, so their grants stay as they were.

-- 1. Columns and checks ------------------------------------------------------------------------------

alter table public.daily_entries
  add column tomorrow text null
  constraint daily_entries_tomorrow_check check (
    tomorrow is null or (char_length(tomorrow) between 1 and 280 and tomorrow !~ '[\r\n\v\f\u2028\u2029\u0085]')
  );

alter table public.progress_rules drop constraint progress_rules_key_check;
alter table public.progress_rules add constraint progress_rules_key_check
  check (key in ('journal-by', 'playbook-match', 'stop-loss-match', 'max-loss-per-trade', 'max-loss-per-day', 'day-closed'));

-- 2. save_daily_entry (0022), plus the optional tomorrow line --------------------------------------

create or replace function public.save_daily_entry(p_day date, p jsonb, p_rev integer)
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
  v_tomorrow text;
  has_tomorrow boolean;
  num text;
  v_rev integer;
  has_plan boolean;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_day is null or p_rev is null or p_rev < 0 or pg_catalog.jsonb_typeof(p) is distinct from 'object'
     or not (p ?& array['plan', 'mood', 'sleep', 'confidence', 'note'])
     or exists (select 1 from pg_catalog.jsonb_object_keys(p) k where k not in ('plan', 'mood', 'sleep', 'confidence', 'note', 'tomorrow'))
     or coalesce(pg_catalog.jsonb_typeof(p -> 'plan'), '') not in ('null', 'string')
     or coalesce(pg_catalog.jsonb_typeof(p -> 'note'), '') not in ('null', 'string')
     or ((p ? 'tomorrow') and pg_catalog.jsonb_typeof(p -> 'tomorrow') not in ('null', 'string')) then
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
  has_tomorrow := p ? 'tomorrow';
  -- A blank line is no line: stored as null.
  v_tomorrow := nullif(pg_catalog.regexp_replace(coalesce(p ->> 'tomorrow', ''), '^[[:space:]\u00a0\ufeff]+|[[:space:]\u00a0\ufeff]+$', '', 'g'), '');
  if v_tomorrow is not null and (pg_catalog.char_length(v_tomorrow) > 280 or v_tomorrow ~ '[\r\n\v\f\u2028\u2029\u0085]') then
    raise exception 'The line for tomorrow is one line of at most 280 characters.' using errcode = '23514';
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
  -- The plan's first-saved time is set once, and only on the day itself (0022, Q72).
  has_plan := coalesce(v_plan, '') ~ '[^[:space:]\u00a0\u200b\u200c\u200d\u2060\ufeff]' and p_day = public.journal_today(me);
  insert into public.daily_entries as d (user_id, day, plan, plan_first_saved_at, plan_saved_at, mood, sleep, confidence, note, tomorrow)
  values (me, p_day, v_plan, case when has_plan then pg_catalog.now() end, case when has_plan then pg_catalog.now() end,
          (p ->> 'mood')::smallint, (p ->> 'sleep')::smallint, (p ->> 'confidence')::smallint, v_note, v_tomorrow)
  on conflict (user_id, day) do update set
    plan = excluded.plan,
    plan_first_saved_at = coalesce(d.plan_first_saved_at, excluded.plan_first_saved_at),
    plan_saved_at = case when d.plan is distinct from excluded.plan and has_plan then pg_catalog.now() else d.plan_saved_at end,
    mood = excluded.mood, sleep = excluded.sleep, confidence = excluded.confidence, note = excluded.note,
    -- Left out of the payload: the stored line stays (code before 0033 never sends it).
    tomorrow = case when has_tomorrow then excluded.tomorrow else d.tomorrow end,
    rev = d.rev + 1, updated_at = pg_catalog.now()
  returning rev into v_rev;
  return v_rev;
end;
$$;

-- 3. ensure_progress_rules (0022), plus Day closed -------------------------------------------------

create or replace function public.ensure_progress_rules()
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
         (me, 'max-loss-per-trade', null), (me, 'max-loss-per-day', null), (me, 'day-closed', null)
  on conflict (user_id, key) do nothing;
end;
$$;
