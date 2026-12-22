-- Removes everything speed_data_add.sql added, and nothing else. STAGING ONLY.
--
--   pnpm exec supabase db query --remote -f supabase/scripts/speed_data_remove.sql
--
-- It takes the "Speed test" account only if it still trades just the SPEEDTEST instrument, so an account of
-- yours with that name is safe. Deleting the account takes its trades, fills, grades and tags with it.

do $remove$
declare
  acc uuid;
  a uuid;
begin
  select x.id, x.user_id into acc, a from public.accounts x where x.name = 'Speed test'
    and exists (select 1 from public.trades t where t.account_id = x.id and t.symbol = 'SPEEDTEST')
    and not exists (select 1 from public.trades t where t.account_id = x.id and t.symbol <> 'SPEEDTEST');
  if acc is null then raise exception 'REFUSED: no speed test data here'; end if;
  delete from public.accounts x where x.id = acc;
  delete from public.models m where m.user_id = a and m.slug = 'speed-test' and m.name = 'Speed test';
  delete from public.tag_categories c where c.user_id = a and c.label = 'Speed test';
  delete from public.instruments i where i.user_id = a and i.symbol = 'SPEEDTEST';
end;
$remove$;

select 'SPEED_DATA REMOVED' as result, count(*) as trades_left from public.trades t where t.symbol = 'SPEEDTEST';
