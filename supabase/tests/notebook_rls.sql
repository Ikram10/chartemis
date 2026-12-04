-- Checks for migration 0024 (the Notebook). One DO block: it creates two throwaway users, runs every
-- check, then ALWAYS raises an exception, so Postgres rolls everything back.
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/notebook_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.

do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  ta uuid := gen_random_uuid();
  acc uuid := gen_random_uuid();
  inst uuid := gen_random_uuid();
  mdl uuid := gen_random_uuid();
  t1 uuid := gen_random_uuid();
  t2 uuid := gen_random_uuid();
  n3 uuid := gen_random_uuid();
  nt2 uuid := gen_random_uuid();
  snap text;
  n1 uuid := gen_random_uuid();
  n2 uuid := gen_random_uuid();
  nt uuid := gen_random_uuid();
  fc uuid := gen_random_uuid();
  tpl_day uuid := gen_random_uuid();
  tpl_note uuid := gen_random_uuid();
  f_trade uuid;
  f_day uuid;
  f_recap uuid;
  f_free uuid;
  good jsonb;
  body jsonb := '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Waited for the M15 close."}]}]}';
  v integer;
  vt integer;
  n integer;
  ok boolean;
  msg text;
  tc record;
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');

  -- Catalog: RLS on, select-only, helpers closed, the RPCs for signed-in users only.
  if (select count(*) from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
      where ns.nspname = 'public' and c.relname in ('templates', 'note_folders', 'notes') and c.relrowsecurity) <> 3 then
    raise exception 'FAILED: a 0024 table is missing or has RLS off';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('templates', 'note_folders', 'notes') and cmd <> 'SELECT') then
    raise exception 'FAILED: a 0024 table has a write policy';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('templates', 'note_folders', 'notes')
             and (roles <> '{authenticated}' or qual not like '%auth.uid()%')) then
    raise exception 'FAILED: a 0024 read policy is not signed-in users reading their own rows';
  end if;
  for tc in select unnest(array['public.templates', 'public.note_folders', 'public.notes']) t loop
    if has_table_privilege('authenticated', tc.t, 'insert') or has_table_privilege('authenticated', tc.t, 'update')
      or has_table_privilege('authenticated', tc.t, 'delete') or has_table_privilege('anon', tc.t, 'select')
      or has_table_privilege('anon', tc.t, 'insert') or has_table_privilege('anon', tc.t, 'update') or has_table_privilege('anon', tc.t, 'delete') then
      raise exception 'FAILED: % can be written by users, or read by anon', tc.t;
    end if;
  end loop;
  if exists (
    select 1 from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
    where ns.nspname = 'public' and pr.proname in ('note_body_problem', 'note_body_text', 'note_title_problem', 'folder_name_problem', 'template_problem', 'trades_note_guard')
      and (has_function_privilege('authenticated', pr.oid, 'execute') or has_function_privilege('anon', pr.oid, 'execute'))
  ) then
    raise exception 'FAILED: a 0024 helper can be run by users';
  end if;
  if (select count(*) from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
      where ns.nspname = 'public'
        and pr.proname in ('ensure_notebook', 'save_note', 'set_note_favorite', 'set_note_trashed', 'delete_note', 'empty_note_trash',
                           'save_note_folder', 'delete_note_folder', 'save_template', 'delete_template')
        and has_function_privilege('authenticated', pr.oid, 'execute') and not has_function_privilege('anon', pr.oid, 'execute')
        and pr.prosecdef and pr.proconfig @> array['search_path=""']) <> 10 then
    raise exception 'FAILED: the 10 RPCs are not definer functions open to signed-in users only';
  end if;
  -- 0024 also takes back service_role's default write rights on the shared calendar.
  if has_table_privilege('service_role', 'public.economic_events', 'delete') or has_table_privilege('service_role', 'public.economic_events', 'truncate')
     or has_table_privilege('service_role', 'public.economic_events', 'insert') or has_table_privilege('service_role', 'public.economic_events', 'update') then
    raise exception 'FAILED: service_role can still write economic_events';
  end if;

  -- A's account, instrument and model, for one trade.
  insert into public.account_types (id, user_id, name) values (ta, a, 'Evaluation');
  insert into public.accounts (id, user_id, account_type_id, name, currency, initial_balance, base_balance, start_date)
    values (acc, a, ta, 'A account', 'USD', 100000, 100000, '2026-11-01');
  insert into public.instruments (id, user_id, symbol, label, asset_class, pip_size, pip_value_kind, pip_value_amount)
    values (inst, a, 'EURUSD', 'EUR/USD', 'forex', 0.0001, 'fixed', 10);
  insert into public.models (id, user_id, name, slug) values (mdl, a, 'SLQ', 'slq');

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  good := jsonb_build_object(
    'id', t1, 'accountId', acc, 'instrumentId', inst, 'modelId', mdl, 'discretionary', false, 'direction', 'short',
    'tradeType', 'live', 'noStop', false, 'stop', 1.08525, 'target', 1.08225, 'entry', null, 'openedAt', null,
    'gross', 2000, 'net', 1950, 'risk', 1000, 'r', 1.95, 'rStatus', 'ok', 'plannedR', 2, 'pips', 20,
    'session', 'london', 'window', '8 - 9am',
    'legs', jsonb_build_array(
      jsonb_build_object('side', 'sell', 'at', '2026-11-19T08:42:00Z', 'price', 1.08425, 'lots', 10, 'commission', 25, 'swap', 0),
      jsonb_build_object('side', 'buy', 'at', '2026-11-19T09:57:00Z', 'price', 1.08225, 'lots', 10, 'commission', 25, 'swap', 0)));
  perform public.save_trade(good, 0);
  perform public.save_trade(good || jsonb_build_object('id', t2), 0);

  -- No direct writes.
  for tc in select * from (values
    ('note', 'insert into public.notes (id, user_id, folder_id, body) values (gen_random_uuid(), auth.uid(), gen_random_uuid(), ''{}'')'),
    ('folder', 'insert into public.note_folders (id, user_id, name, kind) values (gen_random_uuid(), auth.uid(), ''X'', ''custom'')'),
    ('template', 'insert into public.templates (id, user_id, name, kind, body) values (gen_random_uuid(), auth.uid(), ''X'', ''note'', '''')')
  ) c(name, stmt) loop
    ok := false;
    begin
      execute tc.stmt;
    exception when insufficient_privilege then ok := true; end;
    if not ok then raise exception 'FAILED: a % was written directly', tc.name; end if;
  end loop;

  -- The built-in folders, added once (Backtesting since 0027).
  perform public.ensure_notebook();
  perform public.ensure_notebook();
  if (select count(*) from public.note_folders) <> 5
     or (select array_agg(name order by sort) from public.note_folders) <> array['Trade Notes', 'Daily Journal', 'Sessions Recap', 'My notes', 'Backtesting'] then
    raise exception 'FAILED: ensure_notebook did not add the five folders exactly once';
  end if;
  select id into f_trade from public.note_folders where kind = 'trade';
  select id into f_day from public.note_folders where kind = 'day';
  select id into f_recap from public.note_folders where kind = 'recap';
  select id into f_free from public.note_folders where kind = 'free';

  -- Templates: added, edited, kind fixed; a day template on Daily Journal, a note template elsewhere.
  perform public.save_template(tpl_day, jsonb_build_object('name', 'Pre-Market Bias Memo', 'kind', 'day', 'body', 'PLAN', 'template_key', 'memo'), 0);
  v := public.save_template(tpl_note, jsonb_build_object('name', 'Star table', 'kind', 'note', 'body', 'Star | Result', 'template_key', null), 0);
  v := public.save_template(tpl_note, jsonb_build_object('name', 'Star table (mine)', 'kind', 'note', 'body', 'Star | Result | Reason', 'template_key', null), v);
  ok := false;
  begin
    perform public.save_template(tpl_note, jsonb_build_object('name', 'X', 'kind', 'day', 'body', '', 'template_key', null), v);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a template changed its kind'; end if;
  perform public.save_note_folder(f_day, jsonb_build_object('name', 'Daily Journal', 'default_template_id', tpl_day), 1);
  v := public.save_note_folder(f_trade, jsonb_build_object('name', 'Trade Notes', 'default_template_id', tpl_note), 1);
  for tc in select * from (values
      ('note template on Daily Journal', f_day, 'Daily Journal', tpl_note, 2, 'Daily Journal takes a day template; other folders take a note template.'),
      ('day template on Trade Notes', f_trade, 'Trade Notes', tpl_day, 2, 'Daily Journal takes a day template; other folders take a note template.'),
      ('a template on Sessions Recap', f_recap, 'Sessions Recap', tpl_note, 1, 'Daily Journal takes a day template; other folders take a note template.'),
      ('renaming a built-in folder', f_free, 'Scratch', null, 1, 'A built-in folder keeps its name.'),
      ('a blank name', f_free, '  ', null, 1, 'Name the folder.'),
      ('a two-line name', f_free, E'My\nnotes', null, 1, 'A folder name is one line of at most 60 characters.')
    ) c(name, id, fname, tpl, rev, message)
  loop
    msg := null;
    begin
      perform public.save_note_folder(tc.id, jsonb_build_object('name', tc.fname, 'default_template_id', tc.tpl), tc.rev);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.message then raise exception 'FAILED: % (%)', tc.name, msg; end if;
  end loop;
  for tc in select * from (values
      ('blank', '', 'x', 'Name the template.'),
      ('two lines', E'a\u2028b', 'x', 'A template name is one line of at most 80 characters.'),
      ('long body', 'T', repeat('x', 20001), 'A template is at most 20,000 characters.')
    ) c(name, tname, tbody, message)
  loop
    msg := null;
    begin
      perform public.save_template(gen_random_uuid(), jsonb_build_object('name', tc.tname, 'kind', 'note', 'body', tc.tbody, 'template_key', null), 0);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.message then raise exception 'FAILED: template % (%)', tc.name, msg; end if;
  end loop;

  -- Notes: your own note in My notes; a trade note, one per trade; nothing in Daily Journal or Sessions Recap.
  v := public.save_note(n1, jsonb_build_object('folder_id', f_free, 'trade_id', null, 'title', 'Lessons', 'body', body), 0);
  if v <> 1 or (select body_text from public.notes where id = n1) <> 'Waited for the M15 close.' then
    raise exception 'FAILED: the first note save, or its search text';
  end if;
  vt := public.save_note(nt, jsonb_build_object('folder_id', f_trade, 'trade_id', t1, 'title', '', 'body', body), 0);
  -- The search text keeps document order: a list in the middle, a bold half-word stays one word.
  perform public.save_note(n3, jsonb_build_object('folder_id', f_free, 'trade_id', null, 'title', 'Order', 'body',
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"first"}]},{"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"second"}]}]}]},{"type":"paragraph","content":[{"type":"text","text":"Wai"},{"type":"text","text":"ted","marks":[{"type":"bold"}]}]}]}'::jsonb), 0);
  if (select body_text from public.notes where id = n3) <> 'first second Waited' then
    raise exception 'FAILED: the search text is out of order (%)', (select body_text from public.notes where id = n3);
  end if;
  perform public.set_note_trashed(n3, true, 1);
  perform public.delete_note(n3, 2);
  -- An empty trade note on t2 (no text, no title) doesn't stop Undo.
  perform public.save_note(nt2, jsonb_build_object('folder_id', f_trade, 'trade_id', t2, 'title', '', 'body', '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb), 0);
  for tc in select * from (values
      ('a second note on the trade', gen_random_uuid(), f_trade, t1, 'This trade already has a note. Reload to open it.'),
      ('a note in Daily Journal', gen_random_uuid(), f_day, null::uuid, 'Daily Journal and Sessions Recap notes are written on Today.'),
      ('a note in Sessions Recap', gen_random_uuid(), f_recap, null::uuid, 'Daily Journal and Sessions Recap notes are written on Today.'),
      ('a trade note in My notes', gen_random_uuid(), f_free, t1, 'A trade note lives in Trade Notes, and only trade notes do.'),
      ('a plain note in Trade Notes', gen_random_uuid(), f_trade, null::uuid, 'A trade note lives in Trade Notes, and only trade notes do.')
    ) c(name, id, folder, trade, message)
  loop
    msg := null;
    begin
      perform public.save_note(tc.id, jsonb_build_object('folder_id', tc.folder, 'trade_id', tc.trade, 'title', '', 'body', body), 0);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.message then raise exception 'FAILED: % (%)', tc.name, msg; end if;
  end loop;
  -- Body and title refusals, in core's words.
  for tc in select * from (values
      ('not a doc', '{"type":"paragraph"}'::jsonb, 'Lessons', 'A note''s body is a document.'),
      ('an image', '{"type":"doc","content":[{"type":"image","attrs":{"src":"x"}}]}'::jsonb, 'Lessons', 'A note holds only text, headings, lists, quotes and code.'),
      ('a script link', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"x","marks":[{"type":"link","attrs":{"href":"javascript:alert(1)"}}]}]}]}'::jsonb, 'Lessons', 'Links must start with http://, https:// or mailto:.'),
      ('too long', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', repeat('x', 100001)))))), 'Lessons', 'A note is at most 100,000 characters.'),
      ('two-line title', body, E'a\nb', 'A title is one line of at most 200 characters.')
    ) c(name, doc, title, message)
  loop
    msg := null;
    begin
      perform public.save_note(n1, jsonb_build_object('folder_id', f_free, 'trade_id', null, 'title', tc.title, 'body', tc.doc), v);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.message then raise exception 'FAILED: % (%)', tc.name, msg; end if;
  end loop;
  for tc in select * from (values
      ('no key', jsonb_build_object('folder_id', f_free, 'title', '', 'body', body)),
      ('extra key', jsonb_build_object('folder_id', f_free, 'trade_id', null, 'title', '', 'body', body, 'x', 1)),
      ('folder not a uuid', jsonb_build_object('folder_id', 'x', 'trade_id', null, 'title', '', 'body', body)),
      ('moving to another trade', jsonb_build_object('folder_id', f_trade, 'trade_id', gen_random_uuid(), 'title', '', 'body', body))
    ) c(name, doc)
  loop
    ok := false;
    begin
      perform public.save_note(case when tc.name = 'moving to another trade' then nt else n1 end, tc.doc, case when tc.name = 'moving to another trade' then vt else v end);
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: % was not a bad payload', tc.name; end if;
  end loop;
  ok := false;
  begin
    perform public.save_note(n1, jsonb_build_object('folder_id', f_free, 'trade_id', null, 'title', 'x', 'body', body), v - 1 + 2);
  exception when serialization_failure then ok := true; end;
  if not ok then raise exception 'FAILED: a stale rev saved'; end if;

  -- Your folders: added, a note moved in, renamed; names unique; deleting moves notes to My notes.
  perform public.save_note_folder(fc, jsonb_build_object('name', 'Ideas', 'default_template_id', null), 0);
  msg := null;
  begin
    perform public.save_note_folder(gen_random_uuid(), jsonb_build_object('name', 'IDEAS', 'default_template_id', null), 0);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'You already have a folder with that name.' then raise exception 'FAILED: a duplicate folder name (%)', msg; end if;
  v := public.save_note(n1, jsonb_build_object('folder_id', fc, 'trade_id', null, 'title', 'Lessons', 'body', body), v);
  perform public.save_note_folder(fc, jsonb_build_object('name', 'Ideas & lessons', 'default_template_id', tpl_note), 1);
  msg := null;
  begin
    perform public.delete_note_folder(f_free, 1);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'A built-in folder can''t be deleted.' then raise exception 'FAILED: a built-in folder was deleted (%)', msg; end if;
  n := public.delete_note_folder(fc, 2);
  if n <> 1 or (select folder_id from public.notes where id = n1) <> f_free then
    raise exception 'FAILED: deleting a folder did not move its note to My notes';
  end if;
  v := v + 1;

  -- Favourite, trash (read only), restore, delete for good only from the trash, empty the trash.
  v := public.set_note_favorite(n1, true, v);
  if v <> public.set_note_favorite(n1, true, v) then raise exception 'FAILED: a repeated favourite changed the rev'; end if;
  msg := null;
  begin
    perform public.delete_note(n1, v);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Move the note to the trash first.' then raise exception 'FAILED: a note was deleted outside the trash (%)', msg; end if;
  v := public.set_note_trashed(n1, true, v);
  msg := null;
  begin
    perform public.save_note(n1, jsonb_build_object('folder_id', f_free, 'trade_id', null, 'title', 'x', 'body', body), v);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This note is in the trash. Restore it to change it.' then raise exception 'FAILED: a trashed note was changed (%)', msg; end if;
  v := public.set_note_trashed(n1, false, v);
  v := public.set_note_trashed(n1, true, v);
  perform public.delete_note(n1, v);
  perform public.save_note(n2, jsonb_build_object('folder_id', f_free, 'trade_id', null, 'title', 'Scratch', 'body', body), 0);
  perform public.set_note_trashed(n2, true, 1);
  -- (Two statements: one query would not see the function's own delete.)
  n := (public.empty_note_trash() ->> 'deleted')::int;
  if n <> 1 or exists (select 1 from public.notes where id in (n1, n2)) then
    raise exception 'FAILED: deleting from the trash';
  end if;

  -- A template in use: deleting it leaves its folder with none.
  perform public.delete_template(tpl_note, 2);
  if (select default_template_id from public.note_folders where id = f_trade) is not null then
    raise exception 'FAILED: a deleted template stayed a folder default';
  end if;

  -- A trade with a note can't be deleted while its user exists (Undo import).
  perform set_config('role', 'postgres', true);
  msg := null;
  begin
    delete from public.trades where id = t1;
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This import has a trade you wrote a note on, so it can''t be undone.' then
    raise exception 'FAILED: a trade with a note was deleted (%)', msg;
  end if;
  delete from public.trades where id = t2;
  if exists (select 1 from public.notes where id = nt2) then
    raise exception 'FAILED: an empty trade note stopped its trade being deleted, or survived it';
  end if;
  select format('%s|%s|%s|%s', (select rev from public.notes where id = nt), (select body_text from public.notes where id = nt),
                (select rev from public.note_folders where id = f_trade), (select rev from public.templates where id = tpl_day)) into snap;

  -- B sees nothing of A's, and can't touch it.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  if exists (select 1 from public.notes) or exists (select 1 from public.note_folders) or exists (select 1 from public.templates) then
    raise exception 'FAILED: B can read A''s notebook';
  end if;
  perform public.ensure_notebook();
  for tc in select * from (values
      ('save A''s note', format('select public.save_note(%L, %L::jsonb, 1)', nt, jsonb_build_object('folder_id', f_trade, 'trade_id', t1, 'title', '', 'body', body))),
      ('trash A''s note', format('select public.set_note_trashed(%L, true, 1)', nt)),
      ('rename A''s folder', format('select public.save_note_folder(%L, %L::jsonb, 2)', f_trade, jsonb_build_object('name', 'Trade Notes', 'default_template_id', null))),
      ('a note in A''s folder', format('select public.save_note(%L, %L::jsonb, 0)', gen_random_uuid(), jsonb_build_object('folder_id', f_free, 'trade_id', null, 'title', '', 'body', body))),
      ('a note with A''s id', format('select public.save_note(%L, %L::jsonb, 0)', nt, jsonb_build_object('folder_id', (select id from public.note_folders where kind = 'free'), 'trade_id', null, 'title', '', 'body', body))),
      ('delete A''s template', format('select public.delete_template(%L, 1)', tpl_day)),
      ('a note in B''s Trade Notes on A''s trade', format('select public.save_note(%L, %L::jsonb, 0)', gen_random_uuid(), jsonb_build_object('folder_id', (select id from public.note_folders where kind = 'trade'), 'trade_id', t1, 'title', '', 'body', body))),
      ('A''s template as B''s default', format('select public.save_note_folder(%L, %L::jsonb, 1)', (select id from public.note_folders where kind = 'trade'), jsonb_build_object('name', 'Trade Notes', 'default_template_id', tpl_note))),
      ('favourite A''s note', format('select public.set_note_favorite(%L, true, %s)', nt, vt)),
      ('delete A''s note', format('select public.delete_note(%L, %s)', nt, vt)),
      ('delete A''s folder', format('select public.delete_note_folder(%L, 1)', f_free)),
      ('edit A''s template', format('select public.save_template(%L, %L::jsonb, 1)', tpl_day, jsonb_build_object('name', 'X', 'kind', 'day', 'body', '', 'template_key', 'memo'))),
      ('a folder with A''s id', format('select public.save_note_folder(%L, %L::jsonb, 0)', f_trade, jsonb_build_object('name', 'Mine', 'default_template_id', null))),
      ('a template with A''s id', format('select public.save_template(%L, %L::jsonb, 0)', tpl_day, jsonb_build_object('name', 'Mine', 'kind', 'day', 'body', '', 'template_key', null)))
    ) c(name, stmt)
  loop
    ok := false;
    begin
      execute tc.stmt;
    exception when serialization_failure or invalid_parameter_value or no_data_found then ok := true; end;
    if not ok then raise exception 'FAILED: B could % ', tc.name; end if;
  end loop;

  -- A's rows are as they were.
  perform set_config('role', 'postgres', true);
  if format('%s|%s|%s|%s', (select rev from public.notes where id = nt), (select body_text from public.notes where id = nt),
            (select rev from public.note_folders where id = f_trade), (select rev from public.templates where id = tpl_day)) is distinct from snap then
    raise exception 'FAILED: B changed A''s rows';
  end if;

  -- Anon reads nothing.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '', true);
  ok := false;
  begin
    select count(*) into n from public.notes;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could read notes'; end if;

  -- Removing a user takes their notebook (and the trade with its note) with them.
  perform set_config('role', 'postgres', true);
  delete from auth.users where id in (a, b);
  if exists (select 1 from public.notes where user_id in (a, b)) or exists (select 1 from public.note_folders where user_id in (a, b))
     or exists (select 1 from public.templates where user_id in (a, b)) or exists (select 1 from public.trades where user_id in (a, b)) then
    raise exception 'FAILED: a notebook survived its user';
  end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
