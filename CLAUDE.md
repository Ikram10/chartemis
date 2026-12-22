# Chartemis — instructions for Claude Code

Chartemis is a trading journal and analytics app for rule-based intraday traders, starting with prop-firm FX, indices and commodities traders. It began as Ikram's journal (EUR/USD and USD/CAD, FTMO on cTrader, UK time), and his setup is now the first set of templates. On 25 Nov 2026 it became a commercial product, with the app as the source of truth (`docs/research/ux-review.md`). Brand line: "Quantify the hunt."

## Read first, every session
- @AGENTS.md — source of truth for agent roles, ownership, review routing and handovers. Claude Code is an active reviewer, debugger and scoped implementer. Use Sonnet for routine work and Opus for complex work as specified in §1.
- @docs/00-handoff.md — where the project stands and what to do next
- @docs/master-plan.md — decisions, stack, data model, phases (wins over anything older)
- @docs/design/design-direction.md — UI rules (TradeZella layout, Chartemis skin, mythos moments)
- Current phase spec in `docs/phases/`

Read on demand: `docs/research/feature-parity.md` (what to build, metric formulas), `docs/design/fixtures.md` (sample month), `docs/trading/*.md` (Ikram's template source), `docs/research/ux-review.md` (the 25 Nov review behind Phase 3R).

## Non-negotiables
1. **Never hard-code a user's trading rule.**
   - Users own their models, rules, tags, risk rules, news rules, sessions and instruments in the app; the app is the source of truth.
   - `docs/trading/playbook.md`, `audit_rubric.md` and `risk_management.md` are the source of Ikram's **templates** only (SLQ, Traditional SMC, SMC 2.0, his risk rules). App edits are never mirrored back into them (Q-F).
   - When writing a template, never invent a rule that isn't in those docs. If something is missing or contradictory, stop and ask.
2. **R is after commission and swap. Breakeven = ±0.1R.** A missed hard rule (automatic fail) makes the verdict "Rule break" whatever the score, as does a score below the model's pass mark or a risk above the risk cap (Q120: a warning, never a block on Save; a discretionary trade keeps "Discretionary"); in Ikram's templates the three automatic fails are hard rules inside sections II and III. **Expectancy = sum(net R) ÷ closed trades**, breakevens and all commissions, fees and swap included; a No stop trade has no R and is left out, never counted as 0R.
3. **Grades keep their rules:** editing a model is live. Every graded trade stores a snapshot of the rules it was graded on, so past grades never change. Rules keep a stable id, so a reworded or archived rule keeps its history (Q-D).
4. **Every table has `user_id` with row-level security (`user_id = auth.uid()`).** Two exceptions: `allowlist` (keyed by email, read before a user exists) and `economic_events` (Phase 4: the official release calendar, shared by everyone; signed-in users read it, only the scheduled job writes it, anon gets nothing).
5. **Design:** follow `design-direction.md`. TradeZella is the layout benchmark, not a constraint; the standard is `/lab/dashboard`. Chartemis visuals. Never ship TradeZella logos, icons, illustrations or copy. Gold only for action, active, focus, achievement. Tokens only, no raw hex in components.
6. **Plain labels** in the UI (no mythological feature names).

## Stack
Next.js (App Router) + TypeScript · Tailwind v4 + shadcn/ui + Lucide · next-themes · TanStack Query + Zustand · Supabase (Postgres, Auth with Google + allowlist, Storage, RLS) · Vercel · Vitest + Playwright · fonts via `next/font`: Cinzel, Inter, JetBrains Mono.

## Repo layout
- `apps/web` — Next.js app (`/lab/*` = design lab with fixtures, no database)
- `packages/core` — pure TypeScript rule logic (sessions/DST, R maths, rubric scoring, stats, insights). No UI, no DB. Vitest.
- `supabase/migrations` — every schema change as SQL; generate types from the schema
- `docs/` — specs and rules · `design/` — references and captured screens

## Commands (create in Phase 1, keep this list current)
- `pnpm dev` · `pnpm build` · `pnpm lint` · `pnpm typecheck` · `pnpm test` (Vitest, all packages) · `pnpm e2e` (Playwright smoke; run `pnpm build` first) · `pnpm e2e:db` (signed-in journeys on the real migrations in an in-memory Postgres, no Supabase; same build)
- `pnpm db:types` regenerates `apps/web/src/lib/supabase/database.types.ts` from the linked Supabase project. Only Ikram runs `pnpm exec supabase db push` on staging or production. Agents must never perform any remote write or DDL by any route (MCP, Supabase CLI, psql, dashboard) on either environment.

**Remote RLS and verification tests (Ikram runs on staging/prod)**

- `pnpm exec supabase db query --remote --yes -f supabase/tests/allowlist_email.sql` (select-only checks of the allowlist functions, policy and grants; every row must show `passed: true`)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/accounts_rls.sql` (account security checks, 0004–0011 and 0017: type categories, blueprints, Promote; always rolls back and always ends in an error, and it passes only when the message is `ALL_CHECKS_PASSED`)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/models_rls.sql` (models and the tag library, 0015: second-user isolation, no direct writes, stale revs, rule and tag refusals, idempotent creates and setup, delete and cascade; same rules: passes only on `ALL_CHECKS_PASSED`)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/settings_rls.sql` (trading settings and instruments, 0016: isolation, no direct writes, stale revs, each problem in core's words, the instrument list, instruments first, the London/NY FX setup twice; same rules: passes only on `ALL_CHECKS_PASSED`)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/trades_rls.sql` (trades, legs, imports and MAE/MFE, 0018–0020; Undo puts a trade back whole and six indexes, 0041; same rules: passes only on `ALL_CHECKS_PASSED`)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/reviews_rls.sql` (grades, rule results, trade tags and the risk-cap tag, 0021; execution stars, 0036; grading drafts on the server, 0038; same rules)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/journal_rls.sql` (the day journal and Progress rules, 0022 and 0033 (the line for tomorrow, Day closed): isolation, the plan's first-saved time stamped once and only on the day, reopening only today, refusals; same rules)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/calendar_rls.sql` (the shared economic calendar, 0023: signed-in read only, anon nothing, `calendar_writer` limited to `replace_economic_events`, its limits, refusals; same rules)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/notebook_rls.sql` (the Notebook, 0024: folders, notes and templates, isolation, no direct writes, the built-in folders once, trade notes one per trade, trash, refusals in core's words, Undo blocked by a written trade note, `service_role` no longer writes the calendar; same rules)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/attachments_rls.sql` (screenshots, 0025: the private bucket and its own-folder Storage policies, upload reservations (Storage refuses unreserved paths), isolation, no direct writes, the stored file checked on register, each refusal in core's words, 20 per trade, day or note and 900 MB per user, Undo blocked by a trade's screenshots; same rules)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/recaps_rls.sql` (recap views, 0026: select only, `mark_recap_viewed` idempotent, a weekly start on a Monday, a monthly start on the 1st, only a recap that is due, isolation, anon nothing; same rules)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/backtest_rls.sql` (backtest sessions, 0027: isolation, no direct writes, a session only on a backtest account, model and account locked once it has trades, Q181 on `save_trade` and `import_trades`, a session trade keeps its session and model, archived sessions, import into a session and Undo, the Backtesting folder and one note per session, refusals in core's words; replay bookmarks, 0040: select only, one per session, stale revs, archived sessions, each refusal in core's words, removed with the session; same rules)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/polish_rls.sql` (V1.1 P1: rule auto-checks and saved views, 0028–0029: isolation, no direct writes, Info rules refused, archived rules and models, view names and limits, replace by name; same rules)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/history_rls.sql` (the compact history reads, 0042 and 0043: invoker, signed-in only, isolation, newest first, the limit, rules sent once, no reasons; same rules)
- `pnpm exec supabase db query --remote --yes -f supabase/tests/weekly_rls.sql` (the weekly review, 0035: isolation, no direct writes, a Monday, reviewable from its Friday, stale revs, one line ≤ 280, an active Check or Hard rule of yours, the rule cleared with its model; same rules)
- `pnpm screens` (builds, then captures every `/lab` route in both themes to `design/screens/`: full page plus one file per section; add new lab routes to `apps/web/src/lab/routes.ts`)
- `pnpm restore <folder>` loads downloaded backups (Settings → Backup) into an empty database (`docs/backup.md`). Only Ikram runs it.
- `/lab/*` is the design lab: fixture data, no database, open without sign-in on localhost and previews, not-found on production
- `apps/web` needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (see `apps/web/.env.example`); any placeholder value is enough for `build` and `e2e`. The calendar job also reads `CRON_SECRET`, `CALENDAR_DB_URL` and `CALENDAR_CONTACT_EMAIL` (server only, unset locally).
- Next.js 16 differs from older versions: read `apps/web/AGENTS.md` and the docs in `apps/web/node_modules/next/dist/docs/` before writing Next code.

## Working style
- Plan mode first for anything bigger than one file; show the plan before editing.
- **Reviewers run at checkpoints, not after every edit:** the lab Checkpoint A, and the live PR (when a batch is ready for Ikram). Run only the ones that match the touched files (usage is limited):
  - UI, layout or CSS: `pnpm screens`, then `ui-reviewer`. Add `ux-reviewer` (after it) only when a flow, form, state or keyboard behaviour changed, not for CSS-only tweaks.
  - `packages/core/**`, templates, stats or grading builders in `apps/web/src/lib/**`, or a migration that mirrors core logic: full `pnpm test`, then `rules-auditor`.
  - Migrations, RLS or grants: the `supabase/tests` checks, then `db-security-auditor`. **Before every apply to staging or prod**, whatever the PR cadence; once per migration, not once per edit.
  - Server actions, auth, cookies or data fetching: `server-code-reviewer`. Add `db-security-auditor` only if a migration or grant also changed.
  - `docs-sync-auditor`: once at the end of a phase or milestone (schema plus UI complete), and after a docs-only change.
- **Every reviewer prompt names its scope:** the exact `git diff --name-only <base-sha>...<head-sha>` list for the actual PR base (grouped by area if long), the lab and live route URLs to open, and "decisions already recorded: see `docs/00-handoff.md` and `docs/handoff-archive.md`". For UI review, run `pnpm screens` in an isolated worktree so captures exist. Each agent has its own tool-call budget; do not ask it to sweep the repo.
- In review-only sessions, report findings to the implementation owner and leave the source unchanged. The owner addresses findings before asking Ikram to look.
- Ikram prefers direct, structured answers: headings, tables, short lines; say what's wrong first.
