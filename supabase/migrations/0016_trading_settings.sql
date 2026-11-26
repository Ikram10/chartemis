-- 0016: each user's trading settings and instruments (Phase 3R-ii-a-3, docs/phases/phase-3r.md).
--
-- Shape:
-- - trading_settings: one row per user. Risk rules are typed columns (null = off); sessions,
--   execution windows and news rules are jsonb in core's own shape (packages/core/src/settings/
--   types.ts). `rev` guards the settings document, `instruments_rev` the instrument list (both are
--   saved whole by the settings pages; a stale rev is refused with 40001).
-- - instruments: what the user trades, with pip size and pip value. Never deleted, only archived,
--   since Phase 4 trades will point at them.
--
-- Before the first save there is no row: the app shows empty settings and writes nothing on a
-- visit. Saving the instruments first adds a baseline row (rev 0), which still counts as "not set
-- up yet" for the London/NY FX setup.
--
-- Writes go only through the functions below. They are `security definer` so the tables stay
-- select-only for users (as 0015); each checks auth.uid() itself and touches only the caller's rows.
-- `settings_problem` and `instrument_problem` mirror core `settingsIssues` and `instrumentIssues`
-- and return the first problem in core's words. Keep them in step with
-- packages/core/src/settings/problems.ts (a vitest checks the news catalogue keys).

-- 1. Tables ------------------------------------------------------------------------------------

create table public.trading_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  time_zone text not null check (char_length(time_zone) <= 64),
  anchor_zone text check (anchor_zone is null or char_length(anchor_zone) <= 64),
  max_risk_pct numeric check (max_risk_pct is null or (max_risk_pct <> 'NaN' and max_risk_pct between 0.01 and 100)),
  discretion_risk_pct numeric check (discretion_risk_pct is null or (discretion_risk_pct <> 'NaN' and discretion_risk_pct between 0.01 and 100)),
  daily_stop_pct numeric check (daily_stop_pct is null or (daily_stop_pct <> 'NaN' and daily_stop_pct between -100 and -0.01)),
  max_trades_per_day integer check (max_trades_per_day is null or max_trades_per_day between 1 and 100),
  max_open_risk_pct numeric check (max_open_risk_pct is null or (max_open_risk_pct <> 'NaN' and max_open_risk_pct between 0.01 and 100)),
  drawdown_trigger_pct numeric check (drawdown_trigger_pct is null or (drawdown_trigger_pct <> 'NaN' and drawdown_trigger_pct between -100 and -0.01)),
  drawdown_reduced_pct numeric check (drawdown_reduced_pct is null or (drawdown_reduced_pct <> 'NaN' and drawdown_reduced_pct between 0.01 and 100)),
  drawdown_restore_fraction numeric check (drawdown_restore_fraction is null or (drawdown_restore_fraction <> 'NaN' and drawdown_restore_fraction > 0 and drawdown_restore_fraction <= 1)),
  order_type text not null default 'any' check (order_type in ('limit', 'any')),
  stop_never_widened boolean not null default false,
  sessions jsonb not null default '[]' check (pg_catalog.jsonb_typeof(sessions) = 'array' and pg_catalog.jsonb_array_length(sessions) <= 12),
  execution_windows jsonb not null default '[]' check (pg_catalog.jsonb_typeof(execution_windows) = 'array' and pg_catalog.jsonb_array_length(execution_windows) <= 24),
  news jsonb not null default '{"releases": [], "cancelPendingMinutesBefore": null, "lateRelease": null}'
    check (pg_catalog.jsonb_typeof(news) = 'object' and pg_catalog.jsonb_typeof(news -> 'releases') = 'array' and pg_catalog.jsonb_array_length(news -> 'releases') <= 50),
  template_key text check (template_key is null or char_length(template_key) <= 40),
  rev integer not null default 0,
  instruments_rev integer not null default 0,
  updated_at timestamptz not null default now(),
  -- The drawdown rule is all three values or none.
  check ((drawdown_trigger_pct is null) = (drawdown_reduced_pct is null) and (drawdown_reduced_pct is null) = (drawdown_restore_fraction is null))
);

create table public.instruments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Za-z0-9._/-]{1,20}$'),
  label text not null check (char_length(btrim(label)) between 1 and 40 and label !~ '[\r\n\v\f\u0085\u2028\u2029]'),
  asset_class text not null check (asset_class in ('forex', 'index', 'commodity', 'crypto', 'other')),
  pip_size numeric not null check (pip_size <> 'NaN' and pip_size > 0 and pip_size <= 1000),
  pip_value_kind text not null check (pip_value_kind in ('fixed', 'quoteDivided')),
  pip_value_amount numeric not null check (pip_value_amount <> 'NaN' and pip_value_amount > 0 and pip_value_amount <= 1000000),
  sort integer not null default 0,
  archived_at timestamptz,
  rev integer not null default 1,
  created_at timestamptz not null default now(),
  -- Phase 4 trades point at (instrument_id, user_id), so a trade can't name another user's instrument.
  unique (id, user_id),
  -- One active row per symbol. Deferred, so a list save may swap two symbols and is checked at commit.
  constraint instruments_active_symbol exclude using btree (user_id with =, upper(symbol) with =)
    where (archived_at is null) deferrable initially deferred
);
create index instruments_user_idx on public.instruments (user_id, sort);

alter table public.trading_settings enable row level security;
alter table public.instruments enable row level security;

revoke all on table public.trading_settings, public.instruments from anon, authenticated;
grant select on table public.trading_settings, public.instruments to authenticated;

create policy "Users read their own trading settings" on public.trading_settings for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own instruments" on public.instruments for select to authenticated using (user_id = (select auth.uid()));

-- 2. Internal helpers (not callable by users) ---------------------------------------------------

-- A json number as numeric; json null as null. The shape check has already refused anything else.
create function public.settings_num(p jsonb)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when p is null or pg_catalog.jsonb_typeof(p) = 'null' then null else (p #>> '{}')::numeric end
$$;

-- core: a number or null.
create function public.settings_is_num(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or pg_catalog.jsonb_typeof(p) in ('null', 'number')
$$;

-- A short one-line id string.
create function public.settings_is_id(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_typeof(p) = 'string' and char_length(p #>> '{}') between 1 and 80 and (p #>> '{}') !~ '[\r\n\v\f\u0085\u2028\u2029]'
$$;

-- The settings document's shape: core's TradingSettings, nothing more. A wrong type is a bad payload
-- (22023), never a "problem": the app only sends what it has parsed.
create function public.settings_shape_ok(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  r jsonb := p -> 'risk';
  d jsonb := p -> 'risk' -> 'drawdown';
  n jsonb := p -> 'news';
  late jsonb := p -> 'news' -> 'lateRelease';
begin
  if pg_catalog.jsonb_typeof(p) is distinct from 'object'
    or exists (select 1 from pg_catalog.jsonb_object_keys(p) k where k <> all (array['timeZone', 'anchorZone', 'risk', 'sessions', 'executionWindows', 'news']))
    or pg_catalog.jsonb_typeof(p -> 'timeZone') is distinct from 'string'
    or coalesce(pg_catalog.jsonb_typeof(p -> 'anchorZone'), '') not in ('string', 'null')
    or pg_catalog.jsonb_typeof(r) is distinct from 'object'
    or exists (select 1 from pg_catalog.jsonb_object_keys(r) k
               where k <> all (array['maxRiskPct', 'discretionRiskPct', 'dailyStopPct', 'maxTradesPerDay', 'maxOpenRiskPct', 'drawdown', 'orderType', 'stopNeverWidened']))
    or not (r ? 'maxRiskPct' and r ? 'discretionRiskPct' and r ? 'dailyStopPct' and r ? 'maxTradesPerDay' and r ? 'maxOpenRiskPct' and r ? 'drawdown')
    or not (public.settings_is_num(r -> 'maxRiskPct') and public.settings_is_num(r -> 'discretionRiskPct') and public.settings_is_num(r -> 'dailyStopPct')
            and public.settings_is_num(r -> 'maxTradesPerDay') and public.settings_is_num(r -> 'maxOpenRiskPct'))
    or coalesce(r ->> 'orderType', '') not in ('limit', 'any')
    or pg_catalog.jsonb_typeof(r -> 'stopNeverWidened') is distinct from 'boolean'
    or coalesce(pg_catalog.jsonb_typeof(d), '') not in ('object', 'null')
    or (pg_catalog.jsonb_typeof(d) = 'object' and (
         exists (select 1 from pg_catalog.jsonb_object_keys(d) k where k <> all (array['triggerPct', 'reducedRiskPct', 'restoreFraction']))
         or pg_catalog.jsonb_typeof(d -> 'triggerPct') is distinct from 'number'
         or pg_catalog.jsonb_typeof(d -> 'reducedRiskPct') is distinct from 'number'
         or pg_catalog.jsonb_typeof(d -> 'restoreFraction') is distinct from 'number'))
    or pg_catalog.jsonb_typeof(p -> 'sessions') is distinct from 'array' or pg_catalog.jsonb_array_length(p -> 'sessions') > 50
    or pg_catalog.jsonb_typeof(p -> 'executionWindows') is distinct from 'array' or pg_catalog.jsonb_array_length(p -> 'executionWindows') > 50
    or pg_catalog.jsonb_typeof(n) is distinct from 'object'
    or exists (select 1 from pg_catalog.jsonb_object_keys(n) k where k <> all (array['releases', 'cancelPendingMinutesBefore', 'lateRelease']))
    or pg_catalog.jsonb_typeof(n -> 'releases') is distinct from 'array' or pg_catalog.jsonb_array_length(n -> 'releases') > 50
    or not (n ? 'cancelPendingMinutesBefore') or not public.settings_is_num(n -> 'cancelPendingMinutesBefore')
    or coalesce(pg_catalog.jsonb_typeof(late), '') not in ('object', 'null')
    or (pg_catalog.jsonb_typeof(late) = 'object' and not (public.settings_is_id(late -> 'fromSessionId') and public.settings_is_id(late -> 'blocksSessionId')))
  then
    return false;
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p -> 'sessions') x
    where pg_catalog.jsonb_typeof(x.value) is distinct from 'object'
      or not public.settings_is_id(x.value -> 'id')
      or pg_catalog.jsonb_typeof(x.value -> 'label') is distinct from 'string' or char_length(x.value ->> 'label') > 200
      or pg_catalog.jsonb_typeof(x.value -> 'start') is distinct from 'number'
      or pg_catalog.jsonb_typeof(x.value -> 'end') is distinct from 'number'
      or pg_catalog.jsonb_typeof(x.value -> 'entriesAllowed') is distinct from 'boolean'
  ) or exists (
    select 1 from pg_catalog.jsonb_array_elements(p -> 'executionWindows') x
    where pg_catalog.jsonb_typeof(x.value) is distinct from 'object'
      or not public.settings_is_id(x.value -> 'id')
      or not public.settings_is_id(x.value -> 'sessionId')
      or pg_catalog.jsonb_typeof(x.value -> 'label') is distinct from 'string' or char_length(x.value ->> 'label') > 200
      or pg_catalog.jsonb_typeof(x.value -> 'start') is distinct from 'number'
      or pg_catalog.jsonb_typeof(x.value -> 'end') is distinct from 'number'
  ) or exists (
    select 1 from pg_catalog.jsonb_array_elements(n -> 'releases') x
    where pg_catalog.jsonb_typeof(x.value) is distinct from 'object'
      or not public.settings_is_id(x.value -> 'key')
      or pg_catalog.jsonb_typeof(x.value -> 'mode') is distinct from 'string'
      or not public.settings_is_num(x.value -> 'minutes')
  ) then
    return false;
  end if;
  return true;
end;
$$;

-- Minutes from midnight, 0–1439, whole.
create function public.settings_is_clock(m numeric)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select m is not null and m = pg_catalog.trunc(m) and m >= 0 and m < 1440
$$;

-- A block's minutes as [from, to) ranges that never cross midnight (core `spans`).
create function public.settings_spans(s numeric, e numeric)
returns numeric[][]
language sql
immutable
set search_path = ''
as $$
  select case when e > s then array[array[s, e]] else array[array[s, 1440::numeric], array[0::numeric, e]] end
$$;

create function public.settings_overlap(s1 numeric, e1 numeric, s2 numeric, e2 numeric)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select exists (
    select 1
    from pg_catalog.generate_subscripts(public.settings_spans(s1, e1), 1) i,
         pg_catalog.generate_subscripts(public.settings_spans(s2, e2), 1) j
    where (public.settings_spans(s1, e1))[i][1] < (public.settings_spans(s2, e2))[j][2]
      and (public.settings_spans(s2, e2))[j][1] < (public.settings_spans(s1, e1))[i][2]
  )
$$;

-- Every part of the inner block lies inside one part of the outer block (core `inside`).
create function public.settings_inside(si numeric, ei numeric, so numeric, eo numeric)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select not exists (
    select 1 from pg_catalog.generate_subscripts(public.settings_spans(si, ei), 1) i
    where not exists (
      select 1 from pg_catalog.generate_subscripts(public.settings_spans(so, eo), 1) j
      where (public.settings_spans(si, ei))[i][1] >= (public.settings_spans(so, eo))[j][1]
        and (public.settings_spans(si, ei))[i][2] <= (public.settings_spans(so, eo))[j][2]
    )
  )
$$;

create function public.settings_minutes_of(s numeric, e numeric)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when e > s then e - s else e + 1440 - s end
$$;

-- core isValidTimeZone: an Area/Location name or UTC that Postgres knows (as 0006).
create function public.settings_zone_ok(z text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select z ~ '^(UTC|(Africa|America|Antarctica|Asia|Atlantic|Australia|Europe|Indian|Pacific)/[A-Za-z0-9_+-]+(/[A-Za-z0-9_+-]+)*)$'
    and exists (select 1 from pg_catalog.pg_timezone_names n where n.name = z)
$$;

-- core hasJanuarySummerTime (year 2026): the zone's offset is higher in mid-January than mid-July.
create function public.settings_january_summer(z text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (timestamptz '2026-01-15 12:00:00+00' at time zone z) - (timestamptz '2026-01-15 12:00:00+00' at time zone 'UTC')
       > (timestamptz '2026-07-15 12:00:00+00' at time zone z) - (timestamptz '2026-07-15 12:00:00+00' at time zone 'UTC')
$$;

-- JS String.prototype.trim(): whitespace and line terminators at both ends (btrim strips spaces only).
create function public.settings_trim(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.regexp_replace(p, '^[\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+|[\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+$', '', 'g')
$$;

-- core label(): a name, at most 40 characters, one line. Null = fine.
create function public.settings_label_problem(p_where text, p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when public.settings_trim(p_value) = '' then p_where || ' needs a name.'
    when char_length(public.settings_trim(p_value)) > 40 then p_where || ': the name is longer than 40 characters.'
    when p_value ~ '[\r\n\v\f\u0085\u2028\u2029]' then p_where || ': a name is one line.'
  end
$$;

-- core NEWS_CATALOGUE: key → label. Keep in step with packages/core/src/settings/news-catalogue.ts
-- (apps/web/src/lab/settings-sql.test.ts checks the keys and labels).
create function public.settings_news_label(p_key text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_key
    when 'us-cpi' then 'CPI'
    when 'us-nfp' then 'NFP'
    when 'us-fomc' then 'FOMC'
    when 'us-retail-sales' then 'Retail Sales'
    when 'us-pce' then 'Core PCE'
    when 'fomc-minutes-speeches' then 'FOMC minutes or Fed speech'
    when 'ecb-boc-rates' then 'ECB or BoC rate decision'
    when 'eu-ca-cpi' then 'Euro-area or Canadian CPI'
    when 'eu-ca-jobs' then 'Euro-area or Canadian jobs'
  end
$$;

-- The first problem core settingsIssues would list, in its words; null when the settings pass.
-- The shape must already have passed settings_shape_ok.
create function public.settings_problem(p jsonb)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  r jsonb := p -> 'risk';
  d jsonb := p -> 'risk' -> 'drawdown';
  max_risk numeric := public.settings_num(p -> 'risk' -> 'maxRiskPct');
  disc numeric := public.settings_num(p -> 'risk' -> 'discretionRiskPct');
  stop numeric := public.settings_num(p -> 'risk' -> 'dailyStopPct');
  trades numeric := public.settings_num(p -> 'risk' -> 'maxTradesPerDay');
  open_risk numeric := public.settings_num(p -> 'risk' -> 'maxOpenRiskPct');
  tz text := p ->> 'timeZone';
  anchor text := p ->> 'anchorZone';
  south text;
  x record;
  y record;
  sess jsonb;
  w_where text;
  a_name text;
  b_name text;
  seen_ids text[] := '{}';
  seen_labels text[] := '{}';
  problem text;
  lead numeric := public.settings_num(p -> 'news' -> 'cancelPendingMinutesBefore');
  late jsonb := p -> 'news' -> 'lateRelease';
  from_s jsonb;
  blocks_s jsonb;
  entry text;
begin
  -- Risk.
  if max_risk is not null and not (max_risk between 0.01 and 100) then return 'Risk per trade must be above 0% and at most 100%.'; end if;
  if disc is not null and not (disc between 0.01 and 100) then return 'Discretionary risk must be above 0% and at most 100%.'; end if;
  if disc is not null and max_risk is not null and disc > max_risk then return 'Discretionary risk can''t be above your risk per trade.'; end if;
  if stop is not null and not (stop between -100 and -0.01) then return 'The daily stop must be a loss of more than 0% and at most 100%.'; end if;
  if trades is not null and not (trades = pg_catalog.trunc(trades) and trades between 1 and 100) then return 'Trades per day must be a whole number from 1 to 100.'; end if;
  if open_risk is not null and not (open_risk between 0.01 and 100) then return 'Open risk must be above 0% and at most 100%.'; end if;
  if pg_catalog.jsonb_typeof(d) = 'object' then
    if max_risk is null then return 'The drawdown rule needs a risk per trade to return to. Turn Risk per trade on.'; end if;
    if not (public.settings_num(d -> 'triggerPct') between -100 and -0.01) then return 'The drawdown must be more than 0% and at most 100%.'; end if;
    if not (public.settings_num(d -> 'reducedRiskPct') between 0.01 and 100) then return 'The reduced risk must be above 0%.'; end if;
    if public.settings_num(d -> 'reducedRiskPct') >= max_risk then return 'The reduced risk must be below your risk per trade.'; end if;
    if not (public.settings_num(d -> 'restoreFraction') > 0 and public.settings_num(d -> 'restoreFraction') <= 1) then
      return 'Recover more than 0% and at most 100% of the drawdown.';
    end if;
  end if;

  -- Clock (Q114).
  if not public.settings_zone_ok(tz) then return '"' || tz || '" is not a time zone.'; end if;
  if anchor is not null and not public.settings_zone_ok(anchor) then return '"' || anchor || '" is not a time zone.'; end if;
  if anchor is not null and anchor = tz then return 'Anchor to a different time zone, or turn the anchor off.'; end if;
  if anchor is not null then
    select pg_catalog.string_agg(z, ' and ' order by o) into south
    from (values (tz, 1), (anchor, 2)) v(z, o)
    where public.settings_january_summer(z);
    if south is not null then
      return south || ' keeps summer time in January, so sessions can''t be anchored here. Turn the anchor off and write the times in your own zone.';
    end if;
  end if;

  -- Sessions.
  if pg_catalog.jsonb_array_length(p -> 'sessions') > 12 then return 'At most 12 sessions.'; end if;
  for x in select value v, ordinality i from pg_catalog.jsonb_array_elements(p -> 'sessions') with ordinality loop
    w_where := coalesce(nullif(public.settings_trim(x.v ->> 'label'), ''), 'Session ' || x.i);
    problem := public.settings_label_problem(w_where, x.v ->> 'label');
    if problem is not null then return problem; end if;
    if (x.v ->> 'id') = any (seen_ids) then return w_where || ': its id is used twice.'; end if;
    seen_ids := seen_ids || (x.v ->> 'id');
    if pg_catalog.lower(public.settings_trim(x.v ->> 'label')) = any (seen_labels) then return w_where || ': another session has this name.'; end if;
    seen_labels := seen_labels || pg_catalog.lower(public.settings_trim(x.v ->> 'label'));
    if not (public.settings_is_clock(public.settings_num(x.v -> 'start')) and public.settings_is_clock(public.settings_num(x.v -> 'end'))) then
      return w_where || ': start and end must be times of day.';
    end if;
    if public.settings_num(x.v -> 'start') = public.settings_num(x.v -> 'end') then return w_where || ': it must end after it starts.'; end if;
  end loop;
  for x in select value v, ordinality i from pg_catalog.jsonb_array_elements(p -> 'sessions') with ordinality loop
    for y in select value v, ordinality i from pg_catalog.jsonb_array_elements(p -> 'sessions') with ordinality loop
      if y.i > x.i and public.settings_overlap(public.settings_num(x.v -> 'start'), public.settings_num(x.v -> 'end'), public.settings_num(y.v -> 'start'), public.settings_num(y.v -> 'end')) then
        a_name := coalesce(nullif(public.settings_trim(x.v ->> 'label'), ''), 'Session ' || x.i);
        b_name := coalesce(nullif(public.settings_trim(y.v ->> 'label'), ''), 'Session ' || y.i);
        return a_name || ' and ' || b_name || ' overlap.';
      end if;
    end loop;
  end loop;

  -- Execution windows.
  if pg_catalog.jsonb_array_length(p -> 'executionWindows') > 24 then return 'At most 24 execution windows.'; end if;
  seen_ids := '{}';
  seen_labels := '{}';
  for x in select value v, ordinality i from pg_catalog.jsonb_array_elements(p -> 'executionWindows') with ordinality loop
    w_where := coalesce(nullif(public.settings_trim(x.v ->> 'label'), ''), 'Window ' || x.i);
    problem := public.settings_label_problem(w_where, x.v ->> 'label');
    if problem is not null then return problem; end if;
    if (x.v ->> 'id') = any (seen_ids) then return w_where || ': its id is used twice.'; end if;
    seen_ids := seen_ids || (x.v ->> 'id');
    if pg_catalog.lower(public.settings_trim(x.v ->> 'label')) = any (seen_labels) then return w_where || ': another window has this name.'; end if;
    seen_labels := seen_labels || pg_catalog.lower(public.settings_trim(x.v ->> 'label'));
    select s.value into sess from pg_catalog.jsonb_array_elements(p -> 'sessions') s where s.value ->> 'id' = x.v ->> 'sessionId' limit 1;
    if sess is null then return w_where || ': its session is missing.'; end if;
    if not (public.settings_is_clock(public.settings_num(x.v -> 'start')) and public.settings_is_clock(public.settings_num(x.v -> 'end')))
       or public.settings_num(x.v -> 'start') = public.settings_num(x.v -> 'end') then
      return w_where || ': start and end must be times of day, end after start.';
    end if;
    if not public.settings_inside(public.settings_num(x.v -> 'start'), public.settings_num(x.v -> 'end'), public.settings_num(sess -> 'start'), public.settings_num(sess -> 'end')) then
      return w_where || ' must sit inside ' || coalesce(nullif(public.settings_trim(sess ->> 'label'), ''), 'its session') || '.';
    end if;
    if public.settings_minutes_of(public.settings_num(x.v -> 'start'), public.settings_num(x.v -> 'end'))
       > public.settings_minutes_of(public.settings_num(sess -> 'start'), public.settings_num(sess -> 'end')) then
      return w_where || ' is longer than its session.';
    end if;
  end loop;
  for x in select value v, ordinality i from pg_catalog.jsonb_array_elements(p -> 'executionWindows') with ordinality loop
    for y in select value v, ordinality i from pg_catalog.jsonb_array_elements(p -> 'executionWindows') with ordinality loop
      if y.i > x.i and public.settings_overlap(public.settings_num(x.v -> 'start'), public.settings_num(x.v -> 'end'), public.settings_num(y.v -> 'start'), public.settings_num(y.v -> 'end')) then
        a_name := coalesce(nullif(public.settings_trim(x.v ->> 'label'), ''), 'Window ' || x.i);
        b_name := coalesce(nullif(public.settings_trim(y.v ->> 'label'), ''), 'Window ' || y.i);
        return a_name || ' and ' || b_name || ' overlap.';
      end if;
    end loop;
  end loop;

  -- News.
  seen_ids := '{}';
  for x in select value v from pg_catalog.jsonb_array_elements(p -> 'news' -> 'releases') loop
    entry := public.settings_news_label(x.v ->> 'key');
    if entry is null then return 'Unknown news release "' || (x.v ->> 'key') || '".'; end if;
    if (x.v ->> 'key') = any (seen_ids) then return entry || ' is listed twice.'; end if;
    seen_ids := seen_ids || (x.v ->> 'key');
    if (x.v ->> 'mode') not in ('session', 'window', 'warn') then return entry || ': unknown rule.'; end if;
    if (x.v ->> 'mode') = 'window' and not (
      public.settings_num(x.v -> 'minutes') is not null
      and public.settings_num(x.v -> 'minutes') = pg_catalog.trunc(public.settings_num(x.v -> 'minutes'))
      and public.settings_num(x.v -> 'minutes') between 1 and 240
    ) then
      return entry || ': the window is a whole number of minutes from 1 to 240.';
    end if;
  end loop;
  if lead is not null and not (lead = pg_catalog.trunc(lead) and lead between 0 and 240) then
    return 'Cancel limits a whole number of minutes before, from 0 to 240.';
  end if;
  if pg_catalog.jsonb_typeof(late) = 'object' then
    select s.value into from_s from pg_catalog.jsonb_array_elements(p -> 'sessions') s where s.value ->> 'id' = late ->> 'fromSessionId' limit 1;
    select s.value into blocks_s from pg_catalog.jsonb_array_elements(p -> 'sessions') s where s.value ->> 'id' = late ->> 'blocksSessionId' limit 1;
    if from_s is null then return 'The late-release rule starts from a session you don''t have.'; end if;
    if blocks_s is null then return 'The late-release rule blocks a session you don''t have.'; end if;
    if not (blocks_s -> 'entriesAllowed')::boolean then
      return 'The late-release rule must block a session with entries allowed, not ' || (blocks_s ->> 'label') || '.';
    end if;
    if public.settings_num(blocks_s -> 'start') < public.settings_num(from_s -> 'start') then
      return 'The late-release rule can''t block ' || (blocks_s ->> 'label') || ': it is over by the time ' || (from_s ->> 'label') || ' starts.';
    end if;
  end if;
  return null;
end;
$$;

-- One instrument's shape: {id?, symbol, label, assetClass, pipSize, pipValue {kind, amount}, archived?}.
create function public.instrument_shape_ok(p jsonb, p_need_id boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_typeof(p) = 'object'
    and (not p_need_id or (pg_catalog.jsonb_typeof(p -> 'id') = 'string' and (p ->> 'id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
    and pg_catalog.jsonb_typeof(p -> 'symbol') = 'string' and char_length(p ->> 'symbol') <= 200
    and pg_catalog.jsonb_typeof(p -> 'label') = 'string' and char_length(p ->> 'label') <= 200
    and coalesce(p ->> 'assetClass', '') in ('forex', 'index', 'commodity', 'crypto', 'other')
    and pg_catalog.jsonb_typeof(p -> 'pipSize') = 'number'
    and pg_catalog.jsonb_typeof(p -> 'pipValue') = 'object'
    and coalesce(p -> 'pipValue' ->> 'kind', '') in ('fixed', 'quoteDivided')
    and pg_catalog.jsonb_typeof(p -> 'pipValue' -> 'amount') = 'number'
    and (not p ? 'archived' or pg_catalog.jsonb_typeof(p -> 'archived') = 'boolean')
$$;

-- The first problem core instrumentIssues would list for these (active) instruments; null = fine.
create function public.instrument_problem(p_rows jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  x record;
  w text;
  sym text;
  seen text[] := '{}';
  problem text;
begin
  if pg_catalog.jsonb_array_length(p_rows) > 100 then return 'At most 100 instruments.'; end if;
  for x in select value v, ordinality i from pg_catalog.jsonb_array_elements(p_rows) with ordinality loop
    sym := public.settings_trim(x.v ->> 'symbol');
    w := coalesce(nullif(sym, ''), 'Instrument ' || x.i);
    if sym !~ '^[A-Za-z0-9._/-]{1,20}$' then return w || ': a symbol is 1–20 letters, digits or . _ / -.'; end if;
    if pg_catalog.upper(sym) = any (seen) then return w || ' is listed twice.'; end if;
    seen := seen || pg_catalog.upper(sym);
    problem := public.settings_label_problem(w, x.v ->> 'label');
    if problem is not null then return problem; end if;
    if not (public.settings_num(x.v -> 'pipSize') > 0 and public.settings_num(x.v -> 'pipSize') <= 1000) then return w || ': the pip size must be above 0.'; end if;
    if not (public.settings_num(x.v -> 'pipValue' -> 'amount') > 0 and public.settings_num(x.v -> 'pipValue' -> 'amount') <= 1000000) then
      return w || ': the pip value must be above 0.';
    end if;
  end loop;
  return null;
end;
$$;

-- Write a checked settings document into the caller's row (insert or update). Returns the new rev.
create function public.settings_write(p_me uuid, p jsonb, p_template text)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  d jsonb := p -> 'risk' -> 'drawdown';
  late jsonb := p -> 'news' -> 'lateRelease';
  v_rev integer;
  v_sessions jsonb;
  v_windows jsonb;
  v_news jsonb;
begin
  -- Stored in core's shape, rebuilt so only known keys are kept.
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'id', x.value ->> 'id', 'label', public.settings_trim(x.value ->> 'label'), 'start', x.value -> 'start', 'end', x.value -> 'end',
           'entriesAllowed', x.value -> 'entriesAllowed') order by x.ordinality), '[]')
    into v_sessions from pg_catalog.jsonb_array_elements(p -> 'sessions') with ordinality x;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'id', x.value ->> 'id', 'label', public.settings_trim(x.value ->> 'label'), 'sessionId', x.value ->> 'sessionId', 'start', x.value -> 'start',
           'end', x.value -> 'end') order by x.ordinality), '[]')
    into v_windows from pg_catalog.jsonb_array_elements(p -> 'executionWindows') with ordinality x;
  select pg_catalog.jsonb_build_object(
           'releases', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                         'key', x.value ->> 'key', 'mode', x.value ->> 'mode',
                         'minutes', case when x.value ->> 'mode' = 'window' then x.value -> 'minutes' else 'null'::jsonb end) order by x.ordinality)
                       from pg_catalog.jsonb_array_elements(p -> 'news' -> 'releases') with ordinality x), '[]'),
           'cancelPendingMinutesBefore', coalesce(p -> 'news' -> 'cancelPendingMinutesBefore', 'null'::jsonb),
           'lateRelease', case when pg_catalog.jsonb_typeof(late) = 'object'
                            then pg_catalog.jsonb_build_object('fromSessionId', late ->> 'fromSessionId', 'blocksSessionId', late ->> 'blocksSessionId')
                            else 'null'::jsonb end)
    into v_news;

  insert into public.trading_settings as t (
    user_id, time_zone, anchor_zone, max_risk_pct, discretion_risk_pct, daily_stop_pct, max_trades_per_day, max_open_risk_pct,
    drawdown_trigger_pct, drawdown_reduced_pct, drawdown_restore_fraction, order_type, stop_never_widened,
    sessions, execution_windows, news, template_key, rev, updated_at
  ) values (
    p_me, p ->> 'timeZone', p ->> 'anchorZone',
    public.settings_num(p -> 'risk' -> 'maxRiskPct'), public.settings_num(p -> 'risk' -> 'discretionRiskPct'),
    public.settings_num(p -> 'risk' -> 'dailyStopPct'), public.settings_num(p -> 'risk' -> 'maxTradesPerDay')::integer,
    public.settings_num(p -> 'risk' -> 'maxOpenRiskPct'),
    public.settings_num(d -> 'triggerPct'), public.settings_num(d -> 'reducedRiskPct'), public.settings_num(d -> 'restoreFraction'),
    p -> 'risk' ->> 'orderType', (p -> 'risk' -> 'stopNeverWidened')::boolean,
    v_sessions, v_windows, v_news, p_template, 1, now()
  )
  on conflict (user_id) do update set
    time_zone = excluded.time_zone, anchor_zone = excluded.anchor_zone,
    max_risk_pct = excluded.max_risk_pct, discretion_risk_pct = excluded.discretion_risk_pct, daily_stop_pct = excluded.daily_stop_pct,
    max_trades_per_day = excluded.max_trades_per_day, max_open_risk_pct = excluded.max_open_risk_pct,
    drawdown_trigger_pct = excluded.drawdown_trigger_pct, drawdown_reduced_pct = excluded.drawdown_reduced_pct,
    drawdown_restore_fraction = excluded.drawdown_restore_fraction,
    order_type = excluded.order_type, stop_never_widened = excluded.stop_never_widened,
    sessions = excluded.sessions, execution_windows = excluded.execution_windows, news = excluded.news,
    template_key = coalesce(excluded.template_key, t.template_key),
    rev = t.rev + 1, updated_at = now()
  returning t.rev into v_rev;
  return v_rev;
end;
$$;

revoke execute on function
  public.settings_num(jsonb),
  public.settings_is_num(jsonb),
  public.settings_is_id(jsonb),
  public.settings_shape_ok(jsonb),
  public.settings_is_clock(numeric),
  public.settings_spans(numeric, numeric),
  public.settings_overlap(numeric, numeric, numeric, numeric),
  public.settings_inside(numeric, numeric, numeric, numeric),
  public.settings_minutes_of(numeric, numeric),
  public.settings_zone_ok(text),
  public.settings_january_summer(text),
  public.settings_trim(text),
  public.settings_label_problem(text, text),
  public.settings_news_label(text),
  public.settings_problem(jsonb),
  public.instrument_shape_ok(jsonb, boolean),
  public.instrument_problem(jsonb),
  public.settings_write(uuid, jsonb, text)
from public, anon, authenticated;

-- 3. Functions for signed-in users --------------------------------------------------------------

-- Save the whole settings document. p_rev is the rev the page loaded (0 before the first save).
create function public.save_trading_settings(p_settings jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  current_rev integer;
  problem text;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_rev is null or p_rev < 0 or not public.settings_shape_ok(p_settings) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('settings:' || me::text, 0));
  select rev into current_rev from public.trading_settings where user_id = me for update;
  if coalesce(current_rev, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  problem := public.settings_problem(p_settings);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  return public.settings_write(me, p_settings, null);
end;
$$;

-- Save the whole instrument list, archived rows included. Rows are never deleted: every saved
-- instrument must be in the list. An archived row keeps its saved values (only the archive and the
-- order change), so a half-typed row can be archived; one never saved is simply not added.
create function public.save_instruments(p_rows jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  current_rev integer;
  active jsonb;
  problem text;
  x record;
  v_id uuid;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_rev is null or p_rev < 0 or pg_catalog.jsonb_typeof(p_rows) is distinct from 'array' or pg_catalog.jsonb_array_length(p_rows) > 500
    or exists (select 1 from pg_catalog.jsonb_array_elements(p_rows) e where not public.instrument_shape_ok(e.value, true))
    or (select count(distinct e.value ->> 'id') from pg_catalog.jsonb_array_elements(p_rows) e) <> pg_catalog.jsonb_array_length(p_rows) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('settings:' || me::text, 0));
  select instruments_rev into current_rev from public.trading_settings where user_id = me for update;
  if coalesce(current_rev, 0) <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  -- Instruments saved before any settings: a baseline row holds the list's rev. Its settings rev
  -- stays 0, so the London/NY FX setup still counts them as not set up.
  if current_rev is null then
    insert into public.trading_settings (user_id, time_zone, rev, instruments_rev) values (me, 'UTC', 0, 0);
  end if;
  -- Another user's id is never written over.
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_rows) e
    join public.instruments i on i.id = (e.value ->> 'id')::uuid
    where i.user_id <> me
  ) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.instruments i
    where i.user_id = me
      and not exists (select 1 from pg_catalog.jsonb_array_elements(p_rows) e where (e.value ->> 'id')::uuid = i.id)
  ) then
    raise exception 'An instrument is missing from the list, and instruments are archived, never removed' using errcode = '23514';
  end if;
  select coalesce(pg_catalog.jsonb_agg(e.value order by e.ordinality), '[]') into active
  from pg_catalog.jsonb_array_elements(p_rows) with ordinality e
  where not coalesce((e.value -> 'archived')::boolean, false);
  problem := public.instrument_problem(active);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;

  for x in select value v, ordinality i from pg_catalog.jsonb_array_elements(p_rows) with ordinality loop
    v_id := (x.v ->> 'id')::uuid;
    if coalesce((x.v -> 'archived')::boolean, false) then
      update public.instruments set archived_at = coalesce(archived_at, now()), sort = x.i,
        rev = rev + case when archived_at is null then 1 else 0 end
      where id = v_id and user_id = me;
    elsif exists (select 1 from public.instruments where id = v_id and user_id = me) then
      update public.instruments i set
        symbol = public.settings_trim(x.v ->> 'symbol'), label = public.settings_trim(x.v ->> 'label'), asset_class = x.v ->> 'assetClass',
        pip_size = public.settings_num(x.v -> 'pipSize'), pip_value_kind = x.v -> 'pipValue' ->> 'kind',
        pip_value_amount = public.settings_num(x.v -> 'pipValue' -> 'amount'),
        sort = x.i, archived_at = null,
        -- The row's own rev moves only when its values do (not for a reorder).
        rev = i.rev + case when (i.symbol, i.label, i.asset_class, i.pip_size, i.pip_value_kind, i.pip_value_amount, i.archived_at is null)
                                is distinct from (public.settings_trim(x.v ->> 'symbol'), public.settings_trim(x.v ->> 'label'), x.v ->> 'assetClass',
                                                  public.settings_num(x.v -> 'pipSize'), x.v -> 'pipValue' ->> 'kind',
                                                  public.settings_num(x.v -> 'pipValue' -> 'amount'), true)
                           then 1 else 0 end
      where i.id = v_id and i.user_id = me;
    else
      insert into public.instruments (id, user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount, sort)
      values (v_id, me, public.settings_trim(x.v ->> 'symbol'), public.settings_trim(x.v ->> 'label'), x.v ->> 'assetClass',
              public.settings_num(x.v -> 'pipSize'), x.v -> 'pipValue' ->> 'kind', public.settings_num(x.v -> 'pipValue' -> 'amount'), x.i);
    end if;
  end loop;

  update public.trading_settings set instruments_rev = instruments_rev + 1, updated_at = now() where user_id = me returning instruments_rev into v_rev;
  return v_rev;
end;
$$;

-- A ready-made setup (0015), now also with its trading settings and instruments:
-- - models: each the user doesn't already have active (by template key), as before;
-- - trading settings: only when the user hasn't set any up yet (no row, or rev 0), never over theirs;
-- - instruments: each the user doesn't already have active (by symbol).
-- A second click, or two tabs, adds nothing. Returns the slug of the first model.
create or replace function public.apply_setup(p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  m jsonb;
  v_slug text;
  first_slug text;
  trading jsonb := p_payload -> 'trading';
  settings_rev integer;
  next_sort integer;
  added boolean := false;
  problem text;
  i jsonb;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if pg_catalog.jsonb_typeof(p_payload -> 'models') is distinct from 'array' or pg_catalog.jsonb_array_length(p_payload -> 'models') > 10
    or coalesce(p_payload ->> 'key', '') !~ '^[a-z0-9-]{1,40}$'
    or exists (
      select 1 from pg_catalog.jsonb_array_elements(p_payload -> 'models') x
      where coalesce(x.value ->> 'templateKey', '') !~ '^[a-z0-9-]{1,40}$'
    )
    or (trading is not null and (
      pg_catalog.jsonb_typeof(trading) is distinct from 'object'
      or coalesce(trading ->> 'templateKey', '') !~ '^[a-z0-9-]{1,40}$'
      or not public.settings_shape_ok(trading -> 'settings')
      or pg_catalog.jsonb_typeof(trading -> 'instruments') is distinct from 'array' or pg_catalog.jsonb_array_length(trading -> 'instruments') > 100
      or exists (select 1 from pg_catalog.jsonb_array_elements(trading -> 'instruments') e where not public.instrument_shape_ok(e.value, false))
    )) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('models:' || me::text, 0));
  for m in select value from pg_catalog.jsonb_array_elements(p_payload -> 'models') loop
    v_slug := null;
    select slug into v_slug from public.models
    where user_id = me and template_key = m ->> 'templateKey' and archived_at is null
    order by sort, id limit 1;
    if v_slug is null then
      v_slug := public.models_insert(me, gen_random_uuid(), m);
    end if;
    first_slug := coalesce(first_slug, v_slug);
  end loop;

  if trading is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('settings:' || me::text, 0));
    select rev into settings_rev from public.trading_settings where user_id = me for update;
    if coalesce(settings_rev, 0) = 0 then
      problem := public.settings_problem(trading -> 'settings');
      if problem is not null then
        raise exception '%', problem using errcode = '23514';
      end if;
      perform public.settings_write(me, trading -> 'settings', trading ->> 'templateKey');
    end if;

    -- The row exists now: written above, or already there with the user's own settings.
    select coalesce(max(sort), 0) into next_sort from public.instruments where user_id = me;
    -- The same ceiling save_instruments has, archived rows included, so the list can still be saved.
    if (select count(*) from public.instruments where user_id = me) + pg_catalog.jsonb_array_length(trading -> 'instruments') > 500 then
      raise exception 'At most 500 instruments, archived ones included' using errcode = '23514';
    end if;
    for i in select value from pg_catalog.jsonb_array_elements(trading -> 'instruments') loop
      if not exists (
        select 1 from public.instruments
        where user_id = me and archived_at is null and pg_catalog.upper(symbol) = pg_catalog.upper(public.settings_trim(i ->> 'symbol'))
      ) then
        next_sort := next_sort + 1;
        insert into public.instruments (user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount, sort)
        values (me, public.settings_trim(i ->> 'symbol'), public.settings_trim(i ->> 'label'), i ->> 'assetClass',
                public.settings_num(i -> 'pipSize'), i -> 'pipValue' ->> 'kind', public.settings_num(i -> 'pipValue' -> 'amount'), next_sort);
        added := true;
      end if;
    end loop;
    if added then
      problem := public.instrument_problem((
        select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                 'symbol', symbol, 'label', label, 'pipSize', pip_size, 'pipValue', pg_catalog.jsonb_build_object('kind', pip_value_kind, 'amount', pip_value_amount))
                 order by sort, id), '[]')
        from public.instruments where user_id = me and archived_at is null
      ));
      if problem is not null then
        raise exception '%', problem using errcode = '23514';
      end if;
      update public.trading_settings set instruments_rev = instruments_rev + 1, updated_at = now() where user_id = me;
    end if;
  end if;
  return first_slug;
end;
$$;

revoke execute on function
  public.save_trading_settings(jsonb, integer),
  public.save_instruments(jsonb, integer),
  public.apply_setup(jsonb)
from public, anon;
grant execute on function
  public.save_trading_settings(jsonb, integer),
  public.save_instruments(jsonb, integer),
  public.apply_setup(jsonb)
to authenticated;
