-- Removes what speed_data_add.sql added, by its fixed ids. STAGING ONLY, and only through
-- `node supabase/scripts/speed-data.mjs remove`.
--
-- It refuses, and changes nothing, when anything it didn't add hangs off that data: another trade in the
-- account, a fill, a note, screenshot, draft or import, a session, a rule, a tag, or a trade elsewhere using them. A sample trade you edited counts too: its fills are new.

do $remove$
declare
  acc constant uuid := '5beed000-0000-4000-8000-000000000001';
  mdl constant uuid := '5beed000-0000-4000-8000-000000000002';
  inst constant uuid := '5beed000-0000-4000-8000-000000000003';
  cat constant uuid := '5beed000-0000-4000-8000-000000000004';
  tags constant uuid[] := array['5beed000-0000-4000-8000-000000000005', '5beed000-0000-4000-8000-000000000006'];
  added uuid[];
  c record;
  n integer;
begin
  if current_setting('chartemis.speed_data', true) is distinct from 'staging' then raise exception 'REFUSED: run this through supabase/scripts/speed-data.mjs'; end if;
  if not exists (select 1 from public.accounts x where x.id = acc) then raise exception 'REFUSED: no speed test data here'; end if;
  select array_agg(md5(acc::text || i)::uuid) into added from generate_series(1, 5000) i;

  -- Nothing can be attached while this runs: a new row has to lock the row it points at first.
  perform 1 from public.accounts x where x.id = acc for update;
  perform 1 from public.models x where x.id = mdl for update;
  perform 1 from public.instruments x where x.id = inst for update;
  perform 1 from public.tag_categories x where x.id = cat for update;
  perform 1 from public.tags x where x.id = any (tags) for update;
  perform 1 from public.trades x where x.account_id = acc or x.id = any (added) for update;

  -- Every column that can point at the data, whatever the table: only the rows added may.
  for c in
    select k.table_name as t, k.column_name as col from information_schema.columns k join information_schema.tables b on b.table_schema = k.table_schema and b.table_name = k.table_name and b.table_type = 'BASE TABLE'
    where k.table_schema = 'public' and k.udt_name = 'uuid' and k.column_name not in ('id', 'user_id')
  loop
    execute format('select count(*) from public.%I x where x.%I = any ($1)', c.t, c.col)
      || case c.t when 'trades' then ' and not (x.id = any ($2))' when 'trade_legs' then ' and not (x.trade_id = any ($2) and x.account_id = $3 and x.sort in (0, 1) and x.id = md5(x.trade_id::text || ''-'' || x.sort)::uuid)' when 'trade_reviews' then ' and not (x.trade_id = any ($2))'
           when 'trade_tags' then ' and not (x.trade_id = any ($2) and x.tag_id = any ($4))' when 'tags' then ' and not (x.id = any ($4))' else '' end
    into n using added || tags || array[acc, mdl, inst, cat], added, acc, tags;
    if n > 0 then raise exception 'REFUSED: % row(s) in %.% were added since; nothing was removed', n, c.t, c.col; end if;
  end loop;
  if exists (select 1 from public.trades t where t.id = any (added) and t.account_id <> acc) then raise exception 'REFUSED: a sample trade has moved to another account; nothing was removed'; end if;

  delete from public.accounts x where x.id = acc;
  delete from public.models x where x.id = mdl;
  delete from public.tag_categories x where x.id = cat;
  delete from public.instruments x where x.id = inst;
end;
$remove$;

select 'SPEED_DATA REMOVED' as result, count(*) as trades_left from public.trades t where t.account_id = '5beed000-0000-4000-8000-000000000001';
