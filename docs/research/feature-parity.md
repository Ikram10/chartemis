# Chartemis — Feature Parity Research

14 Nov 2026 · Ikram · Live version: https://claude.ai/artifact/UFyFLc63n3QDL4etTAeJQG

Chartemis aims for full TradeZella feature parity, then adds the playbook-specific layer (rubric stars, automatic fails, sessions, DXY) that no journal has.

- **Relevance tag:** **Core** = needed for EUR/USD and USD/CAD on cTrader · **Later** = useful, not V1 · **N/A** = stocks, options or futures only.
- **Phases:** 1 foundation · 2 accounts · 3 strategy, rubric and taxonomy builders · 4 journal core and imports · 5 analytics · 6 backtest ledger · V2 after launch.
- **Layout:** TradeZella's page structure is copied closely (decision 14 Nov). Logos, icons, illustrations, wording and brand colours stay Chartemis's own.

## What Ikram's TradeZella account shows (read-only, 14 Nov 2026)

| Structure | What TradeZella stores | Ikram's current setup | Chartemis equivalent |
| --- | --- | --- | --- |
| Accounts | Name, type (primary or backtesting), broker, timezone | FTMO (Europe/London) · Backtesting | accounts + account_types (dynamic) |
| Note folders | User folders plus 4 system folders | My notes · Daily Journal · Sessions Recap · Trade Notes · Backtesting Session Notes | notes with a kind: day, recap, trade, backtest, free |
| Tag categories | Title, slug, colour, default flag | Trend, Setups, Execution Window, News, Point of Interest, Premium/Discount, Session, Mistakes (8 categories, 38 tags) | tag_categories + tags, versioned with the strategy |
| Strategies | Title, description, rule groups, rules, counts of normal, missed and sample trades | M15 Intraday Bias Model · Session Liquidity Model | strategies + strategy_versions + models |
| Strategy rules | Grouped; each rule has a category: always, winner, loser or break_even | e.g. "Close half the position at 5R" (winner) | rubric_criteria + rules with an outcome scope |
| Progress Tracker | Daily rules in 3 stages (prepare, trade, reflect), format (time, percent, fraction, currency), limit, on/off | Journal by 07:00 · playbook match · stop-loss match · max loss per trade and per day | daily checklist rules per account |

Behaviours to copy exactly: rule outcome scope; missed and sample trades kept out of performance; automatic insights at trade and day level; Progress Tracker points, follow rate, current and best streak, perfect days.

## TradeZella feature catalogue

### 1. Dashboard
| Feature | What it does | Tag | Phase |
| --- | --- | --- | --- |
| Widget templates | Saved layouts; add, remove, resize widgets | Core | V2 (fixed layout in 5) |
| Upper stat widgets | Net P&L, Account balance & P&L, Trade win %, Profit factor, Day win %, Avg win/loss trade, Trade expectancy, Current day streak, Current trade streak, Current streak, Max drawdown ($, %, date), Average drawdown | Core | 5 |
| Health score (Zella Score equivalent) | 0–100 radar from 6 weighted metrics | Core | 5 |
| Chart widgets | Daily net cumulative P&L, Net daily P&L, Daily & cumulative, Account balance, Drawdown, Win %/avg win/avg loss through the day, trade time and duration scatter | Core | 5 |
| Calendars | Calendar, mini, advanced with weekly P&L, yearly; note icon on journaled days; month/year jump | Core | 4 |
| Recent trades & open positions | Latest closed trades and live positions | Core | 4 |
| Challenge widget | Progress toward a prop target | Core | 2 |
| Progress Tracker widget | Today's score and heat map | Core | 4 |
| Report widget | Any 3 metrics with trends | Later | 5 |
| View modes | $, %, R, pips, privacy (R default) | Core | 5 |
| Multi-account | One, several or all accounts | Core | 2 |

### 2. Daily rhythm
| Feature | What it does | Tag | Phase |
| --- | --- | --- | --- |
| Today (was Start My Day; 3R-iv, 26 Nov) | Prepare (memo, Today card, event calendar) → Grade (the queue) → Close; Close day locks the day | Core | 4 |
| Progress Tracker rules | Predefined + manual rules, grouped Prepare / Trade / Reflect | Core | 4 |
| Scoring and streaks | Points per day, follow rate, current/best streak, perfect days, heat map | Core | 4 |
| Lifestyle rules | Non-trading habits | Later | V2 |

### 3. Day view (daily journal)
Day list (expand to trades, stats, note; quick icons for mood, insights, replay, note) · daily stats (net, gross, commissions, trades, win rate, profit factor, volume) · intraday cumulative P&L line · mood check-in · future-day notes · log missed days. **Core, Phase 4.**

### 4. Trade view (trade log)
Table with search, sort, filter, configurable columns, bulk actions · reviewed flag · trade sharing (Later, V2). **Core, Phase 4.**

### 5. Trade page
| Feature | What it does | Tag | Phase |
| --- | --- | --- | --- |
| Day sidebar | Other trades that day + day's P&L, count, win rate, profit factor | Core | 4 |
| Stats panel | Customisable: net/gross P&L, ROI, side, size, commissions, fees, swap, avg entry/exit, hold time | Core | 4 |
| Risk section | PT and SL (multiple partials) → initial target, trade risk, planned R, realized R | Core | 4 |
| Strategy checklist | Tick rules followed; rules filtered by outcome | Core | 3–4 |
| Executions | Every fill, editable, costs per fill | Core | 4 |
| Tags and rating | Tags by category; 1–5 rating (Chartemis: rubric stars) | Core | 4 |
| MAE / MFE, efficiency scale | Worst/best price during the trade; captured vs available | Core | 4 hand-entered (decided 26 Nov: no price data in Phase 4); computed from prices in V2 (29 Nov: no price data in Phase 5) |
| Running P&L, chart | P&L path; chart with execution arrows | Core | 4 from fills only (running P&L points at entry and each exit); price path and chart in V2 |
| Notes, attachments | Trade note or day journal with templates; screenshots | Core | 4 |
| Insights button | Trade-level insights | Core | 5 |

### 6. Notebook
System folders + custom folders · templates (default per folder, apply from trade page) · note tags (Later) · rich text with slash commands, images, export, recover deleted. **Core, Phase 4.**

### 7. Strategies
Builder with rule groups · outcome-scoped rules · per-rule stats (follow rate, P&L, PF, win rate) · missed trades (trade type, excluded from reports by default) · sample trades (Later) · strategy stats · sharing/templates (V2). **Phases 3–5.**

### 8. Reports
Overview (40+ stats, gross/net switch; on Performance since 25 Dec 2026) · Day & Time (weekday, month, week, year, hour, 30/15/5-min buckets, duration) · Symbols · Risk (R buckets, position size, volume) · Strategies · Tags (auto per category; best, worst, most-used, highest win rate) · Wins vs Losses · Compare (any two filtered sets) · Calendar · Trade Insights · Recaps (weekly Mondays with 4+ trades, monthly) · Options (N/A). **Core, Phase 5.**

### 9. Filters
Global: date range, accounts, General (instrument, intraday/multiday, open/closed, reviewed, side, symbol, status, rating, entry/exit price, R, size, volume, exclusions), Tags, Day & Time, Strategy, Insights. **Basic in 4, full in 5.**

### 10. Insights
Trade-level (16): drawdown exceeds profit, drawdown vs profit positive, exceeded average hold time, peak above avg win but closed below, green to breakeven, green to red, held loser long, loss streak short gap, maximise your profit, most time in drawdown, no drawdown, not strong, red to green, scale in, scale out, unusual volume.
Day-level (15): average loss exceeds average win, deep in drawdown, flip-flop red, flip-flop green, high conviction, left money on table, low efficiency, gave back peak profit, overconfidence, overtrading vs 60-day average, patience paid off, perfect day, revenge cycle, tilt session, unusual number of trades.
**Phase 5** for fill-based ones (and those reading a hand-entered MAE/MFE, where recorded); price-path ones are **V2** (no price data in Phase 5, Ikram 29 Nov 2026). The per-rule list is in `docs/phases/phase-5.md` 5E. **Built in 5E-i (30 Nov 2026):** 11 trade and 15 day insights in core `analytics/insights/`, with Chartemis's own plain labels (the names above are TradeZella's and stay only as keys) and thresholds proposed at Checkpoint A (phase-5.md "Proposed at Checkpoint A").

### 11. Imports and accounts
cTrader CSV (4) · broker auto-sync (V2) · manual entry (4) · commissions, fees, swap, multi-currency (4) · breakeven threshold (2) · prop fees, resets, payouts by hand (2).

### 12. Replay and backtesting
Trade/Day replay, scenarios (V2) · automated backtesting (N/A) · backtest ledger with manual backtesting (6: quick entry and grading for bar replay, CSV import into a session; `docs/phases/phase-6.md`).

### 13. AI — V2. ### 14. Social (mentor spaces, groups) — V2.

## Metric definitions

- **Process vs outcome (Ikram, 11 Dec 2026; replaces the 10 Dec letter grades in the UI):** a graded trade is judged on whether it **kept its rules**, and its result is read beside that, never blended in. The mark is the rules kept as graded, "passed/total" (sections, or rules on a model with no graded sections), with ✕ on a rule break and the saved A+ laurel. The result is worked out on read (core `processOutcome`, `keptRules`, `processTally`) from the stored grade class and the trade's result on its own breakeven band: **Earned win** (kept, won), **Good loss** (kept, lost), **Lucky win** (broke a rule, won: profit the rules didn't earn), **Earned loss** (broke, lost), and "Kept rules, breakeven" / "Broke rules, breakeven" within the band. A discretionary trade is graded but has no result (shown apart, Q140); an ungraded trade or one with no R has none. No migration; no saved grade changes (non-negotiable 3). Internally the stored grade class is still core `letterGrade` (✕ = a rule break: a hard rule missed, below the pass mark, or risk over the cap; A+ = the saved A+, withheld by Q80 on no usable R). **% within the rules** = trades that kept their rules ÷ graded trades with a result. The Dashboard Scores card shows it with the 2×2 and each cell's net R; a **Process vs outcome** filter (`outcome=`); **Reports → Process vs outcome** (path `/reports/grades`) has one bucket per result (the breakevens only when present), then "Discretionary", "Graded, no R" and "Not graded"; backtest Stats has the same section over rule-following trades; Compare's side by side has **Within the rules** and **Lucky wins** as % of each side's graded trades. Discipline is unchanged.
R after commission and swap; breakeven = ±0.1R; closed trades on close day.

- Planned R = initial target ÷ trade risk · Realized R = net P&L ÷ trade risk
- Win % = wins ÷ total × 100 · Profit factor = gross profit ÷ |gross loss|, in net R; breakeven trades (±0.1R) count in neither (Ikram, 30 Nov 2026, Q7: 3.54 on the fixture month)
- **Expectancy** = sum(net R) ÷ closed trades, breakevens and all commissions, fees and swap included (Ikram, 23 Nov 2026, Q74; replaces (win rate × avg win) − (loss rate × avg loss)). A No stop trade has no R and is left out, never counted as 0R; the figure shows how many trades it uses. It is coloured by its sign as displayed, because the ±0.1R breakeven band applies to trades and days, not to an average (Q76); under 10 trades it is greyed as usual.
- ~~Max drawdown % = largest peak-to-trough drop ÷ peak cumulative P&L before the drop × 100~~ (superseded on 19 Nov 2026 by the realised drawdown below, which the Health score now uses too) · ~~Recovery factor = net profit ÷ max drawdown~~ (superseded: see below)
- Consistency = σ(profits) ÷ total profit, profits = each trading day's net money. *(Q153, Ikram 29 Nov 2026: the axis scores 0 when the period is net losing or flat, has fewer than two profitable days, or its best day is at least the period's net; replaces "0 if average profit < 0", which scored a losing period 100.)*
- **Discipline score** (Ikram, 27 Nov 2026, Q139): pooled over the graded trades, sections passed ÷ sections decided, in %. A section no rule applied to, or one left open, is left out. With every section decided on every trade it equals the mean of the section pass rates (fixture month 91). Discretionary trades are left out (Q140, Q101).
- **A+** (Q141): also needs the risk checked against a cap (a cap in force and the risk % known).
- **Rule cost** (3R, approved by Ikram 25 Nov 2026 at the 3R-i-b checkpoint): per rule of a model, over the trades graded against it, (average net R when the rule was missed − average net R when it was kept) × the number of misses. The baseline is the rule's own kept trades (ux-review L3), not the clean-trade baseline of mistake cost. Each trade counts as it was graded (its snapshot), so model edits never change it. Shown with n and greyed under 10 trades. Decided on the rounded value: a negative figure is a cost; a positive one reads "Outperformed when missed (n = X). Execution is graded separately from outcome." (the Q44 wording); level (as shown) reads "Same as when kept (n = X)" (Q77, Ikram 30 Nov 2026).

Added by Ikram, 19 Nov 2026 (handoff Q44, Q46–Q50):
- **Breakeven day:** the day's summed net R is within ±0.1R (the same `isBreakeven`, boundary included). A day with no trades stays blank.
- **Streaks:** a breakeven trade neither extends nor breaks a run of wins or losses. The same holds for days: a breakeven day (summed net R within ±0.1R) neither extends nor breaks a day streak, and a day with no trades is skipped, so it neither breaks nor extends one (19 Nov 2026).
- **Drawdown, all on the realised balance and labelled "realised":**
  - drawdown = (peak equity − current) ÷ peak;
  - max drawdown = the deepest;
  - average drawdown = the mean of each episode's max depth (an episode runs from a new peak to the next new peak);
  - daily drawdown = the worst cumulative realised net P&L during the day ÷ the day's starting balance (≤ 0), shown against the −2% daily stop.
  - **average daily drawdown** = the mean over all trading days (days with at least one closed trade), winning days included. It is labelled "avg over N trading days" and shown beside the worst day (max daily drawdown) (19 Nov 2026).
  - **Health score** uses this realised drawdown, fill by fill from the balance before the period's first trade ("Settled at 5B" below): its max drawdown % is (peak − current) ÷ peak equity, and **recovery factor = net profit $ ÷ max drawdown $**. ~~The Health score itself stays a labelled placeholder composite until Ikram defines its axes and weights (19 Nov 2026).~~ Superseded 29 Nov 2026: the formula below is adopted with its fixes (Q9, Q12).
  - **Realised:** P&L is realised only at exit fills, and a partial exit realises only its closed lots. Half the round-turn commission is realised at the entry and half with each exit's share of the lots, as cTrader charges it (19 Nov 2026).
  - **Episodes:** only peak-to-peak stretches with a fall count. An episode not yet recovered counts with its depth so far (19 Nov 2026).
- **Mistake cost baseline** (Q154, 29 Nov 2026): the clean trades are graded trades with no Mistakes tag, no rule break and no hard rule missed. Mistake-free discretionary trades count (but not one that missed a hard rule, Ikram 29 Nov 2026), unless the Discretionary filter leaves them out (the filter runs first).
- **Mistake rows** are shown as they are, with no reordering and no good-colouring. A mistake whose trades beat the clean trades carries the neutral note "Outperformed clean trades (n = X). Execution is graded separately from outcome." and is greyed under the sample threshold. The "Smallest cost" card picks only among real costs (below zero); outperformers stay in the table and charts with their note (19 Nov 2026). A mistake exactly level with the clean average reads "Same as clean trades (n = X). Execution is graded separately from outcome." (Ikram, 30 Nov 2026, Q77); a rule exactly level reads "Same as when kept (n = X)". Mistakes tags are only saved by grading, so mistake rows are graded trades (Q43).
- **Privacy mode** hides money and size: $ amounts, % of balance, lots, commission, swap and balance, replaced before they reach the page. R and pips stay visible (confirmed 19 Nov 2026).
- **Sharpe and Sortino** are not in V1.
- **Recaps** (19 Nov 2026):
  - They are computed from the trades.
  - A monthly recap comes once the month ends. The week has one page, the Weekly review, which holds the week's results by model and setup, its insights and the change from the week before (design plan step 6, Ikram 25 Dec 2026; the weekly recap page is gone, and its old links open the review). There is no First Import Analysis in V1.
  - A mistake is **recurring** when it is seen on 2 or more trades in the period.
  - **Fix this first** is the period's costliest mistake, measured against that period's reviewed trades with no mistake and no rule break (Q154, 29 Nov 2026: mistake-free discretionary trades count, unless the Discretionary filter leaves them out). It is shown greyed with its sample sizes ("n = X mistake trades, baseline n = Y clean trades"). With no clean reviewed trades it says the cost can't be measured.
- **Compare** (19 Nov 2026):
  - A group is not an account, so its drawdown is the deepest fall of the group's own cumulative net R, peak to trough, with no balance or %.
  - The "Trade P&L" filter is a result picker (win / breakeven / loss on net R, ±0.1R).

Added by Ikram, 26 Nov 2026 (Phase 4A, core `stats/`):
- **A trade with no R** (No stop, or a pip value in another currency than the account's, Q115):
  - it counts in the trade count and in every money figure ($ net and gross, commission, swap, volume, $ drawdown);
  - it is left out of every R figure and every result-based figure: W/BE/L, win rate (÷ trades with a result), profit factor, average win and loss, expectancy, streaks, the R depth of a drawdown and the day's result;
  - a day whose trades all lack R has no result, and day streaks skip it;
  - a figure that leaves trades out says how many it used ("of N with R").
Added by Ikram, 26–27 Nov 2026 (Phase 4B-iii-a, core `accounts/ledger.ts`):
- **Account balance and peak (Q81, Q86):** balance = base balance + net of closed live trades − payouts. A reset restarts at the base balance (Q124, Ikram 9 Dec 2026); trades before it stay in the journal but leave the balance, peak, day start and trading days. Fees never change the balance. A payout lowers the peak by the same amount, so it never reads as a drawdown. A transaction counts at the start of its date in your zone; on one date a payout counts before a reset (Q127, confirmed 9 Dec 2026). Trading days (the challenge's minimum days) are counted on the firm day a trade **opened**, as FTMO counts (Q126, Ikram 9 Dec 2026); a trade counts once it has closed, and one opened before a reset and closed after it counts on its close day. In Phase 4 equity is the realised balance (no prices).
- **Swap (Q122):** Add trade takes a signed swap per fill (a charge positive, a credit negative); net = gross − commission − fees − swap.

- **Excursion check (Q6):** price traded at both entry and exit, so for a long MFE ≥ max(entry, exit) and MAE ≤ min(entry, exit) (reversed for shorts). Anything else is a data-quality flag. Checked against every fill: MFE at or beyond the most favourable fill, MAE at or beyond the most adverse (Q129, 27 Nov 2026). A typed value that fails can't be saved (Q128). Running P&L starts at minus the full commission and fees, while the realised drawdown path keeps half at entry (Q130). This widens design-direction §3, which checked only MFE against exit and MAE against entry.

Overview stat list: total, avg daily, avg winning-day and losing-day P&L; avg win, avg loss, avg trade P&L; largest profit, loss, profitable day, losing day; counts of trades, wins, losses, BE, open; max consecutive wins, losses, winning days, losing days; total commissions, fees, swap; avg hold time (all, winners, losers, scratch = breakeven ±0.1R, Q45, 30 Nov 2026); trading days, winning/losing/BE days, logged days; avg planned and realized R; expectancy; Sharpe and Sortino (not in V1, Ikram 19 Nov 2026); long and short win rate; avg and max daily drawdown.

### Health score (Zella Score formula, linear interpolation inside bands)
**Adopted by Ikram on 29 Nov 2026 (Q9, Q12), with these fixes:**
- max drawdown % and the consistency value are clamped to 0–100 before scoring;
- below 1.8, profit factor and avg win / avg loss score linearly from 0 at 1.0 to 50 at 1.8 (in place of a flat 20), and 0 at 1.0 or below;
- greyed under 10 trades with R.

**Settled at 5B (Ikram, 29 Nov 2026):**
- an axis with no data (no losses, so no profit factor or avg win / avg loss; mixed currencies, so no money axes, Q93) shows "—" and is left out of the weighted mean, never scored 0; the radar leaves it out of the shape;
- the recovery-factor bands stay as written, 3.49 (89) → 3.5 (100) included; a period with a profit and **no fall at all** scores recovery factor 100 (a loss with no fall has no ratio);
- max drawdown and recovery factor use the realised drawdown **fill by fill** (half the commission at entry, each exit as it closes; "Drawdown" above), from the balance just before the period's first trade, not the base balance;
- consistency's σ is the population σ over the trading days; profit factor is on net R with breakevens left out (as `reportStats`; Q7 closed 30 Nov 2026);
- each band is interpolated over its whole span ([2.4, 2.6) for 90–99), so 2.59 scores 98.55.

**On the live Dashboard (5B-ii, 29 Nov 2026):**
- the balance line is the ledger's balance after each close, so payouts and resets inside the period show as they happened (Q81); a payout lowers the peak alike, so it is never a drawdown (Q86);
- a reset inside the period restarts the drawdown and Health's drawdown and recovery axes from the ledger's balance then, and the page says so;
- fills are booked in time order across overlapping trades; a stored trade's per-exit gross is its gross split by price move × lots (exact with one exit), and partial closes that offset each other count the trade whole at its close;
- the drawdown chart is drawn at each trade's close; its "Max" is the fill-by-fill figure (both labelled);
- with a filter other than dates (symbol, model, tag…) the balance line isn't drawn (the trades aren't the account's whole history); drawdown % and Health read "on these trades" from the same opening balance (to confirm with Ikram).

**% view (Q30, Ikram 29 Nov 2026):** period figures (KPIs, cumulative, daily bars, calendar) are net ÷ the base balance; the balance line in % is the balance ÷ its opening balance; the drawdown chart in % is (balance − peak) ÷ peak. The Trade page's Net ROI stays net ÷ the balance before the trade, labelled so.

Backtest accounts are left out of the Dashboard and Reports (Q125, 29 Nov 2026).

| Metric | Weight | Scoring |
| --- | --- | --- |
| Profit factor | 25% | 2.6+ = 100 · 2.4–2.59 = 90–99 · 2.2–2.39 = 80–89 · 2.0–2.19 = 70–79 · 1.9–1.99 = 60–69 · 1.8–1.89 = 50–59 · 1.0–1.79 = 0–49, linear (29 Nov; was <1.8 = 20) · ≤1.0 = 0 |
| Avg win / avg loss | 20% | Same bands (with the 29 Nov fix below 1.8) |
| Max drawdown | 20% | 100 − max drawdown % |
| Win % | 15% | (win % ÷ 60) × 100, capped at 100 |
| Recovery factor | 10% | 3.5+ = 100 (and a profit with no fall) · 3.0–3.49 = 70–89 · 2.5–2.99 = 60–69 · 2.0–2.49 = 50–59 · 1.5–1.99 = 30–49 · 1.0–1.49 = 1–29 · <1.0 = 0 |
| Consistency | 10% | 100 − consistency value |

### Backtest (Phase 6, Ikram 1 Dec 2026; `docs/phases/phase-6.md`)
- **Separation:** backtest trades are trades on a backtest account. They never enter a live figure, and live trades never enter a backtest figure (one dataset scope each).
- **Dates:** `opened_at` / `closed_at` are the replayed market times; the study date and the tested range sit on the backtest session.
- **`rule_hash`:** a hash of the parts of a graded trade's snapshot that can change a score or verdict (Q184): model id, pass mark, each graded section and each ungraded group holding a scored rule (id, graded flag), and each scored rule's (Check, Hard rule) id, kind and applies-to. Info rules, Mistakes tags, rule text (Q177) and order are not in it, so a rewording keeps the cohort (Q-D). Computed on read.
- **Cohort:** graded trades on one model with one `rule_hash`.
- **Active rule set (Q193):** the `rule_hash` of the model's present rules (core `presentRuleHash`); the `/backtest` hero and the Compare default. With nothing graded on it, the hero shows no figures and says so.
- **Compare:** URL `?model=&cohort=&live=same|all|<hash>&friction=`; backtest side = present rules, else the newest set; live side = the same set (Q180); a set is named "Present rules" or "Rules as of <first backtest grade>"; friction 0–1R per trade.
- **Sequence curve:** cumulative net R by trade number #1…#N, ordered `opened_at, closed_at, id`; drawdown = the fall from the curve's highest point, starting at 0. A trade with no R is left out and counted.
- **Friction:** R per trade (Q178), subtracted from each backtest trade with R on Compare only; never stored.
- **Adherence drift:** per rule, follow rate (met ÷ decided) live − backtest, in points, with n on each side; greyed under 10 decided trades on either side.
- **Quick-entry sizing:** size = balance × risk % ÷ (stop pips × pip value per unit), rounded down to the instrument's size step (0.01 lot, 1 contract…), never below its smallest size (V1.2 P0-2). With no balance (or a zero one) a notional 10,000; with no risk %, 1 unit (or the smallest size when larger).
- **Quick-entry costs (V1.2 P0-3):** the session's cost per unit × size when the session sets one; else the instrument's own: commission per unit × size + % of notional × (entry + exit notional), notional = price × size × (pip value ÷ pip size), and a fee per trade. R stays after costs.
- **Session rates (V1.2 P0-4):** a pip value (and the instrument's costs) in another currency than the account's uses the session's fixed rate for that currency; with none there is no size and no R (Q115). Rates lock once the session has trades or imports. Live trades never convert.
- **Firm rules** don't apply to backtest accounts (Q182).
- **Grading a backtest trade (Q183, Ikram 2 Dec 2026):** the risk cap is checked on the balance the trade was sized on (the ledger, else the notional 10,000); the −5% drawdown cut doesn't apply on backtest accounts.
- **Sessions:** every new backtest trade belongs to a session (Q181), and its model is the session's.
- **Longest win and loss run (V1.2 P2, proposed 7 Dec 2026, rebuilt from #103 on 9 Dec; for Ikram's approval):** over a session's or rule set's rule-following trades with R, in replay order; a breakeven neither extends nor breaks a run (Q46, Q51), and a trade with no R is skipped.
- **Likely range (V1.2 P2, proposed 7 Dec 2026, rebuilt from #103 on 9 Dec; for Ikram's approval):** a 95% range shown under Win % and Expectancy on backtest Stats, only from 10 trades with R. Win %: the Wilson interval on wins ÷ trades with a result (W + BE + L), z = 1.96. Expectancy: mean net R ± t × sample standard deviation ÷ √n over trades with R, with t the two-sided 95% Student's t at n − 1 degrees of freedom up to 30 trades and 1.96 from 31 (rules-auditor, 7 Dec 2026: 1.96 drew a 10–12-trade range 12–15% too narrow). Plain meaning: "If you kept trading these rules, the true figure is likely in this range." Core `wilsonRange`, `meanRange`.
- **Gap range on Compare (audit P1-4, proposed 10 Dec 2026; for Ikram's approval):** the likely range of live − backtest expectancy: the difference of the two means ± t × √(s²live ÷ nlive + s²backtest ÷ nbacktest) (Welch's standard error), t the two-sided 95% Student's t at the smaller side's n − 1 degrees of freedom (wider than Welch–Satterthwaite, so on the safe side), 1.96 from 31. Over trades with R only, the backtest side after friction (Q178), shown from 10 trades with R a side. The verdict reads from where the range sits: across 0 "could still be noise"; wholly below or above 0 "live likely trails / beats the backtest", adding "though from fewer than 30 trades a side" under 30. Core `meanDiffRange`.
- **Sample milestones (audit P2-3, 10 Dec 2026):** a backtest session's strip names 30, 50 and 100 rule-following graded trades with an R ("30 trades: enough to compare with live", "50 trades: a fair read of these rules", "100 trades: solid evidence for these rules"), links Compare, and passes one brass sweep the first time a browser sees each.
- **Usual stop check (V1.2 P2, proposed 7 Dec 2026, rebuilt from #103 on 9 Dec; for Ikram's approval):** on the backtest workbench, once a pair has 5 or more earlier stops in the session, a stop more than 3× or under ⅓ of their median distance makes Save ask once ("Stop is 3.3× your usual 6 pips on EUR/USD"), as the 1–5% typo checks do. It never blocks Save. The 5% rule stays the floor while the usual stop is inside 5% of entry. The session's default pair is matched to your instruments loosely (`EURUSD`, `eur/usd`, `EURUSD.raw`).

## Added from other journals
| Feature | From | Phase |
| --- | --- | --- |
| Pre-session mood, sleep, confidence (1–10) + per-trade emotion tag | Edgewonk | 4 field, 5 report |
| Custom statistics builder ("trades after 2 consecutive losses") | Edgewonk | 5 |
| Weekly edge scan (cost of not following rules) in the Weekly review's Rules missed | Edgewonk | 5 |
| What-If simulator (change target, skip model, time cut-off) | TraderSync / Edgewonk | 5 |
| Risk-rule adherence reporting | TraderSync | 2 rules, 5 report |
| Pivot grid (simplified) | TradesViz | 5 |
| Trade and day plans as queryable data | TradesViz | 4 |
| Rolling exit / exit analysis | TraderSync / TradesViz / Tradervue | V2 |
| Mentor read-only access, shared trades | Tradervue | V2 |

## Accepted decisions (14 Nov 2026)
1. Price data: research an M1 source for EUR/USD, USD/CAD, DXY before the Phase 4 spec; add in Phase 4 if reliable and cheap, else V2. *(Decided 26 Nov: none in Phase 4; see `docs/research/price-and-calendar-sources.md`.)*
2. Health score: copy the formula as "Health score" next to the Discipline score.
3. Merge Start My Day with the Today ritual.
4. Missed trades: a trade type, excluded from reports by default with a toggle.
5. Dashboard: fixed layout in Phase 5; widget templates in V2.
6. Psychology: pre-session 1–10 scores + one emotion tag per trade.
7. View modes: $, %, R, pips, privacy; R default.
8. Imports: cTrader CSV only in V1. No TradeZella history import at all: Chartemis starts with fresh data (Ikram, 21 Nov 2026; supersedes "TradeZella history import in V2").
