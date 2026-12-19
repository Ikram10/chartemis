# Chartemis — Master Plan v3

**"Quantify the hunt."** · Updated 25 Nov 2026 · Owner: Ikram
**Supersedes** Master Plan v2 (13 Nov). Where anything conflicts, this file wins; for UI, `docs/design/design-direction.md` wins. The 25 Nov product direction (`docs/research/ux-review.md` §9, handoff "Decided on 25 Nov") wins over any older line in this file. §4 and §5 were rewritten for 3R (`docs/phases/phase-3r.md`); §1 and §6 are partly pre-25 Nov.
**Rules source of truth: the app.** Users own their models, rules, tags and risk settings. `docs/trading/playbook.md`, `audit_rubric.md` and `risk_management.md` are the source of Ikram's templates (SLQ, Traditional SMC, SMC 2.0, his risk rules) only. A template never invents a rule that isn't in them.

---

## 1. Decisions log

| Area | Decision |
|---|---|
| Purpose | **Commercial product** (Ikram, 25 Nov 2026) for prop-firm and intraday traders, then any rule-based trader, on `user_id` + RLS everywhere. Ikram's setup is the first set of templates. Groups and payments still V2. |
| Feature scope | **Full TradeZella feature parity** (see `docs/research/feature-parity.md`), plus the rule layer: unlimited user models built from rule groups (Check, Hard rule, Info; optional graded sections), per-user risk, news, session and instrument settings, and 7 features adopted from Edgewonk, TraderSync and TradesViz. |
| Layout | **TradeZella is the benchmark, not a constraint** (25 Nov 2026): keep its strengths (Strategies, trade breakdowns) and choose whatever is faster and clearer. The standard is `/lab/dashboard`. Chartemis skin. Mythos dialled back slightly, only at signature moments. No mythological feature names. |
| Habit loops | Reward discipline and journaling, never trading more: grading queue, discipline streak (disciplined no-trade days count), rule cost in R, weekly review, process-only milestones (25 Nov 2026). |
| Workflow | **Claude Code is now the primary workspace** for planning, design, build, test and review (VS Code extension). The claude.ai "Trading" project stays the trading risk manager and holds a mirror of the trading docs, which are now Ikram's template source only (Q-F). |
| Design process | **Design in code**: `/lab/*` pages with fixture data, captured in both themes, reviewed by the `ui-reviewer` subagent and Ikram on Vercel previews. Gate D = Ikram approves the `/lab` screens. v1 Claude Design mockups kept as reference only. |
| Stack | Next.js (App Router) + TypeScript · Tailwind v4 + shadcn/ui + Lucide · next-themes · TanStack Query + Zustand · Supabase (Postgres, Auth, Storage, RLS) · Vercel Hobby · Vitest + Playwright |
| Firebase | Retired. Delete project `chartemis-75566`. Carry over pure TypeScript rule code into `packages/core` where it still matches the docs. |
| Sign-in | Google only + allowlist for now. A commercial launch needs open sign-up (and probably email sign-in); to decide before the first outside user (Q112). |
| Accounts | Dynamic types (Evaluation, Funded, Personal, Demo, Backtest + custom). Breakeven threshold per account (default ±0.1R). Prop fees, resets and payouts entered by hand: payouts lower the balance and the peak; a reset restarts the balance and drops earlier trades from limits and trading days; fees never change the balance (Q81, Q86; feature-parity "Metric definitions"). |
| Imports | cTrader CSV + manual entry in V1. cTrader API sync in V2. **No TradeZella history import:** Chartemis starts with fresh data when it is complete (Ikram, 21 Nov 2026). Current TradeZella data may be used for lab and test data only. |
| Price data | **None in Phase 4** (Ikram, 26 Nov 2026; `docs/research/price-and-calendar-sources.md`): MAE/MFE entered by hand, running P&L from fills, no dollar index. M1 prices (and a computed USD index) come in **V2** (no price data in Phase 5, Ikram 29 Nov 2026), with the commercial source chosen alongside Q112. **Economic calendar: the official agency schedules** (BLS, BEA, Census, the Fed; ECB, Statistics Canada, Eurostat for warnings), free. |
| Scores | **Health score** = TradeZella's Zella Score formula (linear interpolation in bands), adopted with fixes on 29 Nov 2026 (Q9, Q12, Q153; feature-parity "Health score"). **Discipline score** = pass rates of a model's graded sections (Ikram's I–V stars are five graded sections, so his score is unchanged; 25 Nov 2026). Both on the Dashboard. |
| Daily ritual | **Today: Prepare → Grade → Close** (Ikram, 26 Nov 2026, 3R-iv). Prepare = the plan and the Today card (buffers in money and R, risk, sessions, rules); Grade = the grading queue; Close = mood, sleep, confidence, the day note and an auto-recap. *(Before: Start My Day, Planning → Trading → Import → Review → Recap.)* It scores Progress Tracker rules. One **discipline streak** (audit P2-1, Ikram 9 Dec 2026) replaces the journaling and perfect-day streaks: Mon–Fri days closed in the journal with every rule kept, journaled no-trade days included, quiet marks at 5, 10, 25 and 50. |
| Missed trades | A trade type; excluded from reports by default with a toggle. |
| Psychology | Pre-session mood, sleep, confidence (1–10) + one emotion tag per trade. Emotions (Ikram, 18 Nov 2026): Calm, Focused, Confident, Patient · Anxious, Frustrated, Impatient, FOMO, Overconfident, Fearful, Tired, Bored. |
| View modes | $, %, R, pips, privacy. R is the default. |
| Dashboard | Fixed TradeZella layout in Phase 5; customisable widget templates in V2. |
| Hosting limits | Supabase Free pauses after a week idle (accepted while personal). Vercel Hobby = personal, non-commercial use only, so a commercial launch needs Vercel Pro and a paid Supabase plan (Q112, to decide before the first outside user). Phase 4D adds a daily Vercel Cron job (`CRON_SECRET`, `CALENDAR_DB_URL` for the `calendar_writer` role and `CALENDAR_CONTACT_EMAIL`; server-only env vars). |

## 2. Workflow

| Role | Who / what |
|---|---|
| Architect, designer, builder | Claude Code in VS Code: plan mode for specs, `/lab` for design, branches for phases |
| Reviewers | `ui-reviewer` and `rules-auditor` subagents (`.claude/agents/`), CI, Vercel preview |
| Owner | Ikram: approves `/lab` screens and previews, merges |
| Trading risk manager | claude.ai "Trading" project (unchanged) |

**One phase:** spec in `docs/phases/phase-N.md` (written in plan mode, approved by Ikram) → branch → build with tests → `pnpm screens` + subagent reviews → PR → CI green + Vercel preview → Ikram tests → merge.

## 3. Design system

**V3 signed-in shell.** Follow [design direction §2.1](design/design-direction.md#21-app-shell-seen) for the 248px sidebar, 68px rail, drawer below 960px and top-bar account selector. Keep compact Option B controls and 13px navigation. Preserve each page’s existing account scope. Mixed accounts fall back to R for aggregate money and percentage views, with the stored choice restored on a compatible selection. Single-currency accounts use their own currency. The lab-only USD fixture limitation never applies to live data.
**Variant C calibrated palette** (Ikram, 18 Dec 2026; supersedes the 4 Dec Midnight Brass values): token names are kept, with `hairline`, `control-border` and `skeleton` added.
Usage rules are in `docs/design/design-direction.md` (v3), which wins for UI. Token values:

| Token | Midnight (dark) | Marble (light) |
|---|---|---|
| background (flat) | #0A0F1A | #F2F4F7 |
| surface | #131B2A | #FFFFFF |
| raised | #1B2537 | #F8FAFC |
| hairline (D1 card/overlay edge) | #253044 | #E1E6ED |
| border | #334158 | #CCD4DF |
| control-border (≥3:1) | #75849B | #818B9B |
| skeleton (≥3:1) | #75849B | #818B9B |
| foreground | #F1F5FA | #142033 |
| muted | #A4B0C3 | #59677B |
| primary (brass dark, ink light) | #DDBB76 | #0F1626 |
| primary-foreground | #0A0F1A | #FFFFFF |
| ring (focus) | #DDBB76 | #365EB5 |
| bronze (brass accent) | #B8975A | #8A6A3A |
| brass (the hunt line and the active nav edge) | #DDBB76 | #89631F |
| laurel (gain) | #47C99A | #087653 |
| terracotta (loss) | #F17F75 | #B33E37 |
| crimson (rule break) | #F28AB3 | #A52050 |
| ochre (warning: icons, outlines, Mistakes chips; warning text is foreground with an ochre ⚠) | #E9A23B | #945700 |
| moonlight (info, execution stars, discipline) | #97B8FF | #365EB5 |
| phase-lit / phase-shadow | #F1F5FA / #0A0F1A | #FFFFFF / #142033 |

Fonts: Cinzel (the wordmark only, V1.1 P1-1), Inter (interface, tabular), JetBrains Mono (prices). Colour-blind P&L tokens `laurel-cb` / `terracotta-cb` (V1.1 P1-12). Machine-readable: `docs/design/tokens.json`.

Slogans (one home each): "Quantify the hunt." brand line · "The anatomy of a perfect trade." sign-in · "Patience in the hunt. Precision in the strike." loading · "Trust the data. Execute the edge." no home (removed from the Dashboard and Reports headers, V1.1 P0-5, Ikram 4 Dec 2026) · "Execute with conviction. Journal with clarity." new-trade notes placeholder · "Your strategy, immortalized." export.

## 4. Data model (every table: `user_id` + RLS)

| Table | Purpose | Key columns |
|---|---|---|
| allowlist | Who may sign in | email |
| account_types | Dynamic types | name, is_backtest, sort, category (prop_challenge / prop_funded / personal / demo / backtest / custom; 0017, 3R-ii-b) |
| accounts | Account profiles | name, type, firm, stage (kept in the database, off the form from 3R-ii-b), currency, initial_balance, base_balance, start_date, status, breakeven_r, enforce_news_lockout (a firm warning only), promoted_from_id (0017) |
| account_rules | A firm's limits and targets (the user's own risk rules are `trading_settings`, 3R-ii-a) | daily_loss {pct or amount of base_balance, basis, reset time and zone}, max_loss {pct or amount, static/trailing, trailing base}, profit, weekly and monthly targets, min_trading_days, payout_dates, source |
| prop_transactions | Fees, resets, payouts | account_id, kind, amount, date |
| models | User-owned models (UI label "Models"), live-edited (3R, 25 Nov 2026). Discretionary is a trade flag, not a model (Q101) | name, slug, description, icon, colour, sort, min_r, pass_mark, template_key, archived_at, rev |
| rule_groups / rules | A model's rule groups and one-line rules, stable ids (Q-D) | group: title, graded (section), sort, archived_at, rev · rule: text, detail, kind (check/hard/info), applies_to (always/winner/loser/breakeven), mistake_tag_id, auto_check (stop/risk-cap/window, never on Info; 0028, V1.1 P1-10: pre-fills Met or Missed in grading), sort, archived_at, rev |
| tag_categories / tags (+ tag_category_models, tag_models) | One tag library shared by every model, no versions (3R) | category: label, description, kind (mistakes/setups/custom), pick_one, required, no_model, template_key, sort, archived_at, rev · tag: value, description, aliases, no_model, template_key, sort, archived_at, rev · scope rows = models it applies to (none = all); no_model = trades with no model may carry it |
| trades | One trade | account, model_id (optional on a discretionary trade), discretionary (flag, Q101), rule snapshot on `trade_reviews`, model, pair, direction, trade_type (live/missed/sample; a backtest trade is one on a backtest account), backtest_session_id (0027; required on a new backtest account's trade, never on a live one; a session trade's model is the session's), planned SL/TP (+ partials), risk, net P&L, R, result, session, window, reviewed, source, dedupe_key, import_id, MAE/MFE (hand-entered in Phase 4), `r` nullable (no stop = no R), exit_reason (target / stop / entry / manual on a typed trade, 0032, V1.2 P1), sized_balance (a session trade's running session balance it was sized on, stored once, Q190, 0034), rev |
| trade_legs | Fills | side, time, price, lots, commission, swap |
| trade_tags · trade_rule_results | Tags; each rule's result on the trade (Phase 4) | trade_id, tag_id · trade_id, rule_id, result (met/missed/na), reason |
| trade_reviews | Graded review (Phase 4) | model_id, snapshot jsonb (the rules as graded, 3R `GradeSnapshot`), score, verdict, A+ flag, improvement |
| trade_emotions | Per-trade emotion tag | trade_id, emotion |
| daily_entries | Day journal + ritual | date, account, memo, recap, mood, sleep, confidence, ritual stage timestamps, finished_at, tomorrow (one line shown on the next Prepare; 0033) |
| progress_rules / progress_checks | Progress Tracker (six rules since 0033: Day closed under Reflect) | stage, format, limit, enabled · date, rule, value, passed |
| notes / note_folders / templates (0024, 4E-i) | Notebook | folder: name, kind (trade/day/recap/free built in, backtest from 0027, custom yours), sort, default_template_id · note: folder_id, trade_id (one note per trade), backtest_session_id (0027, one note per session), title, body (the editor's JSON), body_text (for search), favorite, trashed_at · template: name, kind (day/note), body (plain text), template_key (copied from London/NY FX). Daily Journal and Sessions Recap read `daily_entries` (no copy) |
| attachment_uploads (0025, 4E-ii) | Upload reservations: Storage accepts a file only at a reserved, unexpired path | id, trade_id / day / note_id, path, expires_at (an hour); counted against the caps |
| attachments (0025, 4E-ii) | Screenshots on a trade, a journal day or a note | trade_id / day / note_id (exactly one), path (`<user_id>/<id>.<png|jpg>` in the private `attachments` bucket), mime, size_bytes; 20 per owner, 900 MB per user |
| imports | Import batches | source, file, counts, created_at, undone_at (newest only can be undone) |
| insights | Computed insights | level (trade/day), key, payload, date |
| trading_settings · instruments | Per-user risk, news, session, window and time-zone settings; tradable instruments (3R-ii-a, migration 0016) | one row per user: risk columns (null = off), time_zone, anchor_zone, sessions/execution_windows/news jsonb, template_key, rev, instruments_rev · symbol, label, asset_class (forex, index, commodity, crypto, stock, future, other; stock and future from 0030), pip_size, pip_value_kind/amount, pip_value_currency (0018), unit, step_name, size_step, min_size, costs (commission per unit, fee per trade, % of notional; 0030, V1.2), sort, archived_at (never deleted) |
| account_blueprints (3R-ii-b, 0017) | A user's saved account blueprints; the typical-value system blueprints are core constants (Q-A, D1) | name, category, firm, currency, size, rules jsonb, breakeven_r, from_account_id |
| economic_events (Phase 4D; **shared, no user_id**: the second exception, CLAUDE.md non-negotiable 4) | Official release calendar, filled daily by a Vercel Cron job as `calendar_writer` (0023) | source, source_id, title, currency, at, time_basis (published/usual), fetched_at; `service_role` has no write rights on it (0024) |
| backtest_sessions (Phase 6, 0027) | A backtest run on one model and one backtest account | account_id and model_id (both locked once it has trades or imports; an account with trades or sessions keeps its live or backtest side, Q188), name, studied_on, range_from/range_to (market dates), symbol, risk_pct and commission_per_lot (nullable: overrides each instrument's own costs, up to 4 decimals, 0030), fx_rates (a fixed rate per foreign currency into the account's, never the account's own; locked once the session has trades or imports; every new session trade, typed or imported, carries the rates it was costed on, 0030–0031, 0034), risk_pct and commission_per_lot also locked once it has trades (Q200, 0034), target_trades, chart_zone (the zone the replay chart shows; the workbench reads times in it, null = yours; 0032), archived_at, rev; `imports.backtest_session_id`. Its note lives in the Notebook (`notes.backtest_session_id`) |
| backtest_bookmarks (0040, N06) | A backtest session's replay bookmark: where the replay stopped (R1–R5, Ikram 15 Dec 2026) | session_id (primary key, one per session, removed with it), body jsonb (market wall time and its zone, pair, timeframe, an https chart link, up to 10 skipped setups as notes, never missed trades, next focus, an open trade; ≤ 16 KB), rev, updated_at; written only by `save_session_bookmark` (refused on an archived session, a stale rev, and each problem in core `bookmarkProblems`'s words); never touches the session's rev |
| saved_views (0029, V1.1 P1-11) | Named filter sets per screen | screen (dashboard/trades/reports), name (unique per screen, one line), query (the URL's filters and dates, ≤ 2,000 characters); 50 per screen |
| price_bars (V2; none in Phases 4–5) | M1 candles | symbol, ts, o, h, l, c |

Seeds (per user, Q14 pattern): empty Mistakes and Setups tag categories, default account types and Progress Tracker defaults. Everything else is a **template** chosen by the user (3R): Ikram's SLQ, Traditional SMC and SMC 2.0 (core `templates/`, every rule with its `src`), his tags and his "London/NY FX" trading settings. They come together as the London/NY FX setup, offered to everyone (3R-i-c; with the trading settings and instruments since 0016, 3R-ii-a-3).

## 5. Phases (renumbered from 1)

| Phase | Scope | Exit criteria |
|---|---|---|
| **1 — Foundation + design lab** | Monorepo scaffold, `packages/core` carried over, Google sign-in + allowlist, app shell (TradeZella-style sidebar + top bar with filters, date range, account selector, view mode, theme), tokens + fonts, shared components and chart theme, `/lab` screens for all V1 pages with fixtures, screenshot script, CI, Vercel | Sign-in works; non-allowlisted account refused; every `/lab` screen approved by Ikram in both themes (= Gate D); CI green |
| **2 — Accounts** | Dynamic types, profiles, limits/targets, prop transactions, breakeven threshold, global account selector, challenge widget | One account of each seeded type + a custom type; switching changes every number; limit maths unit-tested |
| **3 — Strategies** | Strategy builder (groups, outcome-scoped rules, models, rubric, automatic fails, taxonomy), versioning, the three models seeded | Edit → new version; old reviews keep their criteria. **Built and approved, then superseded by 3R (25 Nov 2026).** |
| **3R — Models and accounts rebuild** (`docs/phases/phase-3r.md`, approved 25 Nov 2026) | 3R-0: bug fixes, docs, Inter title trial (mobile deferred: desktop first). 3R-i: unlimited user models with inline rule groups, templates, one tag library, the London/NY FX setup (replaces 0012–0014). 3R-ii: per-user risk / news / session / instrument settings; account blueprints, a three-step add flow, buffers, Promote. 3R-iii: grading queue and panel lab. 3R-iv: shell polish, onboarding, Today card | Unlimited models edited inline with Undo; one tag library; per-user settings; accounts from blueprints with buffers in $ and R; approved grading lab; fixture month figures unchanged |
| **4 — Journal core** (`docs/phases/phase-4.md`, approved 26 Nov 2026: sub-phases 4A core, 4B trades in, 4C grading, 4D Today/calendar/Progress, 4E Notebook and attachments) | Manual entry + cTrader CSV import (mapping, preview, de-dupe, undo), trade log, trade page (stats, risk/R, the grading panel from 3R-iii with per-trade snapshots, tags, emotions, notes, attachments), Day View, Today (Prepare → Grade → Close) + Progress Tracker, Notebook + templates, calendar, missed trades; no price data (MAE/MFE hand-entered, running P&L from fills; prices in V2); the official-schedule calendar job (Vercel Cron) filling `economic_events` | Re-import adds 0 trades; totals match hand calculation on 10 trades; fixture month reproduces `docs/design/fixtures.md` |
| **5 — Analytics** (`docs/phases/phase-5.md`, plan approved 29 Nov 2026: sub-phases 5A analytics core and filters, 5B Dashboard, 5C–5D Reports, 5E insights, 5F tools; no price data; built 1 Dec 2026) | Dashboard (fixed layout), all Overview stats, Health + Discipline scores, reports (Day & Time, Symbols, Risk, Strategies, Tags, Wins vs Losses, Compare, Calendar, Insights), global filters, insights engine, weekly/monthly recaps, What-If, pivot grid, custom stats, export | Every figure matches hand calculation on the fixture set; each insight and auto-fail has a test |
| **6 — Backtest ledger** (`docs/phases/phase-6.md`, plan approved 1 Dec 2026: 6A core and lab, 6B sessions and recording with 0027, 6C stats and comparison) | Backtest sessions on a model and a backtest account, quick entry and grading for bar replay, CSV import into a session, separate stats, cohorts by `rule_hash`, live vs backtest comparison by trade number with adherence drift and a friction offset | Backtest never mixes with live; comparison matches hand calculation |

**V2:** cTrader API sync, replay, exit analysis, AI agents, mentor/group spaces, widget templates, mobile (desktop first; Ikram, 25 Nov 2026), sharing, payments.

## 6. Costs
*While personal.* A commercial launch adds Vercel Pro, a paid Supabase plan and billing (Q112).

Claude Pro (Claude Code included) · GitHub + Actions free tier · Supabase Free × 2 · Vercel Hobby · free fonts and libraries = $0 extra. Price data: none until V2; the commercial source is chosen with Q112. The calendar job runs on Vercel Cron (Hobby: once a day), at no cost.

## 7. Risks
| Risk | Mitigation |
|---|---|
| Parity scope is large | Phases 4–5 split into sub-PRs; fixed dashboard before templates |
| Design drifts back to generic | design-direction.md checklist + ui-reviewer on every UI PR |
| Copying TradeZella too literally | Layout only; no logos, icons, illustrations or copy |
| Pro usage limits | Plan mode, small tasks; usage credits or Max only if constant |
| Rule logic drifts from docs | rules-auditor + tests on every calculation |
