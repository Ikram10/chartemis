-- Staging only (yokatzhdpnitpztameqq), after Ikram approves. Never run on production.
-- Run as a single transaction. Keep the original migration history as an audit record.
-- After commit run trades_rls.sql from the staging stack with the revised 0037 checks.
begin;
lock table public.trades in share row exclusive mode;
do $guard$
begin
  if (select max(version) from supabase_migrations.schema_migrations) is distinct from '0039'
     or (select md5(array_to_string(statements, E'\n')) from supabase_migrations.schema_migrations
         where version = '0037') is distinct from '4603d57566edda285820ceb33ef05fd1' then
    raise exception 'Expected staging at 0039 with the original 0037';
  end if;
  -- Old hand edits and deliberate confirmations cannot be distinguished retrospectively.
  if exists (select 1 from public.trades where source <> 'manual' and hand_edited and stop_source = 'typed') then
    raise exception 'Review ambiguous imported stops before reconciling staging';
  end if;
end;
$guard$;

drop function public.confirm_trade_stops(uuid[]);
create function public.confirm_trade_stops(p_stops jsonb, p_import uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  n integer;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if pg_catalog.jsonb_typeof(p_stops) is distinct from 'array' then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_array_length(p_stops) not between 1 and 500 then
    raise exception 'Bad payload' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trades:' || me::text, 0));
  -- Only a usable stop on a live trade of an active account, outside an archived session: an
  -- invalid stop never reads as confirmed, and an archived account or session keeps its trades.
  update public.trades t set stop_source = 'typed', updated_at = now()
  from pg_catalog.jsonb_to_recordset(p_stops) as expected(id uuid, rev integer, position_id text, stop numeric)
  where t.user_id = me and t.source = 'ctrader' and t.stop is not null and t.r_status = 'ok' and t.trade_type = 'live'
    and t.archived_at is null and t.stop_source = 'inferred'
    and (
      (p_import is null and t.id = expected.id and t.rev = expected.rev)
      or (p_import is not null and t.position_id = expected.position_id and t.stop = expected.stop
          and exists (select 1 from public.trade_legs l where l.trade_id = t.id and l.user_id = me
                      and l.import_id = p_import and l.dedupe_key is not null))
    )
    and exists (select 1 from public.accounts a where a.id = t.account_id and a.user_id = me and a.status = 'active')
    and not exists (select 1 from public.backtest_sessions s where s.id = t.backtest_session_id and s.archived_at is not null);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.confirm_trade_stops(jsonb, uuid) from public, anon;
grant execute on function public.confirm_trade_stops(jsonb, uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
