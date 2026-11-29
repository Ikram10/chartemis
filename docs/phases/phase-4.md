# Phase 4 — Journal core

**Approved by Ikram on 26 Nov 2026.** Sub-phases 4A–4E, stacked; each ends with Ikram's staging test.

## Context
Phase 3R is live: user models, the tag library, per-user settings, accounts from blueprints, the grading lab (3R-iii) and Today with Getting started (3R-iv). Nothing in the database holds a trade yet. Every Trades, Trade page, Grade, Notebook, Progress and Today screen runs on the fixture month in `/lab`.

Phase 4 makes the journal real:
- **Trades in:** add trades by hand or by cTrader CSV import.
- **Trades reviewed:** grade them through the queue (per-trade snapshots), and journal the day.
- **Discipline tracked:** the Progress Tracker, and Today with real calendar events.

**Exit (master-plan §5):**
- re-importing a file adds 0 trades;
- totals match a hand calculation on 10 trades;
- the fixture month reproduces `fixtures.md`.

**Decided before this spec (26 Nov):**
- no price data (MAE/MFE are entered by hand; the running P&L is built from fills);
- no dollar index;
- the calendar comes from the official agency schedules;
- **`economic_events` is a shared table**, the second named exception to non-negotiable 4 (no `user_id`; read by signed-in users; written only by the job);
- the job runs on **Vercel Cron** (daily, `CRON_SECRET`, connecting as the `calendar_writer` role, which can only run `replace_economic_events`).

## Approach
**Stacked sub-phases, one branch and PR each**, following the 3R pattern. The approved Gate D and 3R lab screens are the design. So each sub-phase goes **core → migration (staging) → live pages**, with a lab capture only for screens that don't exist yet. Each ends with Ikram's staging test, then prod on his go-ahead.

**House style (from 0015–0017):**
- select-only tables with RLS;
- writes only through `security definer` functions with `auth.uid()` checks, an advisory lock, `rev` concurrency, NaN and line-break checks and payload caps;
- composite `(id, user_id)` foreign keys;
- a `supabase/tests/<area>_rls.sql` file per area that ends in `ALL_CHECKS_PASSED`;
- PGlite drift tests (core's wording = SQL's wording);
- `lib/<area>/{data,actions,mapping,input}.ts` with `loadForUser`, `requireUser`, and the shared `refused()`.

---

### 4A — Core extraction (`phase-4a-core`; no UI, no DB)
**Split (Ikram, 26 Nov 2026):** 4A-i moves the logic below into core (`phase-4a-core`); 4A-ii retires the old config (`phase-4a-ii-retire`, stacked). Q6 and Q115 decided the same day (handoff "Decided on 26 Nov (4A plan)").
Move the pure logic the lab proved into `packages/core`, driven by settings and never by templates or UK constants:
- **`trade/entry.ts`** (from `lab/trade-entry.ts`):
  - fill weighting, gross and net, planned R and required fields;
  - per-exit pip value (USD/CAD at each exit's rate), using the user's `Instrument` and the account's `breakeven_r`. The pip value must be in the account's currency (Q115); otherwise there is no R, a flag is shown, and Save asks for the pip value;
  - window and session through `deriveWindow` / `deriveSession`, in `settings.timeZone`;
  - missed trades as planned-only.
- **`import/ctrader.ts`** (from `lab/import-data.ts`):
  - `parseExport` (RFC 4180, the exact columns) and server time → the user's zone;
  - `groupTrades` by Position ID;
  - the de-dupe key (Position ID + close time + volume), close-by-close;
  - stop status (`given` / `needs-initial` / `none`, including moved stops);
  - holding a part still open until the position is fully closed;
  - **flagging a time that falls in a skipped DST hour as bad data** (23 Nov note).
- **`stats/`** (from `lab/reports-data.ts` and `trades-data.ts`):
  - `periodStats`, `expectancyR`, profit factor, average win/loss, `maxDrawdown` / `realisedPath` / `dailyDrawdowns`, `longestStreak` / `longestDayStreak`, `recoveryFactor`, `dayResult`;
  - **R is nullable in every aggregate**: a No stop trade, or one priced in another currency (Q115), is left out of R figures, never 0R (non-negotiable 2; 23 Nov note).
- **Progress:** `journalBy` takes the limit and the zone (no "07:00"/UK defaults).
- **Retire** `config/rubric.ts`, `config/taxonomy.ts`, `review/verdict.ts` and `config/rules.ts`'s `ModelId`/`Pair` once nothing reads them. The lab rebuilds the fixture screens on `models/*` and the London/NY templates. *(4A-ii, 26 Nov: done; the verdict reads core's words, "Within the rules" for a passing review.)*
- **Tests:** the fixture month through the new core reproduces `fixtures.md` (net +10.57R, 5W/3BE/4L, PF 3.54, Discipline 91, drawdown −1.15R); the import sample's preview (1 new / 11 skipped; first import 12 new / 6 needing an initial stop); boundary cases. rules-auditor after.
- **Questions closed here (26 Nov, Ikram):** Q6 (excursion check widened) and Q115 (a pip value names its currency; another account currency gives no R and a flag; Add trade asks for the pip value before Save).

### 4B — Trades in (`phase-4b-trades`; migration **0018**)
**Split (Ikram, 26 Nov 2026):**
- 4B-i: 0018, Add trade and the trade list;
- 4B-ii: the real cTrader import, Undo and Import history;
- 4B-iii: the trade page, MAE/MFE, Day and Week, and the Dashboard, challenge and Today cards on real trades. Split again (Ikram, 27 Nov): **4B-iii-a** the Dashboard, challenge and Today cards on real trades, core `accountLedger` (Q81, Q86) and Swap on Add trade (Q122), no migration; **4B-iii-b** the trade page with MAE/MFE (lab capture first, then `set_trade_excursion` in 0020; later Phase 4 migrations shift by one) and the Day and Week views.

**4B-iii-b plan (approved by Ikram, 27 Nov): two stacked PRs.**
- **4B-iii-b-1, the trade page and MAE/MFE (0020):**
  - lab first, for Checkpoint A: `/lab/trade/19-nov/excursion` (the MAE/MFE entry) and `/excursion/flag` (a value that breaks Q6);
  - core `trade/running.ts`: running P&L from the fills, first point minus commission and fees, last point the stored net;
  - core Q6 on every fill (`checkExcursionFills`; Q129);
  - the lab trade components take a plain trade view and links, so the app shares them;
  - `set_trade_excursion(id, rev, mae, mfe)` (own trade, not archived, not missed, stale rev, positive or null);
  - the real `/trades/[id]`: header with prev/next, Stats, Executions and the Running P&L pane. Strategy, Attachments, Chart and Notes stay hidden until 4C/4E (no "Soon"). *(Strategy live in 4C-ii, Notes in 4E-i, Attachments in 4E-ii; the chart waits for prices.)*
- **4B-iii-b-2, Day and Week (no migration; built 27 Nov, handoff "Done on 27 Nov (4B-iii-b-2)"):** `/trades/day` and `/trades/week` on real trades in your zone. The aside shows net over all time and the newest trade's month. The week's Discipline score (4C) and the journal icon (4D) stay hidden until real.
- **Questions at Checkpoint A:** Q128 (block Save on a typed MAE/MFE that breaks Q6, or save it with the flag) and Q129 (check against every fill, or the average exit).

Q81 and Q86 were decided the same day (handoff "Decided on 26 Nov (4B plan)").

**4B-iii-a built (27 Nov; details in the handoff "Done on 27 Nov (4B-iii-a so far)"):** core `accountLedger` (balance from the **base** balance, Q94/Q96; a payout counts before a reset on the same date; a payout or reset dated today moves the day start), the Dashboard KPI row, challenge and Today cards on real trades, Swap on Add trade (Q122), reads paged up to 5000 rows, and "couldn't be read" on a failed read. Due at its staging test: **Q124–Q127**.
- **Tables:**
  - `instruments.pip_value_currency` (Q115; default USD, shown on Settings → Instruments);
  - `trades`: account, instrument, model (optional), discretionary, direction, `trade_type` live/missed/sample, planned stop/target, risk, gross, commission, swap, net, **`r` nullable**, result, session, window, MAE/MFE (hand-entered), `source`, `import_id`, `dedupe_key` unique per account, `rev`;
  - `trade_legs`: side, time, price, lots, commission, swap;
  - `imports`: file name, counts, created_at, undone_at.
- **Functions:**
  - `save_trade`: idempotent on its id; rejects a stop on the wrong side; derived fields recomputed in SQL or checked against core;
  - `import_trades` (one transaction: new trades plus closes added to existing ones);
  - `undo_import` (newest only);
  - `set_trade_archived` (no hard delete while reviewed).
- **Guards:** **`delete_model` refuses a model that trades or reviews use** (the 0015 note). Archived accounts are refused.
- **Pages:**
  - `/trades` (Table in 4B-i; Day and Week in 4B-iii-b; on the approved components, fed by `lib/trades`);
  - `/trades/[id]` (Stats, Executions, the hand-entered MAE/MFE with the excursion flag, the running P&L from fills);
  - `/add-trade` (incl. missed);
  - `/import` (upload, preview, initial stops, done, undo; a position still partly open joins later, and holding it waits for the cTrader API, V2, Q123);
  - Settings → Import history becomes real.
  - The sidebar shows Trades and Add trade.
  - The Dashboard KPIs, calendar and challenge cards read real trades: balance, day-start balance and trading days from trades.
  - Today's "Can still lose today" uses the realised balance as equity (no prices in Phase 4).
- **Lab first only for new screens:** the MAE/MFE entry and a missed-trade row.
- **Questions closed here (26 Nov, Ikram):**
  - Q81: payouts lower the balance, a reset restarts it at initial, fees never change it (built from the base balance, Q94/Q96; Q124 asks whether a reset should use initial);
  - Q86: a payout lowers the equity peak by the same amount.
- **Tests:**
  - `trades_rls.sql`;
  - PGlite drift for the save checks;
  - e2e: import → re-import adds 0, Undo; 10 hand-checked trades.

### 4C — Grading live (`phase-4c-grading`; migration **0021**, since 0019 became "imported trades wait for their model" (4B-ii) and 0020 `set_trade_excursion` (4B-iii-b))
- **Tables:**
  - `trade_reviews`: model_id, `snapshot jsonb` (`GradeSnapshot` schema 1 with `riskPct` / `r` / `riskCapPct`), score, verdict, A+ flag, emotion, graded_at;
  - `trade_rule_results` (rule_id, result, reason);
  - `trade_tags` (tag_id; scope checked against the trade's model, **tag ids, not values**);
  - the Q120 Risk setting: `trading_settings.risk_cap_mistake_tag_id`.
- **Function:** `save_review` (one transaction: snapshot, results, tags and the auto Mistakes tags). The snapshot is built by core `snapshotOf`; SQL checks its shape and that rule ids belong to the model.
- **Pages:**
  - `/grade` (the 3R-iii queue: ungraded trades, newest first) and `/grade/[tradeId]` (the panel; the store becomes a server-backed draft);
  - the trade page's Strategy tab reads the snapshot;
  - the Models Trades tab and rule cost read real reviews;
  - the Today card shows the grading count.
- **Question due here:** **Q87** (is the drawdown risk cut on realised or floating equity?), because `riskCapPct`'s `reducedRisk` now comes from real equity.

**4C plan (approved by Ikram, 27 Nov): two stacked PRs.**
- **4C-i:** 0021 (`trade_reviews`: one per trade, model, discretionary, snapshot, score, verdict, A+, emotion, seconds taken; `trade_rule_results`; `trade_tags` by tag id; `trading_settings.risk_cap_mistake_tag_id`; `save_review`), the real `/grade` queue and `/grade/[tradeId]` panel (the approved 3R-iii panel), Settings → Risk's risk-cap Mistakes tag.
- **4C-ii:** the trade page's Strategy tab, tags and A+ laurel, rubric stars in the trade tables, the Models Trades tab and rule cost, the week Discipline score and Today's grading count, all from stored reviews. Built 27 Nov (no migration; handoff "Done on 27 Nov (4C-ii)"): screens show the saved verdict, A+ and score basis; Discipline pooled (Q139); discretionary trades apart (Q140); the grading count on the Today card (no sidebar badge).
- **Decided (Ikram, 27 Nov):**
  - **Q133:** grading sets the trade's model and Discretionary flag (an import gets its model this way);
  - **Q134:** new closes merged onto a graded trade keep the review, marked "graded before new closes", with a nudge to re-grade; never deleted silently;
  - **Q135:** once graded, a trade's model changes only by re-grading (`save_trade` can't clear it);
  - **Q136:** re-grading replaces the review (one per trade in V1; the snapshot keeps what it was graded on);
  - **Q137:** the panel's draft stays in the browser (per trade, through a reload); the server is written once, on Save;
  - **Q87:** the drawdown risk cut is on realised equity in Phase 4 (no prices); revisit with price data;
  - **Q138:** the panel's pasted screenshot is hidden in the live app until attachments (4E). *(Shown from 4E-ii: it uploads at once.)*

### 4D — Today, calendar, Progress (`phase-4d-today`; migration **0022**)
**4D plan (approved by Ikram, 27 Nov): two stacked PRs.** 4D-i (Today, the day journal, Progress: 0022) then 4D-ii (the economic calendar: 0023); 4E becomes 0024. One journal per day across accounts; Progress results worked out on read, never stored (no `progress_checks` table in V1). 4D-i built 27 Nov (handoff "Done on 27 Nov (4D-i)").
- **Tables:**
  - `economic_events` (**shared**: source, source_id, title, currency, `at` timestamptz, time_basis, fetched_at; unique per source + source_id + at; 0023, 4D-ii);
  - `daily_entries` (date, account, plan, recap, mood, sleep, confidence, stage times, **plan_first_saved_at, never overwritten** (Q72), closed_at);
  - `progress_rules` and `progress_checks` (the five master-plan seeds, added by an idempotent step on first use, Q14).
- **Setup:** three server env vars on Vercel (`CRON_SECRET`, `CALENDAR_DB_URL` for the `calendar_writer` role, `CALENDAR_CONTACT_EMAIL`), plus `apps/web/vercel.json` with the daily cron (Hobby allows once a day). See "calendar_writer login" below.
- **Job:** `/api/cron/economic-events` (Vercel Cron daily, `CRON_SECRET`, connecting as `calendar_writer`, which can only run `replace_economic_events`). It parses BLS (ICS), BEA (ICS), Census (yearly list pages), the Fed Board calendar JSON (FOMC, minutes, Board speeches), the Bank of Canada (ICS), the ECB and StatCan, with titles written so the news catalogue's patterns match. Eurostat has no readable feed (decided 28 Nov: left out for now). A parser test per source, using saved sample files.
- **Pages:**
  - `/today` with Prepare (memo, the Today card, the event calendar with your news rules applied), Grade (→ `/grade`) and Close (mood, sleep, confidence, the day note, Close day);
  - `/progress` (heat map, today's rules, follow rates, editing the rules);
  - the Today card on the Dashboard gains events and yesterday's discipline.
- **Questions due here:** **Q37**, **Q38**, **Q39**, **Q40**, **Q42**, **Q116** (the news-rule edge cases) and **Q88**. *(All decided 28 Nov, below.)*

**4D-ii (Ikram approved the plan and every recommendation, 28 Nov 2026; branch `phase-4d-ii-calendar`, stacked on #53; migration 0023):**
- **Decided:**
  - **Writer:** a dedicated `calendar_writer` role with no table privileges, only EXECUTE on `replace_economic_events`; not the service-role key.
  - **Sources:** add the Bank of Canada's schedule (Q33's BoC warning). Fed speeches come from the Fed Board's calendar only (Board members; regional presidents are not covered).
  - **BLS:** the job identifies itself with a contact email (`CALENDAR_CONTACT_EMAIL`, set in Vercel only), as BLS's usage policy asks. BLS refused an anonymous fetch on 28 Nov; its sample stays synthetic until the first real run.
  - **Eurostat:** no readable feed (the page builds itself in the browser), so euro-area CPI and jobs warnings have no source yet; the calendar says so.
  - **Q37:** a CPI, NFP or FOMC release outside every session of yours blocks nothing and is shown as information (for Ikram's sessions it can't happen: US releases are 08:30 ET or later).
  - **Q38:** "close before high impact" fires at the cancel time (the earlier of the blocked session's start and release −15).
  - **Q116:** the cancel lead time applies to the ±15 min windows too.
  - **Q39:** euro-area figures only, not member states.
  - **Q42:** the Cleveland Fed median CPI is not CPI (BLS's feed doesn't carry it anyway).
  - **Q40:** the memo's News line reads "no entries X–Y" and has a warnings slot (audit_rubric v3.7 §3).
  - **Q88:** accepted as written: past −10%, risk flips at exactly −5% with no buffer.
- **Times:** BLS, BEA, Census, the Fed and the BoC publish times. The ECB (14:15 Frankfurt decision) and StatCan (The Daily at 08:30 Eastern) give dates only, so those carry `time_basis = 'usual'` and show "(usual time)".
- **Screens:** Today → Prepare has the week's Event calendar under the Today card (Mon–Fri in your zone; a weekend shows the coming week), listing only releases your news rules cover, with the rest counted. The Dashboard's Today card has "News today". Lab: `/lab/app-shell/day` (the sample week of 7 Dec) and `/lab/app-shell/today/news` (Wed 9 Dec).
- **calendar_writer login (manual, per project, on Ikram's go-ahead after 0023 is applied):**
  1. In `psql` as `postgres`: `password calendar_writer` (psql hashes it on your machine, so the password never travels or lands in logs), then `alter role calendar_writer login;`.
  2. `CALENDAR_DB_URL` = the transaction pooler (port 6543) with user `calendar_writer.<project-ref>` and that password. Staging's goes in Vercel Preview, prod's in Vercel Production.
  3. Rotate the same way: `password calendar_writer`, then update the Vercel variable.
  4. Cron runs only on Production deployments. To test on a preview, call the route once with `Authorization: Bearer <CRON_SECRET>`.

### 4E — Notebook and attachments (`phase-4e-notebook`; migrations **0024** and **0025**)
- **4E-i tables (0024):** `note_folders` (built-in trade/day/recap/free, plus custom), `notes` (rich text as JSON; trade_id for a trade note, no date: day notes read `daily_entries`), `templates` (yours, plain text, kind day or note; a default per folder).
- **4E-ii (0025):** `attachments` (owner trade/day/note, storage path, size, type) and a private bucket `attachments`, with `storage.objects` policies on the `<user_id>/…` prefix, PNG/JPG up to 10 MB (design-direction §2.6). Used by the grade panel's screenshot and the trade page's Attachments tab.
- **4E-ii as built (branch `phase-4e-ii-attachments`, after #56):** `reserve_attachment` first reserves the path (counted against both caps, valid for an hour, table `attachment_uploads`), and Storage accepts a file only at a reserved path of yours; the browser then uploads straight to that path; `register_attachment` checks the stored file (yours, in place, PNG or JPG as named, at most 10 MB) and its owner, then records it; `delete_attachment` returns the path for the app to remove the file through the Storage API. One gallery (drop, paste, Choose files; open larger; Delete asks first) on the trade page's Attachments tab, under trade notes, your own notes and the day plan in the Notebook, on Today → Prepare, and in the grading panel, where a pasted screenshot uploads at once (decision 6). **Applied, to confirm:** at most 20 screenshots per trade, day or note, and 900 MB in all per user (Supabase Free has 1 GB); images only (no other files); Undo import refuses a trade with screenshots, as it does a trade with a note; deleting a trashed note for good removes its screenshots' files too.
- **Pages:** `/notebook` (folders, list, editor with templates; **TipTap** as the rich-text editor) and the trade page's Notes tab. Sessions Recap reads each closed day's Close review.

**4E plan (approved by Ikram, 28 Nov 2026: "Approve all"). Two stacked PRs:**
- **4E-i Notebook** (`phase-4e-notebook`, migration **0024**): `note_folders`, `notes`, `templates`; `/notebook`; the trade page's Notes tab; trash and favourites. 0024 also revokes `service_role`'s leftover rights on `economic_events` (4D-ii db-security re-check).
- **4E-ii Attachments** (migration **0025**): the private `attachments` bucket; screenshots on trades, days and notes; the trade page's Attachments tab; the grading panel's screenshot.
- **Decided:**
  1. **Daily Journal and Sessions Recap read `daily_entries`; nothing is copied.** A Daily Journal note is the day's plan, saved through 0022's `save_daily_entry` (its 31-day limit and Q72 first-saved time). A Sessions Recap note is the Close review (mood, sleep, confidence, the note) with the day's figures worked out on read. Only trade notes and your own notes (My notes, custom folders) are rows in `notes`.
  2. **Rich text (TipTap) for trade notes and your own notes only**, stored as the editor's JSON with a plain-text copy worked out in SQL for search. The day plan and the close note stay plain text.
  3. **A trade note shows the stored grade (read only, from its snapshot) above your own rich-text note.** One note per trade, created on the first save.
  4. **Templates are yours.** You start with none of your own, plus Blank; the London/NY FX templates (the Pre-Market Bias Memo, the star table, the full review, from core `templates/notes.ts`) are offered to add in one click. A template is plain text: day templates fill the plan, note templates fill a rich note (one paragraph per line). Each folder can have a default.
  5. **Uploads go from the browser straight to Storage** under `<user_id>/…`, after a reservation (4E-ii), then a definer function checks the object (owner, size, PNG/JPG, ≤ 10 MB) and records it; pictures are shown through short-lived signed URLs; a gallery, not images inside the note text.
  6. **A screenshot pasted in the grading panel uploads at once as a trade attachment**, independent of Save (drafts stay in the browser, Q137).
- **Not in 4E:** note tags and export (Later), the Backtesting folder (Phase 6), images inside the note text.

---

## Order and checkpoints
- **Order:** 4A → 4B → 4C → 4D → 4E. 4D's calendar job can start after 4A, in parallel with 4B, because it touches only its own files.
- **Per sub-phase:** CLAUDE.md's reviews (rules-auditor; db-security-auditor after each migration on staging; server-code-reviewer; ui-reviewer and ux-reviewer after screens; docs-sync).
- **Checkpoints:** Ikram's staging test → merge → prod on his go-ahead.

## Files touched (representative)
- **Core:** `packages/core/src/{trade/entry.ts, import/ctrader.ts, stats/*, progress/progress.ts}`; remove `config/{rubric,taxonomy}.ts` and `review/verdict.ts`; `config/rules.ts` keeps only the emotions (`ModelId` / `Pair` gone).
- **Migrations:** `supabase/migrations/0018_trades.sql` … `0024_notebook.sql`; `supabase/tests/{trades,reviews,journal,calendar,notebook}_rls.sql`.
- **Web:** `apps/web/src/lib/{trades,reviews,journal,calendar,notebook}/*`; the real routes under `app/(app)/{trades,add-trade,import,grade,today,progress,notebook}`; `app/api/cron/economic-events/route.ts`; `vercel.json` (cron).
- **Lab:** keeps its fixtures, rebuilt on the moved core helpers (`lab/*-data.ts` import from core instead of holding the logic).
- **Docs:**
  - `docs/phases/phase-4.md` (this spec);
  - CLAUDE.md non-negotiable 4: add `economic_events` as the second exception;
  - master-plan §4 (tables) and §5;
  - the handoff.

## Verification
- **Unit:** core tests reproduce `fixtures.md`; import preview and de-dupe; nullable R in every stat; per-source calendar parsers.
- **SQL:** each `*_rls.sql` ends in `ALL_CHECKS_PASSED` on staging (second user, anon refused, no direct writes, stale revs, refusals in core's words). The shared `economic_events`: signed-in users read only; anon nothing; only the job's role writes.
- **e2e:**
  - import a cTrader sample, re-import it (0 added), undo;
  - add a trade by hand, then a missed trade;
  - grade from the queue (snapshot saved, the verdict shown on the trade page);
  - Today Prepare → Close;
  - Progress scoring a day;
  - a note with a screenshot;
  - axe in both themes.
- **Staging (Ikram):** import his real cTrader export (staging only; no real rows enter the repo), check 10 trades by hand, grade a day, close a day.
- **Prod:** each migration after its PR merges, with the RLS checks re-run and the security advisor read; the CLI relinked to staging.
