# Gate D checklist: every lab screen, both themes

*History. Since 3R-i-c (25 Nov 2026) the `/lab/strategies/*` and versioned `/lab/settings/tags/*` routes below are gone; the Models lab is `/lab/models/*`.*

**Preview:** [PR #15](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab), the latest commit on `phase-1c-xii-empty-sign-in`. It needs a Vercel login (Deployment Protection).
**Exit (phase-1.md):** Ikram approves every lab screen in both themes. Fixture numbers match `fixtures.md`. No blank R without a visible reason.
**Size (as of 23 Nov 2026):** 144 URLs: 81 in `routes.ts` (Part 1) and 63 built pages that are not (Part 2). `routes.ts` has grown since; this list is the Gate D record.

## How to review

1. Open the preview and pick a theme with the toggle in the top bar. The choice carries across pages.
2. Go through Part 1 in Midnight, then again in Marble. Mark `[x]` or tell Claude Code the ID, theme and problem, for example "A12 Marble: chart label clipped".
3. Scan Part 2. These pages reuse Part 1 layouts with other data. They were captured in both themes and reviewed by ui-reviewer on 23 Nov, and its findings are fixed. `pnpm screens` still does not capture them.
4. Answer the decisions in Part 3.
5. Say "Gate D approved". Claude Code then records it in `docs/00-handoff.md`.

Sign-in stays on the dark night sky in both themes by design, so check its controls and text in Marble rather than its background.

**Check on each screen (design-direction §8):** layout matches the reference or a §4 difference · one hero · gold only for action, active, focus, achievement · tabular numbers, prices in mono, win/loss has sign and colour · no blank R without a reason · tag statistics show a count and grey under about 10 trades · readable in both themes · mythos only where §6 allows.

## Part 1: routes.ts (81)

### Design system and shell (4)

| ID | Midnight | Marble | Screen | What to look at |
|---|---|---|---|---|
| A1 | [ ] | [ ] | [Design system](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/system) | Tokens, type, primitives and components in both themes. |
| A2 | [ ] | [ ] | [Dashboard](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/dashboard) | App shell and the Dashboard with the fixture month; the view-mode switch drives every amount. |
| A3 | [ ] | [ ] | [Dashboard, Filters open](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/dashboard?filters=open) | The Filters panel open over the Dashboard. |
| A4 | [ ] | [ ] | [Collapsed sidebar](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/collapsed) | The shell with the sidebar collapsed to its icon rail. |

### Trade page (5)

| ID | Midnight | Marble | Screen | What to look at |
|---|---|---|---|---|
| A5 | [ ] | [ ] | [Trade page, unreviewed](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/19-nov) | 19 Nov: Stats tab, chart placeholder with screenshots, notes. |
| A6 | [ ] | [ ] | [Trade page, reviewed with an automatic fail](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/16-nov?tab=strategy) | 16 Nov: rubric 4/5 with the star II reason, no DXY confirmation, rule break; the review in Notes. |
| A7 | [ ] | [ ] | [Trade page, executions and review note](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/16-nov?tab=executions&pane=notes) | 16 Nov: the fills, and the structured review in the shape of the review note. |
| A8 | [ ] | [ ] | [Trade page, data-integrity flags](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/12-oct) | 12 Oct: stop equals entry (No stop, no R), MFE below the exit, note levels that differ from the trade. |
| A9 | [ ] | [ ] | [Trade page, Running P&L](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/19-nov?pane=running-pnl) | 19 Nov: running P&L from the fills only, until price data. |

### Trades (4)

| ID | Midnight | Marble | Screen | What to look at |
|---|---|---|---|---|
| A10 | [ ] | [ ] | [Trades, Day view](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trades/day) | Day cards newest first, 19 Nov opened to its trades; running result and stats per day. |
| A11 | [ ] | [ ] | [Trades, Week view](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trades/week) | Monday-start week cards: Mon–Fri tiles and bars, stats and the week's Discipline score. |
| A12 | [ ] | [ ] | [Trades, Table view](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trades/table) | Summary strip and every trade in a dense table with selection and pagination. |
| A13 | [ ] | [ ] | [Trades, column chooser](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trades/table?columns=open) | The Table view with its column chooser open. |

### Start My Day (5)

| ID | Midnight | Marble | Screen | What to look at |
|---|---|---|---|---|
| A14 | [ ] | [ ] | [Start My Day, Plan & Trade](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/start-my-day/plan) | 19 Nov: ritual stages with bow and moon, the memo template, screenshots, the week's events with news rules applied. |
| A15 | [ ] | [ ] | [Start My Day, template picker](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/start-my-day/plan?templates=open) | The template list with a preview; the Pre-Market Bias Memo is the default. |
| A16 | [ ] | [ ] | [Start My Day, import pending](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/start-my-day/plan?import=pending) | The Import banner for a last trading day not yet imported (a sample state: 18 Nov is imported in the fixtures). |
| A17 | [ ] | [ ] | [Start My Day, every news-rule state](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/start-my-day/news-rules) | A sample week (lab only): CPI before London and in London, Retail Sales window, FOMC after the close, FOMC minutes, an ECB and a Canadian warning, no restriction. |
| A18 | [ ] | [ ] | [Start My Day, Review your day](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/start-my-day/review) | Today's result, win rate and session; the day's trade; 1–10 mood, sleep and confidence; Finish my day. |

### Reports (11)

| ID | Midnight | Marble | Screen | What to look at |
|---|---|---|---|---|
| A19 | [ ] | [ ] | [Reports, Performance](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/performance) | Two metric charts with pickers and grouping; Summary, Days and Trades figures. |
| A20 | [ ] | [ ] | [Reports, Overview](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/overview) | Best and lowest month, the two-column stats table, cumulative and daily charts; gross only in $, % and pips. |
| A21 | [ ] | [ ] | [Reports, Tags: Setups](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/tags/setups) | Headline cards, two charts, the summary table and the tag × pair cross analysis; low samples greyed. |
| A22 | [ ] | [ ] | [Reports, Tags: Mistakes](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/tags/mistakes) | Mistakes ranked by their cost in R against the trades with no mistake (Ikram, 18 Nov). |
| A23 | [ ] | [ ] | [Reports, Tags: Trend](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/tags/trend) | An SMC-only category: only the SMC trades carry it. |
| A24 | [ ] | [ ] | [Reports, Compare](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/compare) | Two filter groups (sample: EUR/USD vs USD/CAD) and the generated comparison with both cumulative curves. |
| A25 | [ ] | [ ] | [Reports, Compare before generating](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/compare/empty) | The two filter groups and the empty state before Generate report. |
| A26 | [ ] | [ ] | [Reports, Calendar](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/calendar) | Year view with traded days, the November month with weekly results, cumulative chart, overall evaluation, statistics. |
| A27 | [ ] | [ ] | [Reports, Recaps & Insights](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/recaps) | The recap list: two weekly recaps due and the sample monthly recap. |
| A28 | [ ] | [ ] | [Reports, a weekly recap](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/recaps/weekly-2026-11-02) | Week of 2 Nov: headline figures, by model and setup, rule breaks, recurring mistakes, Fix this first. |
| A29 | [ ] | [ ] | [Reports, the sample monthly recap](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/recaps/monthly-2026-11-01) | November so far, marked as a sample: rule breaks 2 (−2.11R), Fix this first. |

### Add trade and Import (9)

| ID | Midnight | Marble | Screen | What to look at |
|---|---|---|---|---|
| A30 | [ ] | [ ] | [Add trade, empty](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/add-trade) | The executions table with stop, target, model and setup; required fields marked, Save disabled. |
| A31 | [ ] | [ ] | [Add trade, 19 Nov entered](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/add-trade/filled) | The live preview: risk, planned 2.00R, net +1.95R after commission; window and session derived. |
| A32 | [ ] | [ ] | [Add trade, stop on the wrong side](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/add-trade/no-stop) | The No stop flag in place of R; Save blocked until the stop is fixed or No stop is ticked. |
| A33 | [ ] | [ ] | [Add trade, missed trade](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/add-trade/missed) | Planned entry, stop and target instead of fills. |
| A34 | [ ] | [ ] | [Import, upload](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/import) | Time zone (cTrader server time), file currency and the drop zone. |
| A35 | [ ] | [ ] | [Import, preview](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/import/preview) | The month's export again: 1 new, 11 already imported; the column mapping. |
| A36 | [ ] | [ ] | [Import, first import](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/import/first) | 12 new trades; 6 need their initial stop because the file shows a moved stop. |
| A37 | [ ] | [ ] | [Import, done](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/import/done) | The count, Undo import and the way to the trades. |
| A38 | [ ] | [ ] | [Import, first import done](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/import/first/done) | 12 trades imported, 6 with the No stop flag; Undo import asks first. |

### Notebook (10)

| ID | Midnight | Marble | Screen | What to look at |
|---|---|---|---|---|
| A39 | [ ] | [ ] | [Notebook, trade note](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook) | Folders, note list and the 18 Nov trade note: stats strip, View trade details, the structured review. |
| A40 | [ ] | [ ] | [Notebook, trade note with an automatic fail](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/16-nov) | 16 Nov: automatic fail and rule break in the review. |
| A41 | [ ] | [ ] | [Notebook, 12 Oct trade note](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/12-oct) | No stop; the old note's levels as a flagged legacy line; the strip falls back to $. |
| A42 | [ ] | [ ] | [Notebook, empty trade note](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/19-nov) | 19 Nov is unreviewed: its note is listed and empty, with Use a template. |
| A43 | [ ] | [ ] | [Notebook, template picker](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/19-nov/templates) | The star table is the trade-note default; the full audit rubric §2 template is offered. |
| A44 | [ ] | [ ] | [Notebook, daily journal](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/18-nov) | Day strip (summed net, W/BE/L, day result) with the unfilled memo and Session review, labelled as a sample. |
| A45 | [ ] | [ ] | [Notebook, today's journal](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/19-nov) | 19 Nov: plan done 07:12, day in progress, no recap yet. |
| A46 | [ ] | [ ] | [Notebook, journal with no trades](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/4-nov) | 4 Nov: a journaled day with no trades. |
| A47 | [ ] | [ ] | [Notebook, session recap](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/18-nov) | A sample Sessions Recap note: Session review, mood, sleep and confidence not recorded. |
| A48 | [ ] | [ ] | [Notebook, empty folder](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/my-notes) | My notes with no notes: the empty state. |

### Models (11)

| ID | Midnight | Marble | Screen | What to look at |
|---|---|---|---|---|
| A49 | [ ] | [ ] | [Models](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies) | SLQ, Traditional SMC and SMC 2.0 as three rows, with headline cards comparing them. |
| A50 | [ ] | [ ] | [Models, card view](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/grid) | The three models as cards. |
| A51 | [ ] | [ ] | [SLQ, overview](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/slq) | Header with net result and stats; statistics, minimum reward, risk and setups. |
| A52 | [ ] | [ ] | [SLQ, rules](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/slq/rules) | The SLQ rubric, one row per star with follow rate, then its automatic fails. |
| A53 | [ ] | [ ] | [Traditional SMC, rules](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/traditional-smc/rules) | The Traditional SMC rubric; dual sweep is not one of its automatic fails. |
| A54 | [ ] | [ ] | [SMC 2.0, overview](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/smc-2-0) | Two trades: every figure greyed with its count. |
| A55 | [ ] | [ ] | [SLQ, taxonomy](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/slq/taxonomy) | The tag categories an SLQ trade carries (no Trend, POI or Premium/Discount). |
| A56 | [ ] | [ ] | [SLQ, executed trades](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/slq/trades) | The SLQ trades in the trade table. |
| A57 | [ ] | [ ] | [SLQ, missed trades](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/slq/missed) | Empty state until the trade type exists. |
| A58 | [ ] | [ ] | [SLQ, notes](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/slq/notes) | An empty model note. |
| A59 | [ ] | [ ] | [SLQ, versions](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/slq/versions) | The current version and the reviews graded on it. |

### Progress Tracker (2)

| ID | Midnight | Marble | Screen | What to look at |
|---|---|---|---|---|
| A60 | [ ] | [ ] | [Progress Tracker](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/progress) | Streak, period score, today's rules by group, the day-score heat map and the current rules with follow rate. |
| A61 | [ ] | [ ] | [Progress Tracker, edit rules](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/progress/edit) | The rules editor, look only. |

### Settings (10)

| ID | Midnight | Marble | Screen | What to look at |
|---|---|---|---|---|
| A62 | [ ] | [ ] | [Settings, accounts](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/settings/accounts) | Your accounts with each firm's rules, and your own rules for all accounts. |
| A63 | [ ] | [ ] | [Settings, add account](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/settings/accounts/add) | The account form for any prop firm, with optional firm rules. |
| A64 | [ ] | [ ] | [Settings, FTMO account](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/settings/accounts/ftmo-100k) | The FTMO account with its limits entered from FTMO's terms. |
| A65 | [ ] | [ ] | [Settings, trading](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/settings/trading) | Forex only; breakeven threshold ±0.1R. |
| A66 | [ ] | [ ] | [Settings, take profit / stop loss](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/settings/rules-fees) | No default rules yet: they apply only to newly imported trades. |
| A67 | [ ] | [ ] | [Settings, commissions](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/settings/rules-fees/commissions) | $5 per lot round turn on the FTMO account. |
| A68 | [ ] | [ ] | [Settings, add commission rule](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/settings/rules-fees/commissions/add) | The Add rule dialog with its checks. |
| A69 | [ ] | [ ] | [Settings, tags](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/settings/tags) | Every tag with its playbook description and Used count. |
| A70 | [ ] | [ ] | [Settings, tag categories](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/settings/tags/categories) | Each tag category with the models that carry it. |
| A71 | [ ] | [ ] | [Settings, import history](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/settings/import-history) | The lab's two sample imports with Undo. |

### Sign-in (2)

| ID | Midnight | Marble | Screen | What to look at |
|---|---|---|---|---|
| A72 | [ ] | [ ] | [Sign-in](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/sign-in) | Night sky, the bow constellation, the Cinzel headline and one Google button. |
| A73 | [ ] | [ ] | [Sign-in, refused](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/sign-in/refused) | An account not on the allowlist: the reason in ochre. |

### Empty states and loading (8)

| ID | Midnight | Marble | Screen | What to look at |
|---|---|---|---|---|
| A74 | [ ] | [ ] | [Empty states](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/empty) | Index of the brand-new-account screens. |
| A75 | [ ] | [ ] | [Empty, Dashboard](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/empty/dashboard) | No trades yet: KPIs show no data; Import trades. |
| A76 | [ ] | [ ] | [Empty, Trades](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/empty/trades) | No trading days yet. |
| A77 | [ ] | [ ] | [Empty, Reports](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/empty/reports) | Reports fill in after your first trades. |
| A78 | [ ] | [ ] | [Empty, Models](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/empty/models) | The three models with no trades. |
| A79 | [ ] | [ ] | [Empty, Progress Tracker](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/empty/progress) | Today's rules open or not applicable; streak 0. |
| A80 | [ ] | [ ] | [Empty, Start My Day](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/empty/start-my-day) | 0 of 5 stages, no trades to review. |
| A81 | [ ] | [ ] | [Loading](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/empty/loading) | Loader and Dashboard skeletons. |

## Part 2: built but not in routes.ts (63)

### Lab index (1)

| ID | Midnight | Marble | Page |
|---|---|---|---|
| B1 | [ ] | [ ] | [/](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab) |

### Trade pages (10)

| ID | Midnight | Marble | Page |
|---|---|---|---|
| B2 | [ ] | [ ] | [/trade/2-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/2-nov) |
| B3 | [ ] | [ ] | [/trade/3-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/3-nov) |
| B4 | [ ] | [ ] | [/trade/5-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/5-nov) |
| B5 | [ ] | [ ] | [/trade/6-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/6-nov) |
| B6 | [ ] | [ ] | [/trade/9-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/9-nov) |
| B7 | [ ] | [ ] | [/trade/11-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/11-nov) |
| B8 | [ ] | [ ] | [/trade/12-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/12-nov) |
| B9 | [ ] | [ ] | [/trade/13-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/13-nov) |
| B10 | [ ] | [ ] | [/trade/17-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/17-nov) |
| B11 | [ ] | [ ] | [/trade/18-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/trade/18-nov) |

### Reports: tag categories and weekly recap (7)

| ID | Midnight | Marble | Page |
|---|---|---|---|
| B12 | [ ] | [ ] | [/reports/recaps/week-2026-11-09](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/recaps/weekly-2026-11-09) |
| B13 | [ ] | [ ] | [/reports/tags/executionWindow](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/tags/executionWindow) |
| B14 | [ ] | [ ] | [/reports/tags/model](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/tags/model) |
| B15 | [ ] | [ ] | [/reports/tags/news](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/tags/news) |
| B16 | [ ] | [ ] | [/reports/tags/poi](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/tags/poi) |
| B17 | [ ] | [ ] | [/reports/tags/premiumDiscount](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/tags/premiumDiscount) |
| B18 | [ ] | [ ] | [/reports/tags/session](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/reports/tags/session) |

### Notebook: trade notes (10)

| ID | Midnight | Marble | Page |
|---|---|---|---|
| B19 | [ ] | [ ] | [/notebook/trade/2-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/2-nov) |
| B20 | [ ] | [ ] | [/notebook/trade/3-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/3-nov) |
| B21 | [ ] | [ ] | [/notebook/trade/5-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/5-nov) |
| B22 | [ ] | [ ] | [/notebook/trade/6-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/6-nov) |
| B23 | [ ] | [ ] | [/notebook/trade/9-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/9-nov) |
| B24 | [ ] | [ ] | [/notebook/trade/11-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/11-nov) |
| B25 | [ ] | [ ] | [/notebook/trade/12-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/12-nov) |
| B26 | [ ] | [ ] | [/notebook/trade/13-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/13-nov) |
| B27 | [ ] | [ ] | [/notebook/trade/17-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/17-nov) |
| B28 | [ ] | [ ] | [/notebook/trade/18-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/trade/18-nov) |

### Notebook: daily journal (11)

| ID | Midnight | Marble | Page |
|---|---|---|---|
| B29 | [ ] | [ ] | [/notebook/day/2-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/2-nov) |
| B30 | [ ] | [ ] | [/notebook/day/3-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/3-nov) |
| B31 | [ ] | [ ] | [/notebook/day/5-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/5-nov) |
| B32 | [ ] | [ ] | [/notebook/day/6-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/6-nov) |
| B33 | [ ] | [ ] | [/notebook/day/9-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/9-nov) |
| B34 | [ ] | [ ] | [/notebook/day/10-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/10-nov) |
| B35 | [ ] | [ ] | [/notebook/day/11-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/11-nov) |
| B36 | [ ] | [ ] | [/notebook/day/12-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/12-nov) |
| B37 | [ ] | [ ] | [/notebook/day/13-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/13-nov) |
| B38 | [ ] | [ ] | [/notebook/day/16-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/16-nov) |
| B39 | [ ] | [ ] | [/notebook/day/17-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/day/17-nov) |

### Notebook: session recaps (12)

| ID | Midnight | Marble | Page |
|---|---|---|---|
| B40 | [ ] | [ ] | [/notebook/recap/2-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/2-nov) |
| B41 | [ ] | [ ] | [/notebook/recap/3-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/3-nov) |
| B42 | [ ] | [ ] | [/notebook/recap/4-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/4-nov) |
| B43 | [ ] | [ ] | [/notebook/recap/5-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/5-nov) |
| B44 | [ ] | [ ] | [/notebook/recap/6-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/6-nov) |
| B45 | [ ] | [ ] | [/notebook/recap/9-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/9-nov) |
| B46 | [ ] | [ ] | [/notebook/recap/10-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/10-nov) |
| B47 | [ ] | [ ] | [/notebook/recap/11-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/11-nov) |
| B48 | [ ] | [ ] | [/notebook/recap/12-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/12-nov) |
| B49 | [ ] | [ ] | [/notebook/recap/13-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/13-nov) |
| B50 | [ ] | [ ] | [/notebook/recap/16-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/16-nov) |
| B51 | [ ] | [ ] | [/notebook/recap/17-nov](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/notebook/recap/17-nov) |

### Models: Traditional SMC (6)

| ID | Midnight | Marble | Page |
|---|---|---|---|
| B52 | [ ] | [ ] | [/strategies/traditional-smc](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/traditional-smc) |
| B53 | [ ] | [ ] | [/strategies/traditional-smc/missed](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/traditional-smc/missed) |
| B54 | [ ] | [ ] | [/strategies/traditional-smc/notes](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/traditional-smc/notes) |
| B55 | [ ] | [ ] | [/strategies/traditional-smc/taxonomy](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/traditional-smc/taxonomy) |
| B56 | [ ] | [ ] | [/strategies/traditional-smc/trades](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/traditional-smc/trades) |
| B57 | [ ] | [ ] | [/strategies/traditional-smc/versions](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/traditional-smc/versions) |

### Models: SMC 2.0 (6)

| ID | Midnight | Marble | Page |
|---|---|---|---|
| B58 | [ ] | [ ] | [/strategies/smc-2-0/missed](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/smc-2-0/missed) |
| B59 | [ ] | [ ] | [/strategies/smc-2-0/notes](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/smc-2-0/notes) |
| B60 | [ ] | [ ] | [/strategies/smc-2-0/rules](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/smc-2-0/rules) |
| B61 | [ ] | [ ] | [/strategies/smc-2-0/taxonomy](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/smc-2-0/taxonomy) |
| B62 | [ ] | [ ] | [/strategies/smc-2-0/trades](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/smc-2-0/trades) |
| B63 | [ ] | [ ] | [/strategies/smc-2-0/versions](https://chartemis-git-phase-1c-xii-empty-sign-in-ikramrashid1-8539.vercel.app/lab/strategies/smc-2-0/versions) |

## Part 3: decisions the review depends on

Open questions past their "needed by" stage, from `docs/00-handoff.md`.

| Done | Q | Decision | Where you'll see it |
|---|---|---|---|
| [x] | 8 | Does a journaling day count only once it is finished? | Dashboard, Notebook (streak 13) |
| [x] | 15 | Layouts for screens with no TradeZella screenshot: accept as built? | See `design/reference/tradezella/INDEX.md`, "Not captured" |
| [x] | 16 | Control borders use the derived `--control-border`: keep, or use filled inputs? | Add trade, Settings forms |
| [x] | 17 | Which "A+" earns the laurel: 5/5 execution or the FRVP modifier? | Trade page, trade log |
| [x] | 19 | Mistake tags ochre, failed star neutral, crimson for rule breaks and automatic fails: confirm? | Trade page (16 Nov) |
| [x] | 21 | Health radar keeps labelled placeholder values until Phase 5: accept? | Dashboard |
| [x] | 24 | Cinzel tracking +3% and 12px labels: update `tokens.json` to match design-direction? | Page titles |
| [x] | 26 | Checked boxes and switches are gold: count "selected" as active, or use a neutral fill? | Trades table, Settings |
| [x] | 27 | Destructive button as outline with bin and confirm; invalid field in ochre? | Import undo, Add trade |
| [x] | 28 | Roman numerals I–V in the review star list: keep, or use 1–5? | Trade page, Models rules |
| [x] | 54 | Trade-note totals: is +8.62R, 4 W / 3 BE / 4 L (11 reviewed trades) right? | Notebook |
| [x] | 79 | 12 Nov is 5/5 with the Mistakes tag `entry can be refined`: keep the laurel? **Yes.** | Trade page (12 Nov) |
| [x] | 80 | 12 Oct is 5/5 with No stop and Data quality flags: keep the laurel? **No, not until resolved.** | Trade page (12 Oct) |

**Build choices still marked "to confirm" in the handoff:**

| Done | Screen | Choice |
|---|---|---|
| [x] | Trades | Commissions stay in $ in every mode, labelled outside $ mode and masked in privacy |
| [x] | Trades | Day and week cards show "of N" beside win rate and profit factor instead of greying |
| [x] | Trades | In R mode the table shows "Net R" once and drops the separate R column |
| [x] | Start My Day | Session timer and Stop trading sit in the ritual bar, not next to the date |
| [x] | Start My Day | KPIs stack in a middle column |
| [x] | Notebook | "My notes" stays a custom folder (feature-parity calls it a system folder) |
| [x] | Models | List has no row checkboxes, column gear, pagination or My / Shared / Templates / Backtest tabs |
| [x] | Models | Tabs sit under the header card; no image slot on the model header |
| [x] | Progress | Heat-map cells are hover only; period score is a bar, not a gauge; no "Today" jump |
| [x] | Settings | Disabled primary buttons keep a faint gold; Back to app always opens the Dashboard; no import date column |
| [x] | Empty states | The new-moon glyph has no lit rim on `raised` |

## Approval record

| Item | Result | Date |
|---|---|---|
| Part 1, Midnight | Approved | 23 Nov 2026 |
| Part 1, Marble | Approved | 23 Nov 2026 |
| Part 2 | Approved | 23 Nov 2026 |
| Part 3 decisions | Approved | 23 Nov 2026 |
| `/lab/system` (1B exit) | Approved | 23 Nov 2026 |
| **Gate D approved by Ikram** | **Approved** (commit `a291bff`) | 23 Nov 2026 |
