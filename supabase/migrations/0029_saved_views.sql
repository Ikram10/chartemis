-- 0029: saved views (V1.1 P1-11, v1-trader-review F6).
--
-- - A view is a name for a set of filters and a date range on one screen: the Dashboard, Trades or
--   Reports. The filters live in the URL (5A), so a view stores that query string and nothing else;
--   opening it is following a link. Nothing in it is trusted: the screen parses the query as it
--   parses any URL.
-- - At most 50 views per screen, names unique per screen (case ignored), 1 to 60 characters on one line,
--   the query at most 2,000 characters with no line breaks.
--
-- House style: the table is select-only; the writes are definer functions that check auth.uid().

create table public.saved_views (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  screen text not null check (screen in ('dashboard', 'trades', 'reports')),
  name text not null check (char_length(btrim(name)) between 1 and 60 and name !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  query text not null check (char_length(query) <= 2000 and query !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  created_at timestamptz not null default now()
);
create unique index saved_views_name_idx on public.saved_views (user_id, screen, lower(btrim(name)));

alter table public.saved_views enable row level security;
revoke all on table public.saved_views from anon, authenticated;
grant select on table public.saved_views to authenticated;
create policy "Users read their own saved views" on public.saved_views for select to authenticated using (user_id = (select auth.uid()));

-- Save a view, or replace the query of the one with the same name on that screen. Returns its id.
create function public.save_saved_view(p_screen text, p_name text, p_query text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_screen is null or p_screen not in ('dashboard', 'trades', 'reports') or p_query is null then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if char_length(v_name) not between 1 and 60 or v_name ~ '[\r\n\v\f\u0085\u2028\u2029]' then
    raise exception 'Give the view a name of 1 to 60 characters.' using errcode = '23514';
  end if;
  if char_length(p_query) > 2000 or p_query ~ '[\r\n\v\f\u0085\u2028\u2029]' then
    raise exception 'These filters are too long to save.' using errcode = '23514';
  end if;
  -- One at a time per user, so the cap and the name check can't race.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('saved_views:' || me::text, 0));
  select id into v_id from public.saved_views where user_id = me and screen = p_screen and lower(btrim(name)) = lower(v_name);
  if v_id is not null then
    update public.saved_views set query = p_query where id = v_id;
    return v_id;
  end if;
  if (select count(*) from public.saved_views where user_id = me and screen = p_screen) >= 50 then
    raise exception 'You have 50 saved views on this screen. Delete one to save another.' using errcode = '23514';
  end if;
  insert into public.saved_views (user_id, screen, name, query) values (me, p_screen, v_name, p_query) returning id into v_id;
  return v_id;
end;
$$;

-- Delete one of your views. Deleting one that is already gone changes nothing.
create function public.delete_saved_view(p_id uuid)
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
  if p_id is null then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  delete from public.saved_views where id = p_id and user_id = me;
end;
$$;

revoke execute on function public.save_saved_view(text, text, text) from public, anon;
revoke execute on function public.delete_saved_view(uuid) from public, anon;
grant execute on function public.save_saved_view(text, text, text) to authenticated;
grant execute on function public.delete_saved_view(uuid) to authenticated;
