-- 0010: Q89 covers fees, resets and payouts too. An archived account's transactions can't be
-- added, changed or removed until the account is restored (rules audit, 24 Nov 2026).

create function public.guard_archived_prop_transactions()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_account uuid := coalesce(new.account_id, old.account_id);
  target_user uuid := coalesce(new.user_id, old.user_id);
begin
  if exists (select 1 from public.accounts a where a.id = target_account and a.user_id = target_user and a.status = 'archived')
     or (tg_op = 'UPDATE' and exists (select 1 from public.accounts a where a.id = old.account_id and a.user_id = old.user_id and a.status = 'archived')) then
    raise exception 'Archived account' using errcode = '23514';
  end if;
  return coalesce(new, old);
end;
$$;

revoke execute on function public.guard_archived_prop_transactions() from public, anon, authenticated;

create trigger prop_transactions_guard_archived before insert or update or delete on public.prop_transactions
  for each row execute function public.guard_archived_prop_transactions();
