# Phase 5 — Analytics

**Plan approved by Ikram on 29 Nov 2026** (plan mode). This spec is the written form of that plan, for his approval in the spec PR. Sub-phases 5A–5F, stacked; each ends with Ikram's approval on its preview.

## Context
Phase 4 is live. Prod has migrations 0001–0025, and `main` has #57 merged.

The analytics that make up the master-plan Phase 5 row exist only in the lab:
- the Dashboard's Health and Discipline radars, heat map, charts, calendar, scatter plots and recent trades;
- Reports (Performance, Overview, Tags, Compare, Calendar, Recaps);
- the Filters panel.

The live Dashboard shows only the KPI row, the challenge cards, the Today card and Getting started.

**Exit (master-plan §5):** every figure matches a hand calculation on the fixture set, and each insight and automatic fail has a test.

**Decided before this spec (Ikram, 29 Nov 2026):**
- **Health score (closes Q9 and Q12).** It keeps the documented six metrics and weights (feature-parity "Health score"), with these fixes:
  - max drawdown % and the consistency value are clamped to 0–100 before scoring;
  - below 1.8, profit factor and avg win / avg loss score linearly from 0 at 1.0 to 50 at 1.8, so there is no jump from 50 to 20; at 1.0 or below they score 0;
  - the recovery-factor bands stay as documented: they meet at 69 / 70 at 3.0, but 3.49 (89) → 3.5 (100) still jumps; *(settled 29 Nov: kept; a profit with no fall scores 100, feature-parity "Settled at 5B")*;
  - *(settled 29 Nov)* an axis with no data (e.g. no losses, so no avg win / avg loss) shows "—" and the score is left out, never 0;
  - the whole score is greyed under 10 trades with R.
- **What-If, the pivot grid and the custom stats builder** come last (5F), after the Dashboard, reports and insights are live.
- **No price data in Phase 5.** The candlestick chart, MAE/MFE computed from prices, the running P&L from prices and price-path insights move to **V2**, with the commercial source chosen alongside Q112. Hand-entered MAE/MFE (4B-iii-b) may still feed insights where it is recorded.
- **Q125 closed:** backtest accounts are left out of the Dashboard and Reports, as Q145 does for Today and Progress. Phase 6 gives them their own view.

## Approach
**One pattern for every screen:** a server dataset feeds core figures, which feed presentational components through props.
- The lab and the app share the components.
- The lab runs the fixture month through the same core functions, so the hand-calculated fixture figures stay the test oracle.
- This follows what 4A did for `trades-data.ts`, and what `ModelDetail` and the Progress screen already do.

**Reused, not rewritten:**

| Area | What we reuse |
|---|---|
| Core stats | `packages/core/src/stats/`: `periodStats`, `reportStats`, `expectancyR`, `maxDrawdown`, `recoveryFactor`, `realisedPath`, `dailyDrawdowns`, `longestStreak`, `longestDayStreak`, `tradeResult`, `dayResult`. All handle nullable R |
| Grading | `apps/web/src/lib/grading/figures.ts` (`ruleStats`, `disciplineOf`, `sectionRate`) and `lib/models/figures.ts` |
| Charts | `components/charts/*`: `CumulativeRChart`, `DailyRBars`, `DrawdownChart`, `BalanceChart`, `TradeTimeScatter`, `TradeDurationScatter`, `ScoreRadar`, `WinGauge`, `ProfitRing`, `TwoBar` |
| Other components | `HeatMap`, `MonthCalendar`, `StatWidget`, `SampleSized`, `DashboardCard`; `components/reports/stat-parts.tsx` |
| Live data | `lib/trades/ledger.ts`, `lib/dashboard/views.ts`, `lib/progress/view.ts`, `lib/accounts/selection.ts` (the account cookie), `lib/view-mode.ts` |
| Filters | `components/filter-panel.tsx`, `lib/filters.ts` |

**The dataset** (`apps/web/src/lib/analytics/dataset.ts`) is one cached read per request:
- **what it reads:** live, closed trades on the selected active accounts, not backtest (Q125), with:
  - their legs, for the realised path;
  - their tag ids;
  - each trade's stored grade summary (verdict, A+, section results, rule results);
  - the day entries (mood, sleep, confidence, closed);
- **paging:** 1000-row pages up to **20,000 trades**, with a visible "capped" note past that. SQL aggregates wait for Q112 (single-user scale);
- **trade types:** missed and sample trades are left out before any stat. A "Include missed trades" filter can bring missed trades in where the report allows it (feature-parity decision 4).

**Core `packages/core/src/analytics/`** is pure and tested with Vitest. It is ported from `apps/web/src/lab/reports-data.ts` with nullable R. The lab's code assumes R is never null and reads the fixtures directly.

| File | Ported from (lab) | Notes |
|---|---|---|
| `filter.ts` | `filterRows` | The trade predicate for every filter category below |
| `days.ts` | `dayStats`, `performanceSeries`, `monthHeadline` | Day stats; day, week and month series; Monday weeks |
| `tags.ts` | `tagReport` | Per-tag stats, mistake cost against clean graded trades, the tag × symbol grid. Adds a **"No window" / "No session"** bucket for trades opened outside every window (4B-ii note) |
| `models.ts` | `byModel` | Per-model figures; per-rule figures stay in `lib/grading/figures.ts` |
| `compare.ts` | `compareGroups`, `deepestFallR` | Any two filtered sets |
| `calendar.ts` | `yearCalendar` | Any year (the lab's is hard-coded to Nov 2026) |
| `recaps.ts` | `recaps` (with its internal `buildRecap`) | Any period, in the user's zone |
| `health.ts` | new | The decided formula |
| `buckets.ts` | new (5D) | Day & Time, Symbols, Risk, Wins vs Losses |
| `insights/` | new (5E) | Fill-based rules |

`apps/web/src/lab/reports-data.ts` becomes an adapter over these, and every lab test passes unchanged.

**Filters and the date range live in the URL** (search params):
- server pages compute filtered figures, links can be shared, and Back works;
- the account selection stays in its cookie;
- the `lib/filters.ts` zustand store becomes a thin client over the URL.

**Date range presets:** This month, Last month, This year, All time, Custom (two dates in your zone). The Dashboard defaults to All time for the KPIs. The month calendar and cumulative chart open on the current month, with month and year jump (design-direction §2.2).

**Filter categories**, built from your own data. No template or hard-coded list (non-negotiable 1).

| Category | Options |
|---|---|
| General | Symbol (your instruments), Side, Intraday / Multiday, Result (win / breakeven / loss on net R, ±0.1R), Has R / No R, R-multiple range, Lots range, Entry / exit price range, Graded / Not graded |
| Tags | One multi-select per tag category in your library (pick-one categories as single select) |
| Day & Time | Weekday, Session and Execution window (from your settings, plus "None"), Hour, Date |
| Model | Your models plus "No model"; Discretionary (counted by default on the Dashboard and the trade log, which are ledgers; "Leave out" or "Only" as a filter; a model's figures and Discipline leave them out on their own, Q140); Rule break; Hard rule missed (automatic fail); A+; Score |
| Psychology | Mood, sleep, confidence (1–10 ranges), Emotion |
| Trade type | Include missed trades (off by default) |
| Insights | Each insight (5E) |

Open / Closed is not a filter, because stats use closed trades only.

**The known search-param issue** (handoff 1C-ii) is fixed first in 5A: a route with a query leaves a hidden prerendered copy in the DOM.

---

### 5A — Analytics core and filters (`phase-5a-analytics-core`; no migration)
- Fix the search-param hidden-copy issue, with an e2e test that no hidden duplicate is left.
- Core `analytics/`: `filter`, `days`, `tags`, `models`, `compare`, `calendar`, `recaps`, `health`, all tested on the fixture month (below) and on boundary cases:
  - trades with no R;
  - breakeven exactly at ±0.1R;
  - empty sets, which give "—", never 0R or 0%;
  - mixed currencies (Q93).
- The lab's `reports-data.ts` becomes an adapter over core. Every lab test passes unchanged. The lab Overview's gross average trade in R is fixed: it now divides by trades with R (4A note).
- `lib/trades/kpis.ts` and `periods.ts` call core `periodStats` instead of re-counting. Their figures are unchanged (tests).
- `lib/analytics/dataset.ts`, the live filter categories, URL filter state and the date range. `PageHeader`'s Filters and date picker go live on the Dashboard and Trades. The live Trades views read the same filters.
- Reviews: rules-auditor and server-code-reviewer; ui-reviewer on the Filters panel and the date picker.

**Done in 5A (29 Nov 2026, branch `phase-5a-analytics-core`):**
- **The search-param "hidden copy" is not a leftover bug.** With a whole page as the Suspense fallback, React streams the real page into a hidden `S:0` block and swaps it in when its script runs. So the raw HTML holds two copies, but once loaded the browser holds one. Checked on `/lab/dashboard?filters=open` and `/lab/trade/19-nov?tab=strategy`, and guarded by an e2e test after a URL change. The live pages suspend only the filtered parts, with skeletons.
- **Core `analytics/`:**
  - `trade`: the `AnalyticsTrade` shape;
  - `dates`: Monday weeks, day keys;
  - `days`: `tradeDays`, `dayStats`, `performanceSeries`;
  - `tags`: `tagReport`, with mistake cost and the none bucket;
  - `groups`: `byModel`, `groupLines`, `deepestFallR`, `compareSide`;
  - `calendar`;
  - `recaps`: `dueRecaps`, `recapFigures`;
  - `health`: `healthScore`, `consistencyPct`;
  - `filter`: `matchesFilter`, `filterTrades`.
  Core `stats/` gains `resultCounts` and a per-trade `breakevenR`.
- **The lab's `reports-data.ts` is an adapter over core,** and all 534 lab tests pass unchanged. The Overview's gross average R now divides by trades with R.
- **`kpis.ts` and `periods.ts`** call core `resultCounts`. Their figures are unchanged (tests).
- **Live:**
  - `lib/analytics/dataset.ts`:
    - up to 20,000 trades, newest kept, with a probe row;
    - backtest accounts left out;
    - grades and tags read only for the loaded trades, by trade id;
    - only a grade's rule groups read from its snapshot;
  - `filter-params.ts`: URL ↔ filter and date range; at most 50 values per param, decimals only;
  - `scope.ts`, `narrow.ts`;
  - the Dashboard's KPI row and the three Trades views follow the URL's filters and date range;
  - the challenge and Today cards stay on every trade;
  - past the cap the KPI row says so;
  - a failed read under active filters withholds the rows rather than showing them unfiltered.
- **Lab:** `/lab/app-shell/with-trades` takes the same URL params on the fixture month. The filtered capture is in `routes.ts`, and `e2e/lab-filters.spec.ts` covers Apply, Cancel, chips, Clear all, the ranges and axe in both themes.
- **Reviews:**
  - server-code-reviewer findings fixed: whole-user reads of grades and tags with silent caps; the snapshot transfer; discretionary trades hidden by default; the cap never shown; unfiltered rows on a failed read; URL limits.
  - rules-auditor findings fixed:
    - model lines (`byModel`, a recap's by model) leave discretionary trades out (Q140);
    - "Fix this first" shows the n the cost used;
    - a rule-break net R with no R is null;
    - ties are compared within floating-point noise;
    - a field (session, window) reports like a tag with its none bucket (`valuesOf`);
    - a grade's hard rules are read only from a schema 1 snapshot.
  - ui-reviewer findings fixed:
    - a scope line ("Filtered: N trades · range") above the figures the filters change, and the Day and Week hero names the range in place of "all time";
    - a filtered set under 10 trades is greyed, and says so;
    - no matching trades shows one message with Clear filters;
    - the panel keys each group by id, so your own tag category can't collide with a built-in one;
    - either-or options (yes/no pairs, pick-one categories) allow one choice;
    - Home and End in the category list, and solid focus outlines;
    - a failed filter read says "Filters unavailable: reload the page" in place of a placeholder.
  - rules-auditor findings noted:
    - core money sums assume one currency, and callers show none for a mixed selection (Q93), as `kpiFigures` does;
    - the lab's day key is the open day (fixture trades are intraday, so no figure changes);
    - the lab's week label hard-codes "Nov". Accepted for now: the Dashboard and Trades read trades up to three times (ledger, list, dataset); deriving the others from the dataset comes with 5B.
- **Decided (Ikram, 29 Nov 2026), PR #60 preview approved:**
  - discretionary trades count by default on the Dashboard and the trade log, so equity and drawdown stay reconciled; leaving them out is a filter with a chip;
  - **Q153:** consistency scores 0 when the period is net losing or flat, has fewer than two profitable days, or its best day is at least its net (core `consistencyPct` returns `CONSISTENCY_WORST`); profits stay each day's net money;
  - **Q154:** the mistake-cost clean baseline is graded trades with no Mistakes tag, **no rule break and no hard rule missed**; mistake-free discretionary trades count (not one that missed a hard rule), and the Discretionary filter removes them first when it is set to leave them out.
- **Applied, to confirm:**
  - on the Trades views, a row the dataset doesn't hold (a missed or sample trade, or one on a backtest account) shows only while no filter beyond the date range is on;
  - the view tabs don't carry the filters across.

### 5B — The full Dashboard (`phase-5b-dashboard`; no migration)
- The fixed layout of design-direction §2.2 on real data, wired to the filters and the date range. Rows 1–5:
  1. the KPI row (live since 4B-iii-a);
  2. Discipline and Health in one tabbed card (Discipline first), the Progress heat map (live `progressHeatMap`) and Cumulative P&L;
  3. Net daily P&L, Recent trades (the Open positions tab is hidden until open positions exist, Q123) and Account balance (the ledger);
  4. the month calendar (weekly totals, journal icon on logged days) and Drawdown (realised, from the legs);
  5. the Trade time and Trade duration scatter plots.
- Today's banner, the challenge cards and Getting started keep their places. The Dashboard slogan shows once the Dashboard has data (Q92).
- Lab first: the Health score on the fixture month, with each axis's value and score, for Ikram's check. The fixture month gets its Health values (closes Q9 in `fixtures.md`).
- **Q30 closed (29 Nov):** both % bases kept, labelled (feature-parity "% view").

**Done in 5B-ii (29 Nov 2026, branch `phase-5b-ii-dashboard-live`):** the real Dashboard's rows 2–5; see the handoff "Done on 29 Nov (5B-ii)" and feature-parity "On the live Dashboard".

**Done in 5B-i (29 Nov 2026, branch `phase-5b-dashboard`, lab only):** see the handoff "Done on 29 Nov (5B-i)". Decided: Q30 (both bases, labelled), the Health edge cases (feature-parity "Settled at 5B"), drawdown fill by fill. 5B-ii wires the live page: the dataset reads each trade's fills, its grade snapshot and the journal days; the ledger gives the opening balance (and payouts and resets inside a period); missed and sample trades stay out before `dashboardFigures` (with a test).

### 5C — Reports, part one (`phase-5c-reports-1`; no migration)
- **Drawdown on Reports:** since 5B the Dashboard and Health take the realised drawdown fill by fill (−1.14% on the fixture month); the lab Reports (Overview, Performance) still take it at each trade's close (−1.11%, recovery factor 9.19). 5C moves Reports to `realisedPoints` too. Fill by fill, each entry's half commission opens a small dip, so the episode list and the average drawdown change as well: **show Ikram those figures at 5C's Checkpoint A** before replacing the approved ones.
- The live Reports shell, with the tabs of design-direction §2.8 (Performance · Overview · Reports ▾ · Compare · Calendar · Recaps & Insights). Tabs not built yet stay hidden (3R-iv).
- **Performance:** two charts with metric pickers, "+ Add metric", Day / Week / Month grouping, and Summary / Days / Trades.
- **Overview:** the full stat list (feature-parity "Overview stat list"), with the Net / Gross switch outside R.
- **Tags:** one tab per category in your library, with headline cards, two charts, the summary table and the tag × symbol grid. Mistakes are ranked by cost (design-direction §4), and the no-window / no-session bucket is included.
- **Models report:** per model and per rule (follow rate, net, PF, win rate, rule cost), from the stored snapshots.
- The report components take data as props; the lab pages pass the fixture month.
- **Needs before 5C:**
  - Q7 (breakeven trades in profit factor; applied as excluded);
  - Q43 (mistake rows reviewed only?);
  - Q45 (scratch = breakeven; applied);
  - Q77 (the wording for an exact tie).

**Done in 5C-i (30 Nov 2026, branch `phase-5c-reports`, lab):** see the handoff "Done on 30 Nov (5C-i so far)". Decided: Q7, Q43, Q45, Q77 (handoff "Decided on 30 Nov"). The Reports drawdown is fill by fill, with the before / after table for Checkpoint A. 5C-ii: live `/reports` (Performance, Overview, Tags, Models and rules) on the URL's filters and date range; the balance helper split out of `liveDashboardFigures`; the dataset's grade read gains `r` and `gradedAt` for rule cost.

### 5D — Reports, part two (`phase-5d-reports-2`; migration 0026)
- **Live:**
  - Compare (two filter groups built from the filter categories, Generate report);
  - Calendar (year and month views, weekly totals, win-rate card, stats table);
  - Recaps: weekly on the Monday after a Mon–Fri week with 4 or more trades, monthly once the month ends; computed on read; Fix this first, recurring mistakes, by model and setup, rule breaks.
- **0026 `recap_views`:** which recaps you've opened, for the New / Viewed state. It has `user_id` and RLS, is select-only, and is written only by one `security definer` function, `mark_recap_viewed(kind, period_start)`, which is idempotent. It comes with `supabase/tests/recaps_rls.sql`.
- **New reports, lab first (Checkpoint A):**
  - **Day & Time:** weekday, month, week, hour, 30 / 15 / 5-minute buckets and duration;
  - **Symbols:** per instrument;
  - **Risk:** R-multiple buckets, position size, volume, and **risk-rule adherence** (trades above the risk cap, days past the daily stop, Q120);
  - **Wins vs Losses:** the same figures side by side for winners and losers (hold time, size, session, window, model, mistakes). Its definition is written at Checkpoint A, since feature-parity lists only the name;
  - **Mood & psychology:** results by pre-session mood, sleep and confidence band, and by emotion tag.
  Each bucket is greyed under 10 trades with its count.
- **Needs Q126** (does a trading day count on its open day or its close day?) for Day & Time and Calendar. Applied until answered: the day a trade **closed** (feature-parity "closed trades on close day").

**Plan approved by Ikram (30 Nov 2026):** two stacked PRs, 5D-i (lab, Checkpoint A, no migration), then 5D-ii (live, 0026).

**Done in 5D-i (30 Nov 2026, branch `phase-5d-reports-2`, lab):**
- **Core `analytics/buckets.ts`:** `bucketBy`, `dayTimeBuckets`, `symbolBuckets`, `rBandOf`, `capBandOf`, `quartileBuckets`, `riskAdherence`, `daysPastStop`, `winsVsLosses`, `psychologyBuckets`; each bucket's figures come from `reportStats`, with nullable R.
- **Web builders** (pure, shared by the lab and 5D-ii): `lib/reports/buckets.ts`, `calendar.ts` (any year and month, net and gross per day, journal marks, links), `compare.ts` (each group's filters and date range in the URL as `a.*` / `b.*`; a group's name from its picks), `recaps.ts` (the list and recap shapes, ids `weekly-YYYY-MM-DD` / `monthly-YYYY-MM-01`). `reportsFigures` gains each day's dip (`dailyDrawdown.list`).
- **Components take data:** `CompareTab` (two group cards, each with the Filters panel and its own date range, Generate report, Reset), `CalendarTab` (year and month from a view; chart, win rate and statistics from the provider), `RecapsTab` and `RecapView`, and the new `BucketReport`, `RiskReport`, `WinsLossesReport`, `PsychologyReport`.
- **Lab routes:** `/lab/reports/day-time`, `/symbols`, `/risk`, `/wins-losses`, `/psychology` and `/psychology/sample` under Reports ▾; the recap routes are now `/lab/reports/recaps/weekly-2026-11-02` and `/monthly-2026-11-01`. Compare reads `a.*` / `b.*` from the URL; with none it shows the sample.
- **The approved Compare, Calendar and Recap figures are unchanged** (`lab/reports-5d.test.ts` checks them cell by cell against the old lab path, and every bucket section against the Derived line).
- **Reviews:** rules-auditor (maths and the fixture oracle confirmed; fixed: lots bands and day dips masked in privacy, bars and week totals coloured by the sign shown (Q76), the month grid takes each day's result on the selection's band, builder tests) and ui-reviewer (no blocker; fixed: a headline row with one hero, the metric picker in the card header, plain column names, empty R bands and time slots kept, risk bands against the cap, a greyed loss keeps an outline, Wins vs losses cards, units, quiet chips on small sides, Compare's shared Select, removable chips, the header-filters note and the same-groups check, the psychology sample and its action). The ux-reviewer subagent isn't available on this machine. Noted for 5D-ii: read each grade's `riskCapPct` / `riskPct` from its snapshot, and use the pooled Discipline builder in recaps.

**Proposed at Checkpoint A (applied until Ikram decides):**

| Item | Proposal |
|---|---|
| Wins vs Losses | Winners, breakevens and losers side by side: count, net, average, average hold, average lots, average planned R (of N), and the shares by session, window, model and weekday, plus the three most frequent Mistakes tags. Decided on net R with each trade's own breakeven; a trade with no R sits on no side and is counted under the table |
| R-multiple bands | −2R or worse · −2R to −1R · −1R to breakeven · breakeven · breakeven to 1R · 1R to 2R · 2R to 3R · 3R or better · No R (no stop); every band shows, traded or not |
| Risk bands | Planned risk as a share of the cap each trade was graded against: under half · half to 90% · 90% to the cap · above the cap · not checked (ui-reviewer: quartiles of risk % meant nothing against a 1% cap) |
| Lots bands | Up to four bands from your own trades (no fixed sizes); equal sizes share a band; masked in privacy (Q49) |
| Mood, sleep and confidence | 1–3 · 4–6 · 7–10 · Not recorded; the day's scores apply to every trade that day |
| Hold-time bands | Under 5 min · 5–15 · 15–30 · 30–60 min · 1–2 h · 2–4 h · over 4 h |
| Day and time | Weekday, week and month by close day (Q126 applied); hour and 30 / 15 / 5-minute slots by open time, in your zone |
| Risk rules | Trades above the cap they were graded against (exactly on it is within, Q120), and days whose worst realised dip went past your daily stop (exactly on it is within, Q64) |
| Psychology in the lab | The empty state (with Close today): the fixtures hold no mood, sleep, confidence or emotion. `/lab/reports/psychology/sample` shows the populated report on values labelled "Sample values, not from a journal" |
| Headline row | Each bucket report opens with best (the hero), lowest, most active and best win rate of its first card, greyed under 10 trades; Wins vs losses opens with average win ÷ average loss |
| Compare | Each group: the Filters panel, removable chips and its own date range; the header's filters don't apply (said on the page); Generate waits while the two groups are the same |

**Checkpoint A (5D-i) approved by Ikram (30 Nov 2026)** on the PR #68 preview: the proposals table kept as built. Q161, Q162 and Q164 stay as built until he answers.

**Done in 5D-ii (30 Nov 2026, branch `phase-5d-ii-reports-live`, stacked on #68):**
- **Migration 0026** (not applied anywhere yet): `recap_views` (select only) and `mark_recap_viewed(kind, period_start)` (definer; idempotent; a weekly start is a Monday, a monthly start the 1st, and only a recap that is due in your zone). `supabase/tests/recaps_rls.sql` passes on PGlite with every migration.
- **Live pages:** `/reports/compare`, `/calendar` (`?month=YYYY-MM`), `/recaps` and `/recaps/<id>`, `/day-time`, `/symbols`, `/risk`, `/wins-losses`, `/psychology`; every tab is in the Reports nav.
  - Compare and Recaps take every trade on the selected accounts (less backtest, Q125); the header shows no filters there. Calendar takes the header's filters over its own month; the date range doesn't apply. The bucket reports take the filters and the date range.
  - A recap is computed on read (core `dueRecaps`, `recapFigures`), with Discipline pooled over its graded trades (Q139, Q140) and each rule break's reason from its snapshot. Opening a recap marks it viewed from the browser after it draws, never during a render.
  - Risk reads each grade's risk % and cap from its snapshot (Q120, Q121). Mood & psychology reads the journal's scores by close day (Q163 applied) and each grade's emotion.
- **Data:** the dataset reads each grade's emotion and snapshot risk; `lib/reports/live.ts` reads day scores and recap views; `lib/reports/live-5d.ts` holds the pure builders; `lib/reports/tabs.ts` the tab list (plain data, shared by server and client).
- **Lab twins:** `/lab/app-shell/reports/{compare,calendar,recaps,recaps/<id>,day-time,symbols,risk,wins-losses,psychology}`; `lab/reports-5d-live.test.ts` checks the live path equals the approved lab figures.
- **Reviews:**
  - db-security (no blocker or major; fixed: `period_start` finite and from 2000, the boundary week and month and infinite dates in the checks);
  - server-code (no high; fixed: a recap not due is not-found, `dayScores` and `recapViews` throw rather than truncate, a note when journal marks can't be read, Psychology's dates by min and max);
  - rules (fixed: a rule break's reason decided from the snapshot: a missed hard rule, then a risk above the cap, then a score below the pass mark as graded, so a 4/5 over the cap reads as the cap; the recap's Discipline count leaves discretionary grades out; an archived Mistakes or Setups category is still read; the Calendar's logged days and label are its own month);
  - ui (no blocker; fixed: Compare's line about controls that are gone, its results capped at 1600px, a signed trades difference; the Calendar header shows Filters only; breakeven days dotted in the month grid, as the year legend says; the header's period as plain text; Risk leads with your rules (the hero: trades above your cap) in place of an R-band ranking; the bucket hero's name stays full colour; no repeated count; greyed bars keep a win or loss outline; "(Q120)" out of a tooltip).
  - **Approved by Ikram (30 Nov)** after his staging test on the PR #69 preview (0026 on staging; prod untouched).
  - Not done (minor): the Calendar's hero sits below the year grid (as the approved lab); next month links past today; Reset stays filled while Generate is off; no 2560-wide captures. The ux-reviewer isn't available on this machine.

### 5E — Insights (`phase-5e-insights`; no migration, computed on read)
Fill-based insights only, from feature-parity §10. Each insight is a pure core function with a test, deterministic, and never written by AI. **Its thresholds are proposed at Checkpoint A for Ikram to set**, since TradeZella's are undocumented. Each rule's verdict:

**Trade-level (16):**

| Insight | Phase 5? | Reads |
|---|---|---|
| Exceeded average hold time | Yes | Hold time vs your average |
| Held loser long | Yes | Loser hold time vs average winner hold time |
| Loss streak, short gap | Yes | Time between consecutive losses |
| Scale in | Yes | More than one entry fill |
| Scale out | Yes | More than one exit fill |
| Unusual volume | Yes | Lots vs your average |
| Peak above avg win but closed below | Only with a typed MFE | Hand MFE vs average win |
| Maximise your profit | Only with a typed MFE | Captured vs available (MFE) |
| No drawdown | Only with a typed MAE | MAE at entry |
| Drawdown exceeds profit | Only with a typed MAE | MAE vs net |
| Drawdown vs profit positive | Only with a typed MAE | MAE vs net |
| Green to breakeven | V2 | Price path |
| Green to red | V2 | Price path |
| Red to green | V2 | Price path |
| Most time in drawdown | V2 | Price path |
| Not strong | V2 | Undefined; price path |

**Day-level (15):**

| Insight | Phase 5? | Reads |
|---|---|---|
| Average loss exceeds average win | Yes | Day's trades |
| Deep in drawdown | Yes | Realised day path vs daily stop |
| Flip-flop red | Yes | Realised day path crossing zero |
| Flip-flop green | Yes | Realised day path crossing zero |
| Gave back peak profit | Yes | Realised day peak vs close |
| High conviction | Yes | Size above your average |
| Overconfidence | Yes | Size up after a win |
| Overtrading vs 60-day average | Yes | Trade count vs 60-day average |
| Patience paid off | Yes | Winner hold time vs your average winner's, reached its planned R |
| Perfect day | Yes | Progress Tracker's perfect day |
| Revenge cycle | Yes | Quick re-entry after a loss, larger size |
| Tilt session | Yes | Several losses in a short span |
| Unusual number of trades | Yes | Trade count vs average |
| Left money on table | Only with a typed MFE | MFE |
| Low efficiency | Only with a typed MFE | MFE |

- **Screens:**
  - the owl glyph marks automatic insights (design-direction §6);
  - the trade page's Insights button;
  - insight icons on day cards;
  - Insights as a filter category;
  - a section in recaps;
  - a **weekly edge scan** in the weekly recap: rule cost over the week's graded trades (feature-parity "Added from other journals").
- Lab first (Checkpoint A).

**Done in 5E-i (30 Nov 2026, branch `phase-5e-insights`, stacked on #69; lab only, no migration):**
- **Core `analytics/insights/`:** `INSIGHTS` (11 trade, 15 day; key, label, tone, needs), `INSIGHT_THRESHOLDS`, `baselineFor`, `tradeInsights`, `dayInsights`, `insightsFor`, `insightsOfTrade`, `insightCounts`, `excursionInR`. Core `TradeFilter.insights` and `AnalyticsTrade.insights`.
  - "Your average" reads your closed trades in the 60 days before the trade's close day (that day left out, whatever the filters), and needs 10; with fewer, those insights wait.
  - Days are close days (Q126 applied). Each trade's result uses its own breakeven band; a trade with no R never enters an R rule.
  - The day path books half the commission at entry, half with each exit's lots (Q47) and the swap with the last exit.
- **Labels are Chartemis's own plain words**, not TradeZella's (non-negotiables 5–6, ui-reviewer). The keys keep the feature-parity §10 names.
- **Lab:** the trade header's **Insights** button (the trade's own count; the list shows the trade's, then the day's under its own heading), the day-card owl (leads with "N to watch" in ochre), Insights in the Filters panel, the recap's **Insights** and weekly **Edge scan** (rule cost per missed rule over the week's graded trades, discretionary left out, named by model when a week mixes models; a rule that did better when missed is muted, as on Models and rules), and `/lab/insights`, the catalogue below.
- **Live recaps** already carry the edge scan; their insights are empty until 5E-ii.
- **Fixture month** (`fixtures.md` "Insights"): Closed in parts on 5, 12 and 17 Nov, and 11 perfect days. Nothing else fires: only 18 and 19 Nov have 10 trades of history, and neither trips a comparison.
- **Reviews:**
  - ui-reviewer (no blocker; fixed: TradeZella's insight names replaced, "Insights" on the button with the trade's own count, day cards lead with warnings, catalogue columns and muted zeros, the edge scan's n kept together and greyed under 10, recap counts in days or trades);
  - rules-auditor (oracle confirmed by hand; fixed: Sized up after a win needs the next trade opened after the win closed; a flip-flop day ends on summed net R with its breakeven band, so a breakeven day is neither; MFE meets your average win gross with gross; swap on the day path; a no-R trade stays out of the R path only; edge-scan rows name their model).
  - Not done (minor): a capture of the Filters panel on Insights; recap insight rows don't link to their trades yet (5E-ii, once the live filter takes insights).
- **For 5E-ii (callers' duty):** history must hold closed **live** trades only (no missed, sample or backtest, Q125, Q145); Near your daily stop needs the day's start balance for the selected accounts (Q168).

**Proposed at Checkpoint A (applied until Ikram decides).** `/lab/insights` shows each with a sample sentence:

| Label (key) | Fires when | Tone |
|---|---|---|
| Held longer than usual (`exceeded-average-hold`) | Hold ≥ 2× your average hold | Note |
| Loss held longer than your winners (`held-loser-long`) | A loss held ≥ 1.5× your average winner's hold | Watch |
| Second loss soon after a loss (`loss-streak-short-gap`) | A loss opened ≤ 15 min after the previous loss closed | Watch |
| Added to the position (`scale-in`) / Closed in parts (`scale-out`) | > 1 entry fill / > 1 exit fill | Note |
| Unusual size (`unusual-volume`) | Lots ≥ 1.5× or ≤ 0.5× your average | Note |
| Passed your average win, closed below it (`peak-above-average-win`) | Typed MFE above your average win, closed below it (gross R) | Watch |
| Kept under half the move (`maximise-profit`) | A winner kept < 50% of its typed MFE (gross R) | Note |
| Never went against you (`no-drawdown`) | Typed MAE at entry | Good |
| Went against you more than it made (`drawdown-exceeds-profit`) | A winner's typed MAE in R > its net R | Watch |
| Small dip for the result (`drawdown-vs-profit-positive`) | A winner's typed MAE ≤ 50% of its net R | Good |
| Losses bigger than wins (`average-loss-exceeds-average-win`) | Wins and losses that day, average loss R > average win R | Watch |
| Near your daily stop (`deep-in-drawdown`) | The day's worst realised point ≥ 75% of your daily stop | Watch |
| Result swung, ended down / up (`flip-flop-red` / `-green`) | The result after each exit changed sign ≥ 2 times; the day a loss / win on summed net R (a breakeven day is neither) | Watch / Note |
| Gave back much of the day's peak (`gave-back-peak`) | A realised peak ≥ 1R, then ≥ 50% of it given back | Watch |
| Larger size than usual (`high-conviction`) | The day's average lots ≥ 1.5× your average | Note |
| Sized up after a win (`overconfidence`) | The next trade opened after a win closed, ≥ 25% larger | Watch |
| Many more trades than usual (`overtrading`) | Trades ≥ 2× your average per trading day | Watch |
| Unusual number of trades (`unusual-trade-count`) | ≥ average + 2 SD, or one trade when you average ≥ 3 | Note |
| Held a winner to its planned R (`patience-paid-off`) | A winner held ≥ your average winner's hold that reached its planned R (gross) | Good |
| Perfect day (`perfect-day`) | Progress's perfect day | Good |
| Larger trade soon after a loss (`revenge-cycle`) | A larger trade opened ≤ 15 min after a loss closed | Watch |
| Several losses close together (`tilt-session`) | 3 losses closed within 60 min | Watch |
| Winners kept under half / a third of the move (`left-money-on-table` / `low-efficiency`) | The day's winners with a typed MFE kept < 50% / < 33% of it | Note / Watch |
| History | Closed trades in the 60 days before the day, at least 10 | — |

Questions: Q167–Q170 (handoff).

**Checkpoint A (5E-i) approved by Ikram (1 Dec 2026)** on the PR #70 preview: the labels and thresholds above kept as proposed; Q167 (no insight for a swung day that ends flat), Q169 (both loss insights may fire on one trade) and Q170 (the plain labels) kept as built.

**Done in 5E-ii (1 Dec 2026, branch `phase-5e-ii-insights-live`, stacked on #70; no migration):**
- **Builder** `lib/insights/build.ts` (pure, shared with the lab twin): stored legs as insight fills (every entry and exit leg kept; each exit's gross as the realised drawdown splits it, or by lots when that split can't be made; a trade whose legs don't cover it counts whole), the history = every closed live trade on the selected accounts (the analytics dataset: missed, sample and backtest left out), the balance before each day's first entry summed over the accounts (Q168 applied), Progress's perfect days.
- **Loader** `lib/insights/live.ts`: reads the legs and typed MAE/MFE of the trades on the wanted close days (at most 5,000), your settings, the ledgers and Progress. A failed optional read leaves its insights **undecided** (Near your daily stop, Perfect day), as does a day outside Progress's 13 weeks.
- **Live screens:** the trade page's Insights button (streamed in, after All trades), the day cards' owl, recap Insights (rows link to the period's trades carrying the insight) and the edge scan, and the **Insights filter** (`insight=` in the URL; Compare groups too). Both buttons lead with "N to watch" in ochre when the trade or its day has a warning.
- **The filter:** insights are worked out over the trades the other filters and dates select; averages always read the whole history. Insights that can't be worked out, or an asked insight left undecided, show the page's "couldn't be read" state, never "no matches".
- **Lab twins:** `/lab/app-shell/trade/17-nov`, `/lab/app-shell/trades/day`, the twin recap; `lib/insights/build.test.ts` checks the live path gives the approved lab insights on the fixture month. `/lab/insights` gains a labelled sample of the warning state.
- **Reviews:** server-code (no high; fixed: a failed insights read is never "no matches", undecided insights, Compare over its groups' candidates, a 5,000-trade bound, `Object.hasOwn` on the param), rules (fixed: every leg kept so Added to the position and Closed in parts survive an add after a partial close, Perfect day undecided outside Progress's window, the Calendar's throw caught, full fill times in the twin) and ui (fixed: one warning signal, header order, a placeholder while streaming, recap links, the Insights card's height, the edge scan's count).
- **Not done (minor):** no capture of the Filters panel on Insights or of the live popover open; the MAE/MFE insights are always offered in the filter; the twin day curve still omits partial closes (from 4B-iii-b-2); the Calendar works insights out twice with an insight filter (loaders are cached); "Near your daily stop" says nothing when it's off (mixed currencies, no daily stop).
- **Questions:** Q168 (now also: start of day or first entry), Q171, Q172.
- **5E-ii approved by Ikram (1 Dec 2026)** on PR #71; Q168, Q171 and Q172 kept as built. **5E is built and approved.**

### 5F — Tools and export (`phase-5f-tools`; maybe migration 0027)
- **What-If:**
  - change the target (exits capped at a chosen R, only where prices show it was reached: the best exit at or past it, or a typed MFE; otherwise left as is and counted; new net R = target − the trade's own costs in R) *(reworded 1 Dec to the approved plan: a planned target alone doesn't show the price got there)*;
  - skip a model;
  - add a time cut-off.
  It shows the changed figures against the real ones, never writes to trades, and is labelled hypothetical.
- **Pivot grid (simplified):** rows and columns from the filter categories, one metric per cell, greyed under 10 trades.
- **Custom stats builder:** a condition over the trade sequence (e.g. "trades after 2 consecutive losses") and the report figures for the matching trades. **0027 `custom_stats`** only if saving them is wanted (decided at Checkpoint A).
- **Export PDF:** a print stylesheet for Reports and recaps, using "Your strategy, immortalized." (its one home). Privacy mode stays applied in the export.
- Lab first (Checkpoint A).

---

**Done in 5F-i (1 Dec 2026, branch `phase-5f-tools`, stacked on #71; lab only, no migration):**
- **Core `analytics/tools/`:** `whatIf` (target with price evidence: capped, raised by a typed MFE, at the target already, or unchanged and counted; skip models and discretionary; cut-off), `pivot` (row × column, one metric, counts, totals; a trade counts once per tag), `matchSequence` (five conditions, per account, from results known by the trade's open).
- **Builders** `lib/reports/tools.ts` (shared with 5F-ii), every figure in R, net.
- **Lab:** `/lab/reports/what-if`, `/pivot`, `/custom-stats` under a **Tools ▾** menu, controls in the URL. What-If leads with the hypothetical net R as its hero, the hypothetical column uncoloured and labelled, one cumulative chart with your trades gold and the What-If dashed. Pivot cells carry sign colour and counts, greyed under 10. Custom stats lists the matching trades, linked.
- **Export PDF** (lab; live in 5F-ii): the browser's print. Printing hides the bars, the header's controls and slogan, the nav and the tool controls, writes the period out, and puts "Your strategy, immortalized." at the end (its one home). The view mode stays, so privacy stays masked.
- **Fixture month** (`fixtures.md` "Tools"): target 2R +4.32R; leave out SLQ +10.89R over 6; cut-off 13:00 +7.73R over 9; pivot model × result; after a loss 5, 11, 12, 17, 19 Nov +13.98R.
- **Reviews:** rules-auditor (oracle checked by hand; fixed: custom stats read only results known by each open, so an overlapping trade isn't "after a loss"; What-If decides "reached" on the exit's price, not on money, which converts at each exit's rate on USD/CAD; trades already at the target counted; the cut-off copy) and ui-reviewer (no blocker; fixed: the What-If hero and one shared-axis chart with a dashed hypothetical line, the hypothetical column uncoloured and labelled, empty reasons "— no wins" / "— no losses", pivot sign colour and "—" for empty cells, the condition picker's width and label, commit-on-blur for N, resting link underlines, U+2212 in differences, the printed page's period and a single slogan).
- **Not done (minor):** the view-mode switch stays live on tool tabs that show R only; no 2560 or print captures; Midnight printing isn't forced to Marble; pivot "None" lumps "not used on this model" with "untagged"; a raised trade's pips aren't rescaled (no pips shown).

**Proposed at Checkpoint A (applied until Ikram decides):**

| Item | Proposal |
|---|---|
| What-If target | Changed only with price evidence (the best exit at or past it, or a typed MFE); costs kept; the rest counted, unchanged |
| What-If cut-off | Trades opened at or after the time are left out |
| What-If leaving out a model | A discretionary trade that names the model is left out too (Q173) |
| Pivot | Dimensions: symbol, side, model, session, window, weekday, hour, result, each tag category; metrics: net R, trades, win %, expectancy, PF; one per grid |
| Custom stats | After N losses / N wins (at least N in a row), later the same day as a loss, trade N of the day or later, right after a rule break; per account; only results known by the open |
| Custom stats saving | Not saved: the URL holds them (no 0027) |
| Export | Browser print to PDF, privacy kept, slogan at the end of the printed page |

Questions: Q173–Q176 (handoff).

**Checkpoint A (5F-i) approved by Ikram (1 Dec 2026)** on the PR #72 preview: the proposals kept as built; Q173–Q176 kept as built.

**Done in 5F-ii (1 Dec 2026, branch `phase-5f-ii-tools-live`, stacked on #72; no migration):**
- **Live `/reports/what-if`, `/pivot`, `/custom-stats`** under Tools ▾, on the header's filters and dates and the selected accounts less backtest ones (Q125), through the 5F-i builders; every figure in R.
- **What-If's price evidence** (`lib/reports/tools-live.ts`): the selected trades' entry, stop, typed MAE/MFE and exit legs, read only when a target is set (at most 5,000 trades). A trade's best exit in stop distances decides "reached"; when the prices can't be read, gross R stands in and the page says so.
- **Export PDF** is on the live Reports nav too.
- **Lab twins:** `/lab/app-shell/reports/{what-if,pivot,custom-stats}`; a test shows the live path gives the approved lab figures.
- **Reviews:** server-code (no high; fixed: a builder that throws shows the tool's "couldn't be read" state, never takes the page down; past 5,000 trades the page says prices weren't read for that reason; a finite check on exit prices; "leave out" takes only your own model ids; URL parsing tested).
- **Phase 5 is built** (5A–5F).

## Fixture oracle (every sub-phase)
The fixture month through core must reproduce `docs/design/fixtures.md`:
- net +10.57R, 5 W / 3 BE / 4 L, PF 3.54, expectancy +0.88R;
- Discipline 91, each week's net (+3.78R, +3.03R, +3.76R);
- drawdown −1.15R (5 → 11 Nov), the 12-day daily-drawdown average;
- the models summing to the Derived line;
- mistake cost against the +0.94R clean average over 6 trades.

5B adds the Health values, with each axis's value and score written into `fixtures.md`.

## Verification (each sub-phase)
- `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm e2e`: axe in both themes, keyboard, filters kept in the URL, privacy masking money and size.
- `pnpm screens`, then ui-reviewer and ux-reviewer (when available on this machine), rules-auditor and server-code-reviewer; fix what they find.
- 0026 / 0027: the `supabase/tests` checks on staging, then db-security-auditor, before asking Ikram to apply anything to prod.
- A preview check of each live page against its lab twin on the same fixture numbers.

## Open questions by sub-phase
| Sub-phase | Questions |
|---|---|
| 5B | *(Q30 closed 29 Nov)* |
| 5C | Q7, Q43, Q45, Q77 |
| 5D | Q126; the Wins vs Losses definition and the proposals table (Checkpoint A); Q161, Q162, Q164 (Checkpoint A); Q163 (5D-ii) |
| 5E | *(5E-i Checkpoint A approved 1 Dec: thresholds, labels, Q167, Q169, Q170 as built)*; Q168, Q171, Q172 (5E-ii) |
| 5F | *(5F-i Checkpoint A approved 1 Dec; Q173–Q176 as built)* |
| Any time | Q124, Q127 (ledger choices applied until answered) |
