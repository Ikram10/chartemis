# Chartemis — Master Plan v3

**"Quantify the hunt."** · Updated 24 Nov 2026 · Owner: Ikram
**Supersedes** Master Plan v2 (13 Nov). Where anything conflicts, this file wins; for UI, `docs/design/design-direction.md` wins.
**Rules source of truth:** `docs/trading/playbook.md`, `audit_rubric.md`, `risk_management.md`. They seed the three models (SLQ, Traditional SMC, SMC 2.0; there is no Core Playbook, Ikram 21 Nov 2026); nothing in code invents a trading rule.

---

## 1. Decisions log

| Area | Decision |
|---|---|
| Purpose | Personal V1 on product-ready foundations (`user_id` + RLS everywhere). Multi-user, groups and payments in V2. |
| Feature scope | **Full TradeZella feature parity** (see `docs/research/feature-parity.md`), plus the playbook layer (the three models, rubric stars, automatic fails, sessions, DXY) and 7 features adopted from Edgewonk, TraderSync and TradesViz. |
| Layout | **Near-identical to TradeZella**, screen for screen. Chartemis skin. Mythos only at signature moments. No mythological feature names. |
| Workflow | **Claude Code is now the primary workspace** for planning, design, build, test and review (VS Code extension). The claude.ai "Trading" project stays the trading risk manager and holds a mirror of the rules docs. |
| Design process | **Design in code**: `/lab/*` pages with fixture data, captured in both themes, reviewed by the `ui-reviewer` subagent and Ikram on Vercel previews. Gate D = Ikram approves the `/lab` screens. v1 Claude Design mockups kept as reference only. |
| Stack | Next.js (App Router) + TypeScript · Tailwind v4 + shadcn/ui + Lucide · next-themes · TanStack Query + Zustand · Supabase (Postgres, Auth, Storage, RLS) · Vercel Hobby · Vitest + Playwright |
| Firebase | Retired. Delete project `chartemis-75566`. Carry over pure TypeScript rule code into `packages/core` where it still matches the docs. |
| Sign-in | Google only + allowlist. |
| Accounts | Dynamic types (Evaluation, Funded, Personal, Demo, Backtest + custom). Breakeven threshold per account (default ±0.1R). Prop fees, resets and payouts entered by hand. |
| Imports | cTrader CSV + manual entry in V1. cTrader API sync in V2. **No TradeZella history import:** Chartemis starts with fresh data when it is complete (Ikram, 21 Nov 2026). Current TradeZella data may be used for lab and test data only. |
| Price data | Research an M1 source for EUR/USD, USD/CAD and DXY before the Phase 4 spec. If reliable and cheap: MAE/MFE, efficiency, price-path insights and a trade chart in Phase 4–5. Otherwise V2. |
| Scores | **Health score** = TradeZella's Zella Score formula (linear interpolation in bands). **Discipline score** = rubric star pass rates. Both on the Dashboard. |
| Daily ritual | Start My Day merged with the Today ritual: Planning (memo) → Trading → Import → Review → Recap; scores Progress Tracker rules; journaling streak counts journaled trading days, no-trade days included, one grace day. |
| Missed trades | A trade type; excluded from reports by default with a toggle. |
| Psychology | Pre-session mood, sleep, confidence (1–10) + one emotion tag per trade. Emotions (Ikram, 18 Nov 2026): Calm, Focused, Confident, Patient · Anxious, Frustrated, Impatient, FOMO, Overconfident, Fearful, Tired, Bored. |
| View modes | $, %, R, pips, privacy. R is the default. |
| Dashboard | Fixed TradeZella layout in Phase 5; customisable widget templates in V2. |
| Hosting limits | Supabase Free pauses after a week idle (accepted). Vercel Hobby = personal use only. |

## 2. Workflow

| Role | Who / what |
|---|---|
| Architect, designer, builder | Claude Code in VS Code: plan mode for specs, `/lab` for design, branches for phases |
| Reviewers | `ui-reviewer` and `rules-auditor` subagents (`.claude/agents/`), CI, Vercel preview |
| Owner | Ikram: approves `/lab` screens and previews, merges |
| Trading risk manager | claude.ai "Trading" project (unchanged) |

**One phase:** spec in `docs/phases/phase-N.md` (written in plan mode, approved by Ikram) → branch → build with tests → `pnpm screens` + subagent reviews → PR → CI green + Vercel preview → Ikram tests → merge.

## 3. Design system
Usage rules are in `docs/design/design-direction.md` (v3), which wins for UI. Token values:

| Token | Midnight (dark) | Marble (light) |
|---|---|---|
| background | #0B1026 | #F5F1E8 |
| surface | #121A36 | #FFFCF5 |
| raised | #1A2447 | #EDE6D8 |
| border | #2A3560 | #D9CFBC |
| foreground | #ECE6DA | #17204A |
| muted | #9AA2C0 | #5B6383 |
| primary (gold) | #C9A55C | #7A5B22 |
| primary-foreground | #0B1026 | #FFFCF5 |
| bronze | #B98B57 | #86623A |
| laurel (win) | #6FA07A | #33694A |
| terracotta (loss) | #D9774F | #A24A30 |
| crimson (rule break) | #F7909A | #7E1D2E |
| ochre (warning) | #E3923A | #8A4300 |
| moonlight (info) | #8FA3D9 | #3E5596 |
| phase-lit / phase-shadow | #ECE6DA / #0B1026 | #FFFCF5 / #17204A |

Fonts: Cinzel (ceremonial), Inter (interface, tabular), JetBrains Mono (prices). Machine-readable: `docs/design/tokens.json`.

Slogans (one home each): "Quantify the hunt." brand line · "The anatomy of a perfect trade." sign-in · "Patience in the hunt. Precision in the strike." loading · "Trust the data. Execute the edge." Dashboard and Reports header · "Execute with conviction. Journal with clarity." new-trade notes placeholder · "Your strategy, immortalized." export.

## 4. Data model (every table: `user_id` + RLS)

| Table | Purpose | Key columns |
|---|---|---|
| allowlist | Who may sign in | email |
| account_types | Dynamic types | name, is_backtest, sort |
| accounts | Account profiles | name, type, firm, stage, currency, initial_balance, base_balance, start_date, status, breakeven_r, enforce_news_lockout (a firm warning only) |
| account_rules | A firm's limits and targets (the user's own risk rules stay read-only in core `RULES`) | daily_loss {pct or amount of base_balance, basis, reset time and zone}, max_loss {pct or amount, static/trailing, trailing base}, profit, weekly and monthly targets, min_trading_days, payout_dates, source |
| prop_transactions | Fees, resets, payouts | account_id, kind, amount, date |
| strategies / strategy_versions | One per model (UI label "Models"), versioned: draft, then published and locked | model, name, colour · number, status, published_at, change_note, source (blank on edited versions, Q104) |
| rule_groups / rules | The model's own checklist (Q99), per model version | group title · rule title, outcome_scope (always/winner/loser/breakeven) |
| rubric_criteria | Star criteria per model version | version_id, star 1–5, criterion |
| auto_fail_rules | The automatic fails that apply, per model version | key, label, mistake_tag (Q18) |
| taxonomy_versions / tag_categories / tags | The taxonomy, versioned on its own and shared by every model and discretion trades (Q69) | number, status · key, label, models · value, lineage_id (stable across versions, Q103), description, aliases, setup model, pick group, models; categories also keep their src |
| trades | One trade | account, strategy_version, model, pair, direction, trade_type (live/missed/sample/backtest), planned SL/TP (+ partials), risk, net P&L, R, result, session, window, reviewed, source, dedupe_key |
| trade_legs | Fills | side, time, price, lots, commission, swap |
| trade_tags · trade_rule_checks | Tags; rules followed | trade_id, tag_id · trade_id, rule_id, followed |
| trade_reviews | Graded review | version, per-star pass/fail + reason, auto_fail flags, A+ flag, improvement |
| trade_emotions | Per-trade emotion tag | trade_id, emotion |
| daily_entries | Day journal + ritual | date, account, memo, recap, mood, sleep, confidence, ritual stage timestamps, finished_at |
| progress_rules / progress_checks | Progress Tracker | stage, format, limit, enabled · date, rule, value, passed |
| notes / note_folders / templates | Notebook | folder kind (day/recap/trade/backtest/free/custom; all but custom are system folders), rich text, template default per folder |
| attachments | Screenshots, files | owner (trade/day/note), path |
| imports | Import batches | source, file, counts, undo |
| insights | Computed insights | level (trade/day), key, payload, date |
| price_bars (if decision 1 = yes) | M1 candles | symbol, ts, o, h, l, c |

Seeds (built from core `seedPayload()`, per user on first use): the three models (rubric v3.5 criteria, the automatic fails that apply to each, an empty checklist) and the full taxonomy incl. `wrong trigger`, `dual sweep violation`, `no dxy confirmation`, default account types, Progress Tracker defaults (journal by 07:00, playbook match, stop-loss match, max loss per trade and per day).

## 5. Phases (renumbered from 1)

| Phase | Scope | Exit criteria |
|---|---|---|
| **1 — Foundation + design lab** | Monorepo scaffold, `packages/core` carried over, Google sign-in + allowlist, app shell (TradeZella-style sidebar + top bar with filters, date range, account selector, view mode, theme), tokens + fonts, shared components and chart theme, `/lab` screens for all V1 pages with fixtures, screenshot script, CI, Vercel | Sign-in works; non-allowlisted account refused; every `/lab` screen approved by Ikram in both themes (= Gate D); CI green |
| **2 — Accounts** | Dynamic types, profiles, limits/targets, prop transactions, breakeven threshold, global account selector, challenge widget | One account of each seeded type + a custom type; switching changes every number; limit maths unit-tested |
| **3 — Strategies** | Strategy builder (groups, outcome-scoped rules, models, rubric, automatic fails, taxonomy), versioning, the three models seeded | Edit → new version; old reviews keep their criteria |
| **4 — Journal core** | Manual entry + cTrader CSV import (mapping, preview, de-dupe, undo), trade log, trade page (stats, risk/R, rules checklist, rubric review, tags, emotions, notes, attachments), Day View, Start My Day ritual + Progress Tracker, Notebook + templates, calendar, missed trades; price data if decision 1 = yes | Re-import adds 0 trades; totals match hand calculation on 10 trades; fixture month reproduces `docs/design/fixtures.md` |
| **5 — Analytics** | Dashboard (fixed layout), all Overview stats, Health + Discipline scores, reports (Day & Time, Symbols, Risk, Strategies, Tags, Wins vs Losses, Compare, Calendar, Insights), global filters, insights engine, weekly/monthly recaps, What-If, pivot grid, custom stats, export | Every figure matches hand calculation on the fixture set; each insight and auto-fail has a test |
| **6 — Backtest ledger** | Backtest accounts and trades by strategy version, separate stats, live vs backtest comparison | Backtest never mixes with live; comparison matches hand calculation |

**V2:** cTrader API sync, replay, exit analysis, AI agents, mentor/group spaces, widget templates, mobile, sharing, payments.

## 6. Costs
Claude Pro (Claude Code included) · GitHub + Actions free tier · Supabase Free × 2 · Vercel Hobby · free fonts and libraries = $0 extra. Price data source: TBD in decision 1.

## 7. Risks
| Risk | Mitigation |
|---|---|
| Parity scope is large | Phases 4–5 split into sub-PRs; fixed dashboard before templates |
| Design drifts back to generic | design-direction.md checklist + ui-reviewer on every UI PR |
| Copying TradeZella too literally | Layout only; no logos, icons, illustrations or copy |
| Pro usage limits | Plan mode, small tasks; usage credits or Max only if constant |
| Rule logic drifts from docs | rules-auditor + tests on every calculation |
