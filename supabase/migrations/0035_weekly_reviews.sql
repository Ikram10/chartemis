-- 0035: the weekly review (audit P1-2; Ikram, 9 Dec 2026).
--
-- - One review per Mon–Fri week: three lines (Keep, Stop, Try; each one line of at most 280 characters,
--   blank = none) and ONE rule to watch next week (optional).
-- - The rule to watch must be your own Check or Hard rule, not archived, in an active group of an active
--   model, when the review is saved. Archived later, the review keeps it (its history stays readable);
--   deleted with its model, the review keeps its lines and loses the rule. A review left with no line
--   and no rule that way is read as not reviewed (save_weekly_review never stores an empty one).
-- - A week can be reviewed from its Friday (in your zone): Friday to Sunday the latest is this week,
--   Monday to Thursday last week (core `latestReviewWeek`). An earlier week can be reviewed or edited
--   at any time.
-- - Refusals use the words of the app's `reviewProblems` (lib/review/week.ts).
--
-- House style: the table is select-only; the one write is a definer function that checks auth.uid().

create table public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1 and week_start >= date '2000-01-03' and pg_catalog.isfinite(week_start)),
  keep_line text check (keep_line is null or (char_length(keep_line) between 1 and 280 and keep_line !~ '[\r\n\v\f\u0085\u2028\u2029]')),
  stop_line text check (stop_line is null or (char_length(stop_line) between 1 and 280 and stop_line !~ '[\r\n\v\f\u0085\u2028\u2029]')),
  try_line text check (try_line is null or (char_length(try_line) between 1 and 280 and try_line !~ '[\r\n\v\f\u0085\u2028\u2029]')),
  watch_rule_id uuid,
  rev integer not null default 1 check (rev >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start),
  foreign key (watch_rule_id, user_id) references public.rules (id, user_id) on delete set null (watch_rule_id)
);
create index weekly_reviews_watch_rule_idx on public.weekly_reviews (watch_rule_id);

alter table public.weekly_reviews enable row level security;
revoke all on table public.weekly_reviews from anon, authenticated;
grant select on table public.weekly_reviews to authenticated;
create policy "Users read their own weekly reviews" on public.weekly_reviews for select to authenticated using (user_id = (select auth.uid()));

-- Save the review of the week starting p_week (a Monday): {keep, stop, try, watchRuleId}, exactly these
-- keys (a blank or null line is none; null rule is none). p_rev is 0 for a week not reviewed yet.
-- Returns the new rev.
create function public.save_weekly_review(p_week date, p jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  today date;
  latest date;
  cur public.weekly_reviews;
  v_lines text[] := array[null, null, null]::text[];
  v_rule uuid;
  v_rev integer;
  k text;
  labels text[] := array['Keep', 'Stop', 'Try'];
  keys text[] := array['keep', 'stop', 'try'];
  i integer;
  v text;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_week is null or not pg_catalog.isfinite(p_week) or p_week < date '2000-01-03' or p_rev is null or p_rev < 0
     or pg_catalog.jsonb_typeof(p) is distinct from 'object'
     or not (p ?& array['keep', 'stop', 'try', 'watchRuleId'])
     or exists (select 1 from pg_catalog.jsonb_object_keys(p) x where x not in ('keep', 'stop', 'try', 'watchRuleId'))
     or pg_catalog.jsonb_typeof(p -> 'watchRuleId') not in ('null', 'string') then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  foreach k in array keys loop
    if pg_catalog.jsonb_typeof(p -> k) not in ('null', 'string') then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
  end loop;
  if extract(isodow from p_week) <> 1 then
    raise exception 'A week starts on a Monday.' using errcode = '23514';
  end if;
  today := coalesce(public.journal_today(me), (pg_catalog.now() at time zone 'UTC')::date);
  latest := today - (extract(isodow from today)::integer - 1)
            - case when extract(isodow from today) >= 5 then 0 else 7 end;
  if p_week > latest then
    raise exception 'This week can be reviewed from its Friday.' using errcode = '23514';
  end if;
  for i in 1 .. 3 loop
    -- Trimmed first, as the app does (a blank line is no line: stored as null).
    v := nullif(pg_catalog.regexp_replace(coalesce(p ->> keys[i], ''), '^[[:space:]\u00a0\ufeff]+|[[:space:]\u00a0\ufeff]+$', '', 'g'), '');
    if v ~ '[\r\n\v\f\u0085\u2028\u2029]' then
      raise exception '% is one line.', labels[i] using errcode = '23514';
    end if;
    if pg_catalog.char_length(coalesce(v, '')) > 280 then
      raise exception '% is at most 280 characters.', labels[i] using errcode = '23514';
    end if;
    v_lines[i] := v;
  end loop;
  if pg_catalog.jsonb_typeof(p -> 'watchRuleId') = 'string' then
    if (p ->> 'watchRuleId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    v_rule := (p ->> 'watchRuleId')::uuid;
    if not exists (
      select 1 from public.rules r
      join public.rule_groups g on g.id = r.group_id and g.user_id = me
      join public.models m on m.id = r.model_id and m.user_id = me
      where r.id = v_rule and r.user_id = me and r.kind <> 'info'
        and r.archived_at is null and g.archived_at is null and m.archived_at is null
    ) then
      raise exception 'Pick one of your active rules.' using errcode = '23514';
    end if;
  end if;
  if v_lines[1] is null and v_lines[2] is null and v_lines[3] is null and v_rule is null then
    raise exception 'Write a line or pick a rule to save the review.' using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('weekly_review:' || me::text, 0));
  select * into cur from public.weekly_reviews where user_id = me and week_start = p_week for update;
  if coalesce(cur.rev, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  insert into public.weekly_reviews as w (user_id, week_start, keep_line, stop_line, try_line, watch_rule_id)
  values (me, p_week, v_lines[1], v_lines[2], v_lines[3], v_rule)
  on conflict (user_id, week_start) do update set
    keep_line = excluded.keep_line, stop_line = excluded.stop_line, try_line = excluded.try_line,
    watch_rule_id = excluded.watch_rule_id, rev = w.rev + 1, updated_at = pg_catalog.now()
  returning rev into v_rev;
  return v_rev;
end;
$$;

revoke execute on function public.save_weekly_review(date, jsonb, integer) from public, anon;
grant execute on function public.save_weekly_review(date, jsonb, integer) to authenticated;
