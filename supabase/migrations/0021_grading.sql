-- 0021: grading live (Phase 4C-i).
--
-- A trade is graded once (re-grading replaces the review, Q136): the model and Discretionary flag it
-- was graded on (they become the trade's own, Q133), the snapshot of the rules as graded (core
-- `snapshotOf`), the verdict, the A+ mark, each rule's result and reason, the trade's tags (by tag id,
-- never by value), an optional emotion and the seconds the grade took. Core `reviewPayload` builds
-- what `save_review` receives and `reviewProblems` refuses the same shapes in the same words; a
-- drift test runs both.
--
-- Also here:
-- - `set_trade_stop`: the grading panel's stop for a trade with no R. Core `computeR` works out the
--   risk and R (SQL has no pip value); SQL checks the stop's side and that R = net ÷ risk, as save_trade.
-- - `set_risk_cap_tag`: the Mistakes tag a risk above your cap adds (Q120), on Settings → Risk.
-- - New closes on a graded trade keep its review, marked `closes_changed` (Q134).
-- - Once graded, a trade's model and flag change only by grading it again (Q135).
-- - Undo import refuses when a trade it created has been graded (its grade would be lost).

create table public.trade_reviews (
  trade_id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  model_id uuid,
  discretionary boolean not null default false,
  snapshot jsonb check (snapshot is null or pg_catalog.jsonb_typeof(snapshot) = 'object'),
  score_passed integer check (score_passed is null or score_passed >= 0),
  score_total integer check (score_total is null or score_total >= 0),
  score_basis text check (score_basis is null or score_basis in ('sections', 'rules')),
  verdict text not null check (verdict in ('ok', 'rule-break', 'discretionary')),
  a_plus boolean not null default false,
  emotion text check (emotion is null or emotion in ('Calm', 'Focused', 'Confident', 'Patient', 'Anxious', 'Frustrated', 'Impatient', 'FOMO', 'Overconfident', 'Fearful', 'Tired', 'Bored')),
  seconds integer check (seconds is null or seconds between 0 and 86400),
  graded_at timestamptz not null default now(),
  -- New closes joined the trade after it was graded (Q134): the grade stays, with a nudge to re-grade.
  closes_changed boolean not null default false,
  unique (trade_id, user_id),
  foreign key (trade_id, user_id) references public.trades (id, user_id) on delete cascade,
  foreign key (model_id, user_id) references public.models (id, user_id) on delete no action,
  check (model_id is not null or discretionary),
  check ((model_id is null) = (snapshot is null)),
  check (not a_plus or verdict = 'ok'),
  check (discretionary = (verdict = 'discretionary'))
);
create index trade_reviews_user_idx on public.trade_reviews (user_id, graded_at desc);

create table public.trade_rule_results (
  trade_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rule_id uuid not null,
  result text not null check (result in ('met', 'missed', 'na')),
  reason text check (reason is null or (char_length(reason) between 1 and 500 and reason !~ '[\r\n\v\f\u0085\u2028\u2029]')),
  primary key (trade_id, rule_id),
  foreign key (trade_id, user_id) references public.trade_reviews (trade_id, user_id) on delete cascade,
  foreign key (rule_id, user_id) references public.rules (id, user_id) on delete no action
);
create index trade_rule_results_rule_idx on public.trade_rule_results (rule_id);

create table public.trade_tags (
  trade_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tag_id uuid not null,
  primary key (trade_id, tag_id),
  foreign key (trade_id, user_id) references public.trades (id, user_id) on delete cascade,
  foreign key (tag_id, user_id) references public.tags (id, user_id) on delete no action
);
create index trade_tags_tag_idx on public.trade_tags (tag_id);

alter table public.trading_settings add column risk_cap_mistake_tag_id uuid;
alter table public.trading_settings
  add constraint trading_settings_risk_cap_tag_fk foreign key (risk_cap_mistake_tag_id, user_id) references public.tags (id, user_id) on delete no action;

alter table public.trade_reviews enable row level security;
alter table public.trade_rule_results enable row level security;
alter table public.trade_tags enable row level security;
revoke all on table public.trade_reviews, public.trade_rule_results, public.trade_tags from anon, authenticated;
grant select on table public.trade_reviews, public.trade_rule_results, public.trade_tags to authenticated;
create policy "Users read their own reviews" on public.trade_reviews for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own rule results" on public.trade_rule_results for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own trade tags" on public.trade_tags for select to authenticated using (user_id = (select auth.uid()));

-- Why a review can't be saved, in core `reviewProblems`' words where they overlap, or null.
create function public.review_problem(p_me uuid, p jsonb)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  t public.trades;
  v_model uuid;
  v_disc boolean;
  v_verdict text;
  v_snap jsonb;
  x record;
  y record;
  v_ids uuid[] := '{}';
begin
  if pg_catalog.jsonb_typeof(p) <> 'object'
     or pg_catalog.jsonb_typeof(p -> 'discretionary') <> 'boolean' or pg_catalog.jsonb_typeof(p -> 'aPlus') <> 'boolean'
     or pg_catalog.jsonb_typeof(p -> 'results') <> 'array' or pg_catalog.jsonb_typeof(p -> 'tagIds') <> 'array'
     or pg_catalog.jsonb_typeof(p -> 'verdict') <> 'string' or not (p ? 'snapshot') or not (p ? 'modelId') or not (p ? 'emotion') or not (p ? 'seconds')
     or (p ->> 'tradeId') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or (pg_catalog.jsonb_typeof(p -> 'modelId') <> 'null' and (p ->> 'modelId') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    return 'Bad payload';
  end if;
  v_disc := (p -> 'discretionary')::boolean;
  v_verdict := p ->> 'verdict';
  v_snap := case when pg_catalog.jsonb_typeof(p -> 'snapshot') = 'object' then p -> 'snapshot' else null end;
  v_model := case when pg_catalog.jsonb_typeof(p -> 'modelId') = 'null' then null else (p ->> 'modelId')::uuid end;

  select * into t from public.trades where id = (p ->> 'tradeId')::uuid and user_id = p_me;
  if not found then
    return 'Trade not found';
  end if;
  if t.archived_at is not null then
    return 'This trade is archived. Restore it to grade it.';
  end if;
  if t.trade_type <> 'live' then
    return 'Only a live trade is graded.';
  end if;
  if t.r_status <> 'ok' then
    return 'Set the stop to save: without it the trade has no R, so no result.';
  end if;
  if not exists (select 1 from public.accounts where id = t.account_id and user_id = p_me and status = 'active') then
    return 'This account is archived. Restore it to add or change its trades.';
  end if;

  if v_model is null and not v_disc then
    return 'Pick a model, or turn on Discretionary.';
  end if;
  if v_model is not null and not exists (select 1 from public.models where id = v_model and user_id = p_me and archived_at is null) then
    return 'That model is archived or gone. Pick another.';
  end if;
  if v_snap is null and v_model is not null then
    return 'A review on a model keeps its snapshot.';
  end if;
  if v_snap is not null and (v_model is null or (v_snap ->> 'schema') is distinct from '1' or (v_snap -> 'model' ->> 'id') is distinct from v_model::text
     or pg_catalog.jsonb_typeof(v_snap -> 'groups') <> 'array') then
    return 'The snapshot names another model.';
  end if;
  if v_verdict not in ('ok', 'rule-break', 'discretionary') then
    return 'A saved review has a verdict.';
  end if;
  if v_snap is not null and (v_snap ->> 'verdict') is distinct from v_verdict then
    return 'The verdict differs from the snapshot''s.';
  end if;
  if v_disc <> (v_verdict = 'discretionary') then
    return 'A discretionary trade''s verdict is Discretionary.';
  end if;
  if (p -> 'aPlus')::boolean and v_verdict <> 'ok' then
    return 'Only a trade within the rules can be A+.';
  end if;

  -- Every rule the snapshot names is one of the model's own.
  if v_snap is not null then
    for x in
      select r.value as rule from pg_catalog.jsonb_array_elements(v_snap -> 'groups') g, pg_catalog.jsonb_array_elements(g.value -> 'rules') r
    loop
      if (x.rule ->> 'id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         or not exists (select 1 from public.rules where id = (x.rule ->> 'id')::uuid and model_id = v_model and user_id = p_me) then
        return 'The snapshot names a rule this model doesn''t have.';
      end if;
    end loop;
  end if;

  -- Each result matches the snapshot; reasons are one short line; each rule once.
  for x in select value v from pg_catalog.jsonb_array_elements(p -> 'results') loop
    if pg_catalog.jsonb_typeof(x.v) <> 'object' or (x.v ->> 'ruleId') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      return 'Bad payload';
    end if;
    if (x.v ->> 'ruleId')::uuid = any (v_ids) then
      return 'A rule is graded twice.';
    end if;
    v_ids := v_ids || (x.v ->> 'ruleId')::uuid;
    select r.value as rule into y
    from pg_catalog.jsonb_array_elements(coalesce(v_snap -> 'groups', '[]')) g, pg_catalog.jsonb_array_elements(g.value -> 'rules') r
    where r.value ->> 'id' = x.v ->> 'ruleId';
    if not found or (x.v ->> 'result') not in ('met', 'missed', 'na') or (y.rule ->> 'result') is distinct from (x.v ->> 'result') then
      return 'A rule''s result differs from the snapshot''s.';
    end if;
    if pg_catalog.jsonb_typeof(x.v -> 'reason') not in ('null', 'string')
       or (pg_catalog.jsonb_typeof(x.v -> 'reason') = 'string' and (pg_catalog.char_length(x.v ->> 'reason') not between 1 and 500 or (x.v ->> 'reason') ~ '[\r\n\v\f\u0085\u2028\u2029]')) then
      return 'A reason is one line of up to 500 characters.';
    end if;
  end loop;

  -- Tags: your own, live, each once, on this trade's model (or allowed with no model).
  if pg_catalog.jsonb_array_length(p -> 'tagIds') > 50
     or (select pg_catalog.count(distinct e.value) from pg_catalog.jsonb_array_elements_text(p -> 'tagIds') e) <> pg_catalog.jsonb_array_length(p -> 'tagIds') then
    return 'Up to 50 tags, each once.';
  end if;
  for x in select value v from pg_catalog.jsonb_array_elements_text(p -> 'tagIds') loop
    if x.v !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      return 'Bad payload';
    end if;
    select tg.value, tg.archived_at, tg.no_model, c.no_model as c_no_model, c.archived_at as c_archived into y
    from public.tags tg join public.tag_categories c on c.id = tg.category_id and c.user_id = p_me
    where tg.id = x.v::uuid and tg.user_id = p_me;
    if not found then
      return 'A tag isn''t in your tag library.';
    end if;
    if y.archived_at is not null or y.c_archived is not null then
      return pg_catalog.format('The tag "%s" is archived.', y.value);
    end if;
    if (v_model is null and not (y.no_model and y.c_no_model)) or (v_model is not null and not public.models_tag_in_scope(p_me, x.v::uuid, v_model)) then
      return pg_catalog.format('The tag "%s" doesn''t apply to this trade''s model.', y.value);
    end if;
  end loop;
  -- A missed rule's Mistakes tag is on the trade (core adds it by itself).
  for x in
    select r.mistake_tag_id, tg.value from pg_catalog.jsonb_array_elements(p -> 'results') e
    join public.rules r on r.id = (e.value ->> 'ruleId')::uuid and r.user_id = p_me
    join public.tags tg on tg.id = r.mistake_tag_id and tg.user_id = p_me and tg.archived_at is null
    where e.value ->> 'result' = 'missed' and r.mistake_tag_id is not null
  loop
    if not (p -> 'tagIds') ? x.mistake_tag_id::text then
      return pg_catalog.format('A missed rule adds the Mistakes tag "%s".', x.value);
    end if;
  end loop;

  if pg_catalog.jsonb_typeof(p -> 'emotion') not in ('null', 'string')
     or (pg_catalog.jsonb_typeof(p -> 'emotion') = 'string' and (p ->> 'emotion') not in ('Calm', 'Focused', 'Confident', 'Patient', 'Anxious', 'Frustrated', 'Impatient', 'FOMO', 'Overconfident', 'Fearful', 'Tired', 'Bored')) then
    return 'That emotion isn''t one of the twelve.';
  end if;
  if pg_catalog.jsonb_typeof(p -> 'seconds') not in ('null', 'number')
     or (pg_catalog.jsonb_typeof(p -> 'seconds') = 'number' and ((p ->> 'seconds')::numeric <> pg_catalog.trunc((p ->> 'seconds')::numeric) or (p ->> 'seconds')::numeric not between 0 and 86400)) then
    return 'The time taken is out of range.';
  end if;
  return null;
end;
$$;

-- Save a review in one transaction, replacing any earlier one (Q136). p_rev is the trade's rev.
-- Returns the trade's new rev.
create function public.save_review(p jsonb, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  t public.trades;
  problem text;
  v_trade uuid;
  v_model uuid;
  v_snap jsonb;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p is null or p_rev is null or pg_catalog.jsonb_typeof(p) <> 'object' then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trades:' || me::text, 0));
  if (p ->> 'tradeId') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into t from public.trades where id = (p ->> 'tradeId')::uuid and user_id = me for update;
    if found and t.rev <> p_rev then
      raise exception 'Changed elsewhere' using errcode = '40001';
    end if;
  end if;
  problem := public.review_problem(me, p);
  if problem = 'Bad payload' then
    raise exception 'Bad payload' using errcode = '22023';
  elsif problem = 'Trade not found' then
    raise exception 'Trade not found' using errcode = 'P0002';
  elsif problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  v_trade := t.id;
  v_model := case when pg_catalog.jsonb_typeof(p -> 'modelId') = 'null' then null else (p ->> 'modelId')::uuid end;
  v_snap := case when pg_catalog.jsonb_typeof(p -> 'snapshot') = 'object' then p -> 'snapshot' else null end;

  -- The model and flag graded on become the trade's (Q133); the guard below lets only this through.
  perform pg_catalog.set_config('chartemis.grading', 'on', true);
  update public.trades set model_id = v_model, discretionary = (p -> 'discretionary')::boolean, rev = rev + 1, updated_at = now()
  where id = v_trade returning rev into v_rev;
  perform pg_catalog.set_config('chartemis.grading', 'off', true);

  delete from public.trade_reviews where trade_id = v_trade and user_id = me;
  insert into public.trade_reviews (trade_id, user_id, model_id, discretionary, snapshot, score_passed, score_total, score_basis, verdict, a_plus, emotion, seconds)
  values (
    v_trade, me, v_model, (p -> 'discretionary')::boolean, v_snap,
    (v_snap -> 'score' ->> 'passed')::integer, (v_snap -> 'score' ->> 'total')::integer, v_snap -> 'score' ->> 'basis',
    p ->> 'verdict', (p -> 'aPlus')::boolean,
    case when pg_catalog.jsonb_typeof(p -> 'emotion') = 'string' then p ->> 'emotion' end,
    case when pg_catalog.jsonb_typeof(p -> 'seconds') = 'number' then (p ->> 'seconds')::integer end
  );
  insert into public.trade_rule_results (trade_id, user_id, rule_id, result, reason)
  select v_trade, me, (e.value ->> 'ruleId')::uuid, e.value ->> 'result',
    case when pg_catalog.jsonb_typeof(e.value -> 'reason') = 'string' then e.value ->> 'reason' end
  from pg_catalog.jsonb_array_elements(p -> 'results') e;
  delete from public.trade_tags where trade_id = v_trade and user_id = me;
  insert into public.trade_tags (trade_id, user_id, tag_id)
  select v_trade, me, e.value::uuid from pg_catalog.jsonb_array_elements_text(p -> 'tagIds') e;
  return v_rev;
end;
$$;

-- The grading panel's stop for a trade with no R. Returns the trade's new rev.
create function public.set_trade_stop(p_id uuid, p_stop numeric, p_risk numeric, p_r numeric, p_planned_r numeric, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  t public.trades;
  v_be numeric;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_id is null or p_rev is null or p_stop is null or p_risk is null or p_r is null then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if p_stop = 'NaN' or p_risk = 'NaN' or p_r = 'NaN' or p_planned_r = 'NaN' or p_stop <= 0 or p_risk <= 0 or p_stop >= 1000000000 or p_risk >= 1000000000
     or pg_catalog.abs(p_r) >= 1000000 or (p_planned_r is not null and (p_planned_r <= 0 or p_planned_r >= 1000000)) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trades:' || me::text, 0));
  select * into t from public.trades where id = p_id and user_id = me for update;
  if not found then
    raise exception 'Trade not found' using errcode = 'P0002';
  end if;
  if t.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if t.archived_at is not null then
    raise exception 'This trade is archived. Restore it to change it.' using errcode = '23514';
  end if;
  if t.trade_type <> 'live' or t.net is null then
    raise exception 'Only a live trade takes a stop here.' using errcode = '23514';
  end if;
  if t.r_status not in ('no-stop', 'invalid-stop') then
    raise exception 'This trade already has its stop.' using errcode = '23514';
  end if;
  select breakeven_r into v_be from public.accounts where id = t.account_id and user_id = me and status = 'active';
  if not found then
    raise exception 'This account is archived. Restore it to add or change its trades.' using errcode = '23514';
  end if;
  if (t.direction = 'long' and p_stop >= t.entry) or (t.direction = 'short' and p_stop <= t.entry) then
    raise exception 'The stop must be on the loss side of the entry.' using errcode = '23514';
  end if;
  if pg_catalog.abs(p_r - t.net / p_risk) > 0.000001 * greatest(1, pg_catalog.abs(p_r)) then
    raise exception 'R must equal net ÷ risk.' using errcode = '23514';
  end if;
  if p_planned_r is not null and t.target is null then
    raise exception 'Planned R needs a target.' using errcode = '23514';
  end if;
  update public.trades set
    stop = p_stop, no_stop = false, risk = p_risk, r = p_r, r_status = 'ok', planned_r = p_planned_r,
    result = case when pg_catalog.abs(p_r) <= v_be + 1e-9 then 'breakeven' when p_r > 0 then 'win' else 'loss' end,
    hand_edited = true, rev = rev + 1, updated_at = now()
  where id = t.id returning rev into v_rev;
  return v_rev;
end;
$$;

-- The Mistakes tag a risk above your cap adds (Q120), or none. Returns the settings' new rev.
create function public.set_risk_cap_tag(p_tag uuid, p_rev integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s public.trading_settings;
  problem text;
  v_rev integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_rev is null then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  select * into s from public.trading_settings where user_id = me for update;
  if not found then
    raise exception 'Save your Risk settings first.' using errcode = '23514';
  end if;
  if s.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;
  if p_tag is not null then
    -- A Mistakes tag of yours, not archived; its model scope is checked when a trade is graded.
    select case
      when not exists (select 1 from public.tags tg join public.tag_categories c on c.id = tg.category_id and c.user_id = me
                       where tg.id = p_tag and tg.user_id = me and c.kind = 'mistakes') then 'Pick a tag from your Mistakes category.'
      when exists (select 1 from public.tags where id = p_tag and user_id = me and archived_at is not null) then 'That tag is archived.'
    end into problem;
    if problem is not null then
      raise exception '%', problem using errcode = '23514';
    end if;
  end if;
  if s.risk_cap_mistake_tag_id is not distinct from p_tag then
    return s.rev;
  end if;
  update public.trading_settings set risk_cap_mistake_tag_id = p_tag, rev = rev + 1 where user_id = me returning rev into v_rev;
  return v_rev;
end;
$$;

-- Q134: new closes on a graded trade keep its review, marked so the page can nudge a re-grade.
create function public.trade_reviews_closes_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.trade_reviews set closes_changed = true where trade_id = new.trade_id and user_id = new.user_id and not closes_changed;
  return null;
end;
$$;
create trigger trade_legs_closes_changed after insert on public.trade_legs
  for each row execute function public.trade_reviews_closes_changed();

-- Q135: once graded, a trade's model and flag change only through save_review.
create function public.trades_graded_model_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (old.model_id is distinct from new.model_id or old.discretionary is distinct from new.discretionary)
     and pg_catalog.current_setting('chartemis.grading', true) is distinct from 'on'
     and exists (select 1 from public.trade_reviews r where r.trade_id = old.id) then
    raise exception 'This trade is graded: change its model by grading it again.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger trades_graded_model_guard before update of model_id, discretionary on public.trades
  for each row execute function public.trades_graded_model_guard();

create or replace function public.undo_import(p_import_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  imp public.imports;
  x record;
  prev public.trades;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trades:' || me::text, 0));
  select * into imp from public.imports where id = p_import_id and user_id = me for update;
  if not found then
    raise exception 'Import not found' using errcode = 'P0002';
  end if;
  if imp.undone_at is not null then
    raise exception 'This import is already undone.' using errcode = '23514';
  end if;
  if exists (select 1 from public.imports where user_id = me and undone_at is null and seq > imp.seq) then
    raise exception 'Only the newest import can be undone.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.accounts where id = imp.account_id and user_id = me and status = 'active') then
    raise exception 'This account is archived. Restore it to add or change its trades.' using errcode = '23514';
  end if;
  -- A trade the import created and you changed since (a stop typed in, MAE and MFE, 0020, or a grade, 0021) would be lost.
  if exists (select 1 from public.trades where import_id = imp.id and user_id = me and (hand_edited or mae is not null or mfe is not null or exists (select 1 from public.trade_reviews r where r.trade_id = trades.id))
             and id not in (select (e.value -> 'trade' ->> 'id')::uuid from pg_catalog.jsonb_array_elements(imp.restore) e)) then
    raise exception 'A trade from this import was changed since. Undo isn''t possible.' using errcode = '23514';
  end if;
  for x in select value v from pg_catalog.jsonb_array_elements(imp.restore) loop
    prev := pg_catalog.jsonb_populate_record(null::public.trades, x.v -> 'trade');
    if (select rev from public.trades where id = prev.id) is distinct from prev.rev + 1 then
      raise exception 'A trade this import added closes to was changed since. Undo isn''t possible.' using errcode = '23514';
    end if;
  end loop;
  -- Trades it created (and their fills) go.
  delete from public.trades where import_id = imp.id and user_id = me and id not in (
    select (e.value -> 'trade' ->> 'id')::uuid from pg_catalog.jsonb_array_elements(imp.restore) e);
  -- Trades it added closes to are put back, fills and all.
  for x in select value v from pg_catalog.jsonb_array_elements(imp.restore) loop
    prev := pg_catalog.jsonb_populate_record(null::public.trades, x.v -> 'trade');
    delete from public.trade_legs where trade_id = prev.id and user_id = me;
    update public.trades t set
      instrument_id = prev.instrument_id, symbol = prev.symbol, model_id = prev.model_id, discretionary = prev.discretionary,
      direction = prev.direction, trade_type = prev.trade_type,
      opened_at = prev.opened_at, closed_at = prev.closed_at, entry = prev.entry, exit = prev.exit, lots = prev.lots,
      stop = prev.stop, target = prev.target, no_stop = prev.no_stop, risk = prev.risk, gross = prev.gross,
      commission = prev.commission, swap = prev.swap, net = prev.net, r = prev.r, r_status = prev.r_status,
      result = prev.result, pips = prev.pips, planned_r = prev.planned_r, session = prev.session, "window" = prev."window",
      rev = t.rev + 1, updated_at = now()
    where t.id = prev.id and t.user_id = me;
    insert into public.trade_legs (id, user_id, trade_id, account_id, side, at, price, lots, commission, swap, dedupe_key, import_id, sort)
    select l.id, me, l.trade_id, l.account_id, l.side, l.at, l.price, l.lots, l.commission, l.swap, l.dedupe_key, l.import_id, l.sort
    from pg_catalog.jsonb_populate_recordset(null::public.trade_legs, x.v -> 'legs') l;
  end loop;
  update public.imports set undone_at = now() where id = imp.id;
end;
$$;

revoke execute on function
  public.review_problem(uuid, jsonb),
  public.trade_reviews_closes_changed(),
  public.trades_graded_model_guard()
from public, anon, authenticated;
revoke execute on function
  public.save_review(jsonb, integer),
  public.set_trade_stop(uuid, numeric, numeric, numeric, numeric, integer),
  public.set_risk_cap_tag(uuid, integer),
  public.undo_import(uuid)
from public, anon;
grant execute on function
  public.save_review(jsonb, integer),
  public.set_trade_stop(uuid, numeric, numeric, numeric, numeric, integer),
  public.set_risk_cap_tag(uuid, integer),
  public.undo_import(uuid)
to authenticated;
