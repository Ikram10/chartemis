-- 0036 Execution stars (12 Dec 2026; Ikram approved the lab on PR #146 and the Codex review W2).
--
-- The trader's own optional 1-5 rating of a trade's execution, never its result. It is saved with the
-- grade by save_review and replaced with it (Q136); it never changes the verdict, the score, A+ or
-- Discipline. A grade saved before 0036 reads as not rated.
--
-- - trade_reviews.execution_stars: smallint, null or 1-5 (a table check).
-- - save_review: same signature; reads an optional `executionStars` key (absent or null = none) and
--   refuses anything but a whole number 1-5 in core's words (`EXECUTION_STARS_PROBLEM`). A client
--   from before 0036 sends no key and saves an unrated grade. Grants are unchanged by
--   `create or replace` (definer, signed-in execute only, from 0021).

alter table public.trade_reviews
  add column execution_stars smallint check (execution_stars is null or execution_stars between 1 and 5);

create or replace function public.save_review(p jsonb, p_rev integer)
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
  v_be numeric;
  st jsonb;
  v_stop numeric;
  v_risk numeric;
  v_r numeric;
  v_planned numeric;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p is null or p_rev is null or pg_catalog.jsonb_typeof(p) is distinct from 'object' or coalesce(p ->> 'tradeId', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trades:' || me::text, 0));
  select * into t from public.trades where id = (p ->> 'tradeId')::uuid and user_id = me for update;
  if not found then
    raise exception 'Trade not found' using errcode = 'P0002';
  end if;
  if t.rev <> p_rev then
    raise exception 'Changed elsewhere' using errcode = '40001';
  end if;

  -- The panel's stop, when the trade had none.
  st := p -> 'stop';
  if st is not null and pg_catalog.jsonb_typeof(st) <> 'null' then
    if pg_catalog.jsonb_typeof(st) is distinct from 'object'
       or pg_catalog.jsonb_typeof(st -> 'stop') is distinct from 'number' or pg_catalog.jsonb_typeof(st -> 'risk') is distinct from 'number'
       or pg_catalog.jsonb_typeof(st -> 'r') is distinct from 'number' or coalesce(pg_catalog.jsonb_typeof(st -> 'plannedR'), '') not in ('null', 'number') then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    v_stop := (st ->> 'stop')::numeric;
    v_risk := (st ->> 'risk')::numeric;
    v_r := (st ->> 'r')::numeric;
    v_planned := case when pg_catalog.jsonb_typeof(st -> 'plannedR') = 'number' then (st ->> 'plannedR')::numeric end;
    if v_stop <= 0 or v_risk <= 0 or v_stop >= 1000000000 or v_risk >= 1000000000 or pg_catalog.abs(v_r) >= 1000000
       or (v_planned is not null and (v_planned <= 0 or v_planned >= 1000000)) then
      raise exception 'Bad payload' using errcode = '22023';
    end if;
    if t.archived_at is not null then
      raise exception 'This trade is archived. Restore it to grade it.' using errcode = '23514';
    end if;
    if t.trade_type <> 'live' or t.net is null then
      raise exception 'Only a live trade is graded.' using errcode = '23514';
    end if;
    if t.r_status not in ('no-stop', 'invalid-stop') then
      raise exception 'This trade already has its stop.' using errcode = '23514';
    end if;
    select breakeven_r into v_be from public.accounts where id = t.account_id and user_id = me and status = 'active';
    if not found then
      raise exception 'This account is archived. Restore it to add or change its trades.' using errcode = '23514';
    end if;
    if (t.direction = 'long' and v_stop >= t.entry) or (t.direction = 'short' and v_stop <= t.entry) then
      raise exception 'The stop must be on the loss side of the entry.' using errcode = '23514';
    end if;
    if pg_catalog.abs(v_r - t.net / v_risk) > 0.000001 * greatest(1, pg_catalog.abs(v_r)) then
      raise exception 'R must equal net ÷ risk.' using errcode = '23514';
    end if;
    if v_planned is not null and (t.target is null or (t.direction = 'long' and t.target <= t.entry) or (t.direction = 'short' and t.target >= t.entry)) then
      raise exception 'Planned R needs a target on the profit side.' using errcode = '23514';
    end if;
    update public.trades set
      stop = v_stop, no_stop = false, risk = v_risk, r = v_r, r_status = 'ok', planned_r = v_planned,
      result = case when pg_catalog.abs(v_r) <= v_be + 1e-9 then 'breakeven' when v_r > 0 then 'win' else 'loss' end,
      hand_edited = true, updated_at = now()
    where id = t.id;
    select * into t from public.trades where id = t.id;
  end if;

  problem := public.review_problem(me, p);
  if problem = 'Bad payload' then
    raise exception 'Bad payload' using errcode = '22023';
  elsif problem = 'Trade not found' then
    raise exception 'Trade not found' using errcode = 'P0002';
  elsif problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  -- Execution stars (0036): optional; absent or null is none, else a whole number 1 to 5.
  if coalesce(pg_catalog.jsonb_typeof(p -> 'executionStars'), 'null') not in ('null', 'number')
     or (pg_catalog.jsonb_typeof(p -> 'executionStars') = 'number'
         and ((p ->> 'executionStars')::numeric <> pg_catalog.trunc((p ->> 'executionStars')::numeric) or (p ->> 'executionStars')::numeric not between 1 and 5)) then
    raise exception 'Execution stars are a whole number from 1 to 5.' using errcode = '23514';
  end if;
  v_trade := t.id;
  v_model := case when pg_catalog.jsonb_typeof(p -> 'modelId') = 'string' then (p ->> 'modelId')::uuid end;
  v_snap := case when pg_catalog.jsonb_typeof(p -> 'snapshot') = 'object' then p -> 'snapshot' end;

  -- The model and flag graded on become the trade's (Q133); the guard below lets only this through.
  perform pg_catalog.set_config('chartemis.grading', 'on', true);
  update public.trades set model_id = v_model, discretionary = (p -> 'discretionary')::boolean, rev = rev + 1, updated_at = now()
  where id = v_trade returning rev into v_rev;
  perform pg_catalog.set_config('chartemis.grading', 'off', true);

  delete from public.trade_reviews where trade_id = v_trade and user_id = me;
  insert into public.trade_reviews (trade_id, user_id, model_id, discretionary, snapshot, score_passed, score_total, score_basis, verdict, a_plus, emotion, execution_stars, seconds,
                                    graded_r, graded_net, graded_lots, graded_closed_at)
  values (
    v_trade, me, v_model, (p -> 'discretionary')::boolean, v_snap,
    (v_snap -> 'score' ->> 'passed')::integer, (v_snap -> 'score' ->> 'total')::integer, v_snap -> 'score' ->> 'basis',
    p ->> 'verdict', (p -> 'aPlus')::boolean,
    case when pg_catalog.jsonb_typeof(p -> 'emotion') = 'string' then p ->> 'emotion' end,
    case when pg_catalog.jsonb_typeof(p -> 'executionStars') = 'number' then (p ->> 'executionStars')::numeric::smallint end,
    case when pg_catalog.jsonb_typeof(p -> 'seconds') = 'number' then (p ->> 'seconds')::integer end,
    t.r, t.net, t.lots, t.closed_at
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
