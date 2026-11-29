-- Checks for migration 0025 (attachments). One DO block: it creates two throwaway users, runs every
-- check, then ALWAYS raises an exception, so Postgres rolls everything back (Storage rows included).
--
-- Run against staging:
--   pnpm exec supabase db query --remote --yes -f supabase/tests/attachments_rls.sql
--
-- The command therefore always ends in an error. PASS = the message is ALL_CHECKS_PASSED.
-- Stored files are simulated with storage.objects rows (inserted as postgres, except where the Storage
-- policies themselves are checked); no real file is uploaded and Storage rows are never deleted here.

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
  f_free uuid;
  f_trade uuid;
  n1 uuid := gen_random_uuid();
  n2 uuid := gen_random_uuid();
  nt uuid := gen_random_uuid();
  x1 uuid := gen_random_uuid();
  x2 uuid := gen_random_uuid();
  xd uuid := gen_random_uuid();
  xn uuid := gen_random_uuid();
  x0 uuid := gen_random_uuid();
  x3 uuid := gen_random_uuid();
  x4 uuid := gen_random_uuid();
  x5 uuid := gen_random_uuid();
  good jsonb;
  body jsonb := '{"type":"doc","content":[{"type":"paragraph"}]}';
  p text;
  paths text[];
  n integer;
  ok boolean;
  msg text;
  tc record;
  owner_trade jsonb;
begin
  insert into auth.users (id, email) values
    (a, 'rls-check-a-' || a || '@example.invalid'),
    (b, 'rls-check-b-' || b || '@example.invalid');

  -- Catalog: the private bucket, the Storage policies, the tables select-only, the RPCs for signed-in users only.
  if not exists (select 1 from storage.buckets where id = 'attachments' and not public and file_size_limit = 10485760
                 and allowed_mime_types @> array['image/png', 'image/jpeg'] and cardinality(allowed_mime_types) = 2) then
    raise exception 'FAILED: the attachments bucket is missing, public, or allows other files';
  end if;
  if (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
      and policyname in ('Users add reserved attachments in their own folder', 'Users read their own attachments', 'Users remove their own unrecorded attachments')
      and roles = '{authenticated}' and coalesce(qual, with_check) like '%foldername%' and coalesce(qual, with_check) like '%auth.uid()%') <> 3 then
    raise exception 'FAILED: the three Storage policies are not own-folder, signed-in only';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Users add reserved attachments in their own folder' and with_check like '%attachment_uploads%')
     or not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Users remove their own unrecorded attachments' and qual like '%attachments%') then
    raise exception 'FAILED: uploads are not tied to a reservation, or recorded files can be removed around the app';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like '%attachments%' and cmd = 'UPDATE') then
    raise exception 'FAILED: an attachment file can be overwritten';
  end if;
  for tc in select unnest(array['public.attachments', 'public.attachment_uploads']) t loop
    if not (select relrowsecurity from pg_class where oid = tc.t::regclass)
       or exists (select 1 from pg_policies where schemaname = 'public' and tablename = split_part(tc.t, '.', 2) and (cmd <> 'SELECT' or roles <> '{authenticated}' or qual not like '%auth.uid()%'))
       or has_table_privilege('authenticated', tc.t, 'insert') or has_table_privilege('authenticated', tc.t, 'update')
       or has_table_privilege('authenticated', tc.t, 'delete') or has_table_privilege('anon', tc.t, 'select')
       or has_table_privilege('anon', tc.t, 'insert') then
      raise exception 'FAILED: % is not select-only with RLS for its own rows', tc.t;
    end if;
  end loop;
  if exists (select 1 from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
             where ns.nspname = 'public' and pr.proname in ('attachment_owner_problem', 'attachment_owner', 'trades_attachment_guard')
               and (has_function_privilege('authenticated', pr.oid, 'execute') or has_function_privilege('anon', pr.oid, 'execute'))) then
    raise exception 'FAILED: a 0025 helper can be run by users';
  end if;
  if (select count(*) from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
      where ns.nspname = 'public' and pr.proname in ('reserve_attachment', 'register_attachment', 'delete_attachment', 'delete_note', 'empty_note_trash')
        and has_function_privilege('authenticated', pr.oid, 'execute') and not has_function_privilege('anon', pr.oid, 'execute')
        and pr.prosecdef and pr.proconfig @> array['search_path=""']) <> 5 then
    raise exception 'FAILED: the 5 RPCs are not definer functions open to signed-in users only';
  end if;

  -- A's trades, a note of A's and a trade note.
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
  perform public.ensure_notebook();
  select id into f_free from public.note_folders where kind = 'free';
  select id into f_trade from public.note_folders where kind = 'trade';
  perform public.save_note(n1, jsonb_build_object('folder_id', f_free, 'trade_id', null, 'title', 'N', 'body', body), 0);
  perform public.save_note(n2, jsonb_build_object('folder_id', f_free, 'trade_id', null, 'title', 'N2', 'body', body), 0);
  perform public.save_note(nt, jsonb_build_object('folder_id', f_trade, 'trade_id', t1, 'title', '', 'body', body), 0);
  owner_trade := jsonb_build_object('kind', 'trade', 'id', t1);

  -- Storage: a file goes only to a reserved path in your own folder.
  ok := false;
  begin
    insert into storage.objects (bucket_id, name, owner_id, metadata) values ('attachments', a || '/' || x0 || '.png', a::text, '{"mimetype":"image/png","size":1}');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: A wrote a file to a path nobody reserved'; end if;
  ok := false;
  begin
    insert into storage.objects (bucket_id, name, owner_id, metadata) values ('attachments', b || '/' || x0 || '.png', a::text, '{"mimetype":"image/png","size":1}');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: A wrote a file into B''s folder'; end if;
  p := public.reserve_attachment(x1, 'png', owner_trade);
  if p is distinct from a || '/' || x1 || '.png' then raise exception 'FAILED: the reserved path is %', p; end if;
  insert into storage.objects (bucket_id, name, owner_id, metadata) values ('attachments', p, a::text, '{"mimetype":"image/png","size":1000}');

  -- Register: the reserved file, on A's trade; the reservation is used up.
  perform public.register_attachment(x1, 'png', owner_trade);
  if (select count(*) from public.attachments where id = x1 and trade_id = t1 and size_bytes = 1000 and mime = 'image/png') <> 1
     or exists (select 1 from public.attachment_uploads where id = x1) then
    raise exception 'FAILED: the attachment was not recorded, or its reservation stayed';
  end if;

  -- Refusals, in core's words (each upload reserved first).
  perform public.reserve_attachment(x2, 'jpg', owner_trade);
  perform public.reserve_attachment(xd, 'png', owner_trade);
  perform public.reserve_attachment(xn, 'png', owner_trade);
  perform public.reserve_attachment(x0, 'png', owner_trade);
  perform set_config('role', 'postgres', true);
  insert into storage.objects (bucket_id, name, owner_id, metadata) values
    ('attachments', a || '/' || x2 || '.jpg', a::text, '{"mimetype":"image/png","size":1000}'),
    ('attachments', a || '/' || xd || '.png', b::text, '{"mimetype":"image/png","size":1000}'),
    ('attachments', a || '/' || xn || '.png', a::text, '{"mimetype":"image/png","size":10485761}');
  perform set_config('role', 'authenticated', true);
  for tc in select * from (values
      ('no file', x0, 'png', owner_trade, 'The screenshot didn''t upload. Try again.'),
      ('a file uploaded by someone else', xd, 'png', owner_trade, 'The screenshot didn''t upload. Try again.'),
      ('a PNG named .jpg', x2, 'jpg', owner_trade, 'A screenshot is a PNG or JPG image.'),
      ('over 10 MB', xn, 'png', owner_trade, 'A screenshot is at most 10 MB.'),
      ('no owner kind', x2, 'jpg', '{"id":"x"}'::jsonb, 'A screenshot belongs to a trade, a day or a note.'),
      ('a bad day', x2, 'jpg', '{"kind":"day","id":"2026-02-31"}'::jsonb, 'A screenshot belongs to a trade, a day or a note.'),
      ('a day far ahead', x2, 'jpg', '{"kind":"day","id":"2999-01-01"}'::jsonb, 'A screenshot belongs to a trade, a day or a note.')
    ) c(name, id, ext, owner, message)
  loop
    msg := null;
    begin
      perform public.register_attachment(tc.id, tc.ext, tc.owner);
    exception when check_violation then msg := sqlerrm; end;
    if msg is distinct from tc.message then raise exception 'FAILED: % (%)', tc.name, msg; end if;
  end loop;
  for tc in select * from (values
      ('register the same id again', 'register', x1, 'png', owner_trade),
      ('register with no reservation', 'register', gen_random_uuid(), 'png', owner_trade),
      ('register for another owner than reserved', 'register', x2, 'jpg', jsonb_build_object('kind', 'trade', 'id', t2)),
      ('another extension', 'register', x1, 'gif', owner_trade),
      ('reserve an id in use', 'reserve', x1, 'png', owner_trade),
      ('reserve on a trade that isn''t yours', 'reserve', gen_random_uuid(), 'png', jsonb_build_object('kind', 'trade', 'id', gen_random_uuid())),
      ('reserve on a trade''s note', 'reserve', gen_random_uuid(), 'png', jsonb_build_object('kind', 'note', 'id', nt))
    ) c(name, fn, id, ext, owner)
  loop
    ok := false;
    begin
      if tc.fn = 'register' then perform public.register_attachment(tc.id, tc.ext, tc.owner);
      else perform public.reserve_attachment(tc.id, tc.ext, tc.owner); end if;
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: % was not a bad payload', tc.name; end if;
  end loop;

  -- 20 on one owner at most (pending reservations count); 900 MB in all.
  perform set_config('role', 'postgres', true);
  insert into public.attachments (id, user_id, trade_id, path, mime, size_bytes)
  select g, a, t1, a || '/' || g || '.png', 'image/png', 1000 from (select gen_random_uuid() g from generate_series(1, 15)) s;
  perform set_config('role', 'authenticated', true);
  msg := null;
  begin
    perform public.reserve_attachment(gen_random_uuid(), 'png', owner_trade);
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This already has 20 screenshots, the most there can be.' then raise exception 'FAILED: a 21st screenshot (%)', msg; end if;
  perform set_config('role', 'postgres', true);
  insert into public.attachments (id, user_id, day, path, mime, size_bytes)
  select g, a, date '2026-01-01' + i, a || '/' || g || '.png', 'image/png', 10485760 from (select gen_random_uuid() g, i from generate_series(1, 85) i) s;
  perform set_config('role', 'authenticated', true);
  msg := null;
  begin
    perform public.reserve_attachment(gen_random_uuid(), 'png', jsonb_build_object('kind', 'note', 'id', n1));
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'Your screenshots use 900 MB, the most there can be. Delete some first.' then raise exception 'FAILED: over 900 MB (%)', msg; end if;
  perform set_config('role', 'postgres', true);
  delete from public.attachments where user_id = a and id <> x1;
  delete from public.attachment_uploads where user_id = a;

  -- A day, a note and a second trade take screenshots too; a trashed note doesn't.
  perform set_config('role', 'authenticated', true);
  perform public.reserve_attachment(x3, 'png', jsonb_build_object('kind', 'day', 'id', '2026-11-19'));
  perform public.reserve_attachment(x4, 'png', jsonb_build_object('kind', 'note', 'id', n2));
  perform public.reserve_attachment(x5, 'png', jsonb_build_object('kind', 'trade', 'id', t2));
  perform set_config('role', 'postgres', true);
  insert into storage.objects (bucket_id, name, owner_id, metadata) values
    ('attachments', a || '/' || x3 || '.png', a::text, '{"mimetype":"image/png","size":10}'),
    ('attachments', a || '/' || x4 || '.png', a::text, '{"mimetype":"image/png","size":10}'),
    ('attachments', a || '/' || x5 || '.png', a::text, '{"mimetype":"image/png","size":10}');
  perform set_config('role', 'authenticated', true);
  perform public.register_attachment(x3, 'png', jsonb_build_object('kind', 'day', 'id', '2026-11-19'));
  perform public.register_attachment(x4, 'png', jsonb_build_object('kind', 'note', 'id', n2));
  perform public.register_attachment(x5, 'png', jsonb_build_object('kind', 'trade', 'id', t2));
  perform public.set_note_trashed(n1, true, 1);
  ok := false;
  begin
    perform public.reserve_attachment(gen_random_uuid(), 'png', jsonb_build_object('kind', 'note', 'id', n1));
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAILED: a screenshot joined a trashed note'; end if;

  -- Deleting a note for good returns its screenshots' paths (the rows go with it).
  perform public.set_note_trashed(n2, true, 1);
  paths := public.delete_note(n2, 2);
  if paths is distinct from array[a || '/' || x4 || '.png'] or exists (select 1 from public.attachments where id = x4) then
    raise exception 'FAILED: delete_note returned % or kept the row', paths;
  end if;
  if (public.empty_note_trash() ->> 'deleted')::int <> 1 then raise exception 'FAILED: empty_note_trash count'; end if;

  -- Undo import (any delete of the trade) is refused while it has screenshots.
  perform set_config('role', 'postgres', true);
  msg := null;
  begin
    delete from public.trades where id = t1;
  exception when check_violation then msg := sqlerrm; end;
  if msg is distinct from 'This import has a trade with screenshots, so it can''t be undone. Delete its screenshots first.' then
    raise exception 'FAILED: a trade with screenshots was deleted (%)', msg;
  end if;

  -- B sees none of A's, can't read A's files, can't reserve on or register to A's trade, can't delete A's rows.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  if exists (select 1 from public.attachments) or exists (select 1 from public.attachment_uploads) or exists (select 1 from storage.objects where bucket_id = 'attachments') then
    raise exception 'FAILED: B can see A''s attachments, reservations or files';
  end if;
  for tc in select * from (values
      ('reserve on A''s trade', format('select public.reserve_attachment(%L, ''png'', %L::jsonb)', gen_random_uuid(), owner_trade)),
      ('register A''s file', format('select public.register_attachment(%L, ''png'', %L::jsonb)', x1, owner_trade))
    ) c(name, stmt)
  loop
    ok := false;
    begin
      execute tc.stmt;
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAILED: B could %', tc.name; end if;
  end loop;
  ok := false;
  begin
    perform public.delete_attachment(x1);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: B deleted A''s attachment'; end if;

  -- A deletes: the path comes back; again is gone; then the trade can go.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  p := public.delete_attachment(x1);
  if p is distinct from a || '/' || x1 || '.png' then raise exception 'FAILED: delete returned %', p; end if;
  ok := false;
  begin
    perform public.delete_attachment(x1);
  exception when no_data_found then ok := true; end;
  if not ok then raise exception 'FAILED: a deleted attachment was deleted again'; end if;
  perform set_config('role', 'postgres', true);
  delete from public.trades where id = t1;

  -- Anon reads nothing.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '', true);
  ok := false;
  begin
    select count(*) into n from public.attachments;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAILED: anon could read attachments'; end if;

  -- Removing a user takes their rows with them, past the guard on t2 (which still has a screenshot).
  perform set_config('role', 'postgres', true);
  delete from auth.users where id in (a, b);
  if exists (select 1 from public.attachments where user_id in (a, b)) or exists (select 1 from public.attachment_uploads where user_id in (a, b))
     or exists (select 1 from public.trades where user_id in (a, b)) then
    raise exception 'FAILED: attachments survived their user';
  end if;

  raise exception 'ALL_CHECKS_PASSED';
end;
$test$;
