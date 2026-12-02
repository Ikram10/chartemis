-- 0026: which recaps you have opened (Phase 5D-ii), for the New / Viewed state on Reports → Recaps.
--
-- - Recaps themselves are never stored: they are computed from the trades on read (feature-parity
--   "Recaps"; docs/phases/phase-5.md 5D). Only the fact that you opened one is kept.
-- - A recap is named by its kind and the first day of its period: a weekly recap by its Monday, a
--   monthly recap by the 1st. Only a recap that is due can be marked: a weekly recap from the Monday
--   after its week, a monthly recap from the 1st of the next month, in your time zone (the
--   trading_settings zone, else UTC).
-- - Marking is idempotent: opening a recap again keeps the first viewed time.
-- - A period starts on or after 1 Jan 2000 (finite, db-security 30 Nov): the table can't grow without
--   bound from probes into the far past.
--
-- House style: the table is select-only; the one write is a definer function that checks auth.uid().

create table public.recap_views (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('weekly', 'monthly')),
  period_start date not null,
  viewed_at timestamptz not null default now(),
  primary key (user_id, kind, period_start),
  check (pg_catalog.isfinite(period_start) and period_start >= date '2000-01-01'),
  check (kind <> 'weekly' or extract(isodow from period_start) = 1),
  check (kind <> 'monthly' or extract(day from period_start) = 1)
);

alter table public.recap_views enable row level security;
revoke all on table public.recap_views from anon, authenticated;
grant select on table public.recap_views to authenticated;
create policy "Users read their own recap views" on public.recap_views for select to authenticated using (user_id = (select auth.uid()));

-- Mark a recap as opened. Returns nothing; a second call changes nothing.
create function public.mark_recap_viewed(p_kind text, p_period_start date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  today date;
  due date;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_kind is null or p_period_start is null or p_kind not in ('weekly', 'monthly')
     or not pg_catalog.isfinite(p_period_start) or p_period_start < date '2000-01-01' then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if p_kind = 'weekly' and extract(isodow from p_period_start) <> 1 then
    raise exception 'A weekly recap starts on a Monday.' using errcode = '23514';
  end if;
  if p_kind = 'monthly' and extract(day from p_period_start) <> 1 then
    raise exception 'A monthly recap starts on the 1st.' using errcode = '23514';
  end if;
  today := coalesce(public.journal_today(me), (pg_catalog.now() at time zone 'UTC')::date);
  due := case when p_kind = 'weekly' then p_period_start + 7 else (p_period_start + interval '1 month')::date end;
  if due > today then
    raise exception 'This recap isn''t due yet.' using errcode = '23514';
  end if;
  insert into public.recap_views (user_id, kind, period_start) values (me, p_kind, p_period_start)
  on conflict (user_id, kind, period_start) do nothing;
end;
$$;

revoke execute on function public.mark_recap_viewed(text, date) from public, anon;
grant execute on function public.mark_recap_viewed(text, date) to authenticated;
