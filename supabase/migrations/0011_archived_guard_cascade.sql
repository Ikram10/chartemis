-- 0011: removing a whole user still works when they have an archived account with fees or payouts
-- (rules audit, 24 Nov 2026). The 0010 guard refused every delete on an archived account's
-- transactions, including the cascade from auth.users. A cascade runs inside the foreign key's own
-- trigger, so it is one trigger level deeper than a direct delete; only the direct delete is refused.

create or replace function public.guard_archived_prop_transactions()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_account uuid := coalesce(new.account_id, old.account_id);
  target_user uuid := coalesce(new.user_id, old.user_id);
begin
  if tg_op = 'DELETE' and pg_catalog.pg_trigger_depth() > 1 then
    return old;
  end if;
  if exists (select 1 from public.accounts a where a.id = target_account and a.user_id = target_user and a.status = 'archived')
     or (tg_op = 'UPDATE' and exists (select 1 from public.accounts a where a.id = old.account_id and a.user_id = old.user_id and a.status = 'archived')) then
    raise exception 'Archived account' using errcode = '23514';
  end if;
  return coalesce(new, old);
end;
$$;

revoke execute on function public.guard_archived_prop_transactions() from public, anon, authenticated;
