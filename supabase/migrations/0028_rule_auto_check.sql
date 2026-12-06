-- 0028: auto-checked rules, opt in per rule (V1.1 P1-10, v1-trader-review F5).
--
-- - A rule can say which fact the grading panel checks for you: 'stop' (the trade has a usable stop),
--   'risk-cap' (its risk is within your cap) or 'window' (it opened inside one of your execution
--   windows). The panel pre-fills Met or Missed from that fact; you still confirm, and the grade's
--   snapshot keeps what you saved (non-negotiable 3), so the column never changes a past grade.
-- - Null = checked by hand, as every rule was before. Info rules are never graded, so never
--   auto-checked: a rule turned into Info drops its auto-check (trigger), so apply_model_ops (0015)
--   keeps working unchanged.
-- - One small definer function writes the column. It doesn't take or bump the rule's rev: it is one
--   field no other edit touches (as set_risk_cap_tag in 0021), so a rules-editor save never conflicts.
-- - duplicate_model and apply_setup (0015) don't copy it: a copy starts checked by hand.

alter table public.rules
  add column auto_check text check (auto_check in ('stop', 'risk-cap', 'window')),
  add constraint rules_auto_check_not_info check (kind <> 'info' or auto_check is null);

create function public.rules_clear_auto_check()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind = 'info' then
    new.auto_check := null;
  end if;
  return new;
end;
$$;

create trigger rules_clear_auto_check before insert or update of kind on public.rules
  for each row execute function public.rules_clear_auto_check();

revoke execute on function public.rules_clear_auto_check() from public, anon, authenticated;

-- Set or clear one rule's auto-check. Refused on an Info rule, an archived rule or an archived model.
create function public.set_rule_auto_check(p_rule uuid, p_auto_check text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  r record;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_rule is null or (p_auto_check is not null and p_auto_check not in ('stop', 'risk-cap', 'window')) then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  select ru.kind, ru.archived_at as rule_archived, m.archived_at as model_archived, g.archived_at as group_archived
    into r
    from public.rules ru
    join public.models m on m.id = ru.model_id and m.user_id = me
    join public.rule_groups g on g.id = ru.group_id and g.user_id = me
   where ru.id = p_rule and ru.user_id = me
   for update of ru;
  if not found then
    raise exception 'That rule isn''t yours, or it was deleted.' using errcode = 'P0002';
  end if;
  if r.model_archived is not null then
    raise exception 'This model is archived. Restore it to change its rules.' using errcode = '23514';
  end if;
  if r.group_archived is not null then
    raise exception 'Restore the group to change its rules.' using errcode = '23514';
  end if;
  if r.rule_archived is not null then
    raise exception 'This rule is archived.' using errcode = '23514';
  end if;
  if r.kind = 'info' and p_auto_check is not null then
    raise exception 'An Info rule isn''t graded, so it can''t be checked for you.' using errcode = '23514';
  end if;
  update public.rules set auto_check = p_auto_check where id = p_rule and user_id = me;
end;
$$;

revoke execute on function public.set_rule_auto_check(uuid, text) from public, anon;
grant execute on function public.set_rule_auto_check(uuid, text) to authenticated;
