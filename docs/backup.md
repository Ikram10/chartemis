# Backups and restoring them

Supabase's free plan keeps no backups, so the copy you download is the only one.

## Each week
1. Open **Settings → Backup** and press **Download backup**. The Dashboard reminds you once the last one is over a week old.
2. Move the file to a folder that isn't in this repository, such as `C:\Backups\Chartemis`. The repository is public.
3. Back on the page, press **It's saved**. Until you do, the next file includes its screenshots again.
4. Keep every file. Each has all your rows, but only the screenshots added since the last backup you marked as saved in that browser.

**Not in a backup:** the sign-in list and the news calendar.

## Restoring to a new Supabase project
A restore only goes into an empty database. It never merges with a journal that is already there.

1. In Supabase, create a new project and keep its database password. The free plan allows two active projects, and staging and production are two: pause staging first if both are running.
2. From the repository, point the CLI at it and run the migrations:
   `pnpm exec supabase link --project-ref <new project ref>`, then `pnpm exec supabase db push`
3. In its SQL editor, let yourself in, using your own address:
   `insert into public.allowlist (email) values ('you@example.com');`
4. Turn on Google sign-in, as on the old project:
   - Google Cloud → your OAuth client → add `https://<new project ref>.supabase.co/auth/v1/callback` to its redirect addresses.
   - Supabase → Authentication → Providers → Google: the same client ID and secret.
   - Authentication → URL configuration: the app's address and its `/auth/callback`.
   - Authentication → Hooks → Before User Created: `public.hook_before_user_created`.
5. In Vercel, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the new project and deploy again.
6. Sign in to the app once, and add nothing.
7. Run `pnpm restore C:\Backups\Chartemis`. It asks for four things and stores none of them:
   - the database connection string (Supabase → Connect → Session pooler)
   - the project address
   - the project's secret key (Settings → API keys)
   - the email you sign in with
8. Type `restore` when it asks. Every row goes in together or not at all, and each is compared with the backup.
9. Set up the news calendar again for the new project (its login, and `CALENDAR_DB_URL` in Vercel).
10. Link the CLI back to staging: `pnpm exec supabase link --project-ref yokatzhdpnitpztameqq`

If it stops while uploading screenshots, run it again: no rows are added until every screenshot is in.

## For agents
- `apps/web/src/lib/backup/format.ts` lists every table in load order. A migration that adds a table with `user_id` must add it there: `e2e/real-db/backup.spec.ts` fails until it does.
- `apps/web/scripts/restore.mjs` is the tested part and `restore-backup.mjs` asks the questions. Only Ikram runs it.
