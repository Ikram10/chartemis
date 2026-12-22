# Setting up the news calendar (once, about 15 minutes)

Ikram does this on **production**. The job then runs by itself around 05:00 UTC each day.

1. **Make two random values** in a password manager: 32 letters and digits each, no symbols. Call them *calendar password* and *cron secret*.
2. **Give the calendar its login.** In Supabase, open the production project → SQL Editor and run this with your calendar password. Don't save the query.
   `alter role calendar_writer with login password 'YOUR-CALENDAR-PASSWORD';`
   This role can only replace the calendar. It can't read or change your journal.
3. **Copy the connection string.** Supabase → **Connect** → **Transaction pooler** (port 6543). In it, change the user `postgres.<project ref>` to `calendar_writer.<project ref>`, put in the calendar password, and add `?sslmode=require` at the end.
4. **Add three variables in Vercel** → the Chartemis project → Settings → Environment Variables, for **Production** only, marked sensitive:

   | Name | Value |
   |---|---|
   | `CALENDAR_DB_URL` | the connection string from step 3 |
   | `CRON_SECRET` | the cron secret |
   | `CALENDAR_CONTACT_EMAIL` | an email address of yours. The US statistics office refuses requests without one |

5. **Redeploy:** Vercel → Deployments → the newest production one → ⋯ → Redeploy. New variables only reach a new deployment.
6. **Run it once:** Vercel → Settings → Cron Jobs → `/api/cron/economic-events` → Run. Its log lists each source with `ok: true`.
7. **Check:** Today → Prepare shows this week's releases.

If one source says `ok: false`, the others still work. Note its name and error.

## If the database falls asleep
Supabase pauses a free project after about a week of low activity, and emails first. The daily job should help keep it awake, but Supabase doesn't promise that.

- The sign-in page says when it is asleep. Open the project in Supabase and resume it.
- Supabase's own pages disagree on how long a paused project can be resumed: one says 90 days, another a year. Treat it as 90 days, and keep your weekly backups (`docs/backup.md`).
- Staging sleeps more often. Wake it before running a migration there.
