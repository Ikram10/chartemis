# Design fixture month (use for every /lab screen)

Account: FTMO 100k · Challenge (Evaluation), USD, start 2 Nov 2026, initial $100,000, risk 1% = $1,000 per R. R is after costs.
"Today" for fixtures = Thu 19 Nov 2026, 10:48 UK (London lull; New York opens in 1h 12m).
Start My Day on 19 Nov (Ikram, 18 Nov 2026): plan finished 07:12; trading session open. Stages: Planning done · Trading current · Import, Review, Recap to do.
Start My Day on 19 Nov, continued (Ikram, 18 Nov 2026): trading session started 07:12 (3h 36m at 10:48); the plan note is the Pre-Market Bias Memo template, unfilled. Event calendar, sample events only: Fri 20 Nov 13:30 UK Core PCE Price Index MoM (no new entries 13:15–13:45, cancel pending limits 13:15); Fri 20 Nov 15:00 Prelim UoM Consumer Sentiment (no restriction).
Progress Tracker on 19 Nov at 10:48 (Ikram, 18 Nov 2026): today's score **4 of 4** (4 met of 4 decided, 2 open). Journal by 07:00 met, late (plan first saved 07:12, before the first entry at 08:42; Ikram, 22 Nov 2026, Q72); playbook match met; stop-loss match met; max loss per trade met; max loss per day open until the day ends; Day closed (Reflect, audit P1-3, Ikram 9 Dec 2026) open until the day is closed. The score counts decided rules only (Ikram, 21 Nov 2026, Q65); an open rule is not a miss.
3 Nov's setup is `slq lull sweep london` (NY Variation 2; Ikram, 17 Nov 2026), so its star II reason fits the row.
The R column is net of commission and swap, computed from the prices, size and costs in the table further down (Ikram, 17 Nov 2026: costs fall where they really fall). This replaces the 15 Nov decision to keep the R values as given. A full stop is therefore about −1.05R and a 2R exit about +1.95R.
**Rounding (Ikram, 17 Nov 2026):** every statistic adds up the unrounded R and rounds only the result for display. Win, loss and breakeven (±0.1R) are decided on the unrounded R. The R column shows each trade rounded to 2 decimals.

| Day | Time | Pair | Dir | Model | Setup | Window | R | Stars | Failed stars | Rule break | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 Nov | 07:22 | USD/CAD | Short | SLQ | slq london sweep asia | 7 - 8am | +0.93 | 4 | 5 | no | Reviewed |
| 3 Nov | 13:40 | EUR/USD | Short | SLQ | slq lull sweep london | 1 - 2pm | −1.06 | 3 | 2, 4 | yes | Reviewed |
| 5 Nov | 08:31 | EUR/USD | Long | Traditional SMC | london sweep asia | 8 - 9am | +3.95 | 5 | – | no | Reviewed |
| 6 Nov | 12:47 | USD/CAD | Long | Traditional SMC | ny sweep london | 12 - 1pm | −0.06 (BE) | 5 | – | no | Reviewed |
| 9 Nov | 08:14 | EUR/USD | Short | SLQ | slq london sweep asia | 8 - 9am | −1.05 | 5 | – | no | Reviewed |
| 11 Nov | 14:22 | EUR/USD | Long | SLQ | slq ny sweep london | 2 - 3pm | −0.04 (BE) | 4 | 5 | no | Reviewed |
| 12 Nov | 07:51 | USD/CAD | Short | Traditional SMC | london sweep asia | 7 - 8am | +4.18 | 5 | – | no | Reviewed |
| 13 Nov | 09:05 | EUR/USD | Short | SMC 2.0 | smc 2.0 m5 liquidation | 9 - 10am | −0.06 (BE) | 5 | – | no | Reviewed |
| 16 Nov | 12:36 | EUR/USD | Long | SLQ | slq ny sweep london | 12 - 1pm | −1.05 | 4 | 2 (auto-fail: no DXY confirmation) | yes | Reviewed |
| 17 Nov | 13:18 | USD/CAD | Long | Traditional SMC | ny sweep london | 1 - 2pm | +3.94 | 5 | – | no | Reviewed |
| 18 Nov | 08:20 | EUR/USD | Long | SMC 2.0 | smc 2.0 m5 liquidation | 8 - 9am | −1.06 | 5 | – | no | Reviewed |
| 19 Nov | 08:42 | EUR/USD | Short | SLQ | slq london sweep asia | 8 - 9am | +1.95 | – | – | no | Unreviewed |

Derived (check your maths against these): 12 trades · net +10.57R = +$10,554.45 · balance $110,554.45 · 5 W / 3 BE / 4 L · win rate 42% · profit factor 3.54 (breakeven trades left out, question 7) · avg R +0.88 · avg win +2.99R · avg loss −1.06R · rule breaks 2 (cost −2.11R) · star pass rates I 100%, II 82%, III 100%, IV 91%, V 82% → Discipline score 91 · by model: Traditional SMC +12.01R (4), SLQ −0.32R (6), SMC 2.0 −1.13R (2) · weekly: 2–6 Nov +3.76R, 9–13 Nov +3.03R, 16–20 Nov +3.78R · deepest drawdown −1.15R (from +3.82R after 5 Nov to +2.67R after 11 Nov) · journaled no-trade days: 4 and 10 Nov · journaling streak 13 trading days, which is also the **discipline streak** (13, best 13, the 10-day mark: every journaled weekday 2–18 Nov kept the rules; it replaces the journaling and perfect-day streaks, audit P2-1, Ikram 9 Dec 2026) · 13 perfect days on Progress: the 11 trading days plus the journaled no-trade days 4 and 10 Nov, which Day closed decides (audit P1-3) · 61 of 61 checks met.

19 Nov trade detail: entry 1.08425, SL 1.08525 (10.0 pips), TP 1.08225, 10.00 lots, closed 09:57, costs −$50, net +$1,950. DXY: Asia low swept, M15 close back inside 08:30.
16 Nov trade detail: entry 1.08310, SL 1.08210, TP 1.08510, 10.00 lots. DXY swept the London high, but the M15 close back inside came at 12:45, after the 12:36 limit.

## Prices, size, costs and tags (approved by Ikram, 17 Nov 2026)

Sample data, not rules. The same numbers are built in `apps/web/src/lab/fixtures.ts`. `fixtures.test.ts` checks every row of the table below and the R column above against the code, and recomputes the Derived line.

- **Size:** lots = the lesser of $1,000 and 1% of the balance before the trade, ÷ (stop pips × pip value), rounded **down** to 0.01 (Ikram, 17 Nov 2026; risk_management.md §1, where 1% is a maximum). Risk never exceeds 1%: 5 Nov opens on $99,867.61 and risks $998.00. Pip value per lot is $10 for EUR/USD and $10 ÷ the entry rate for USD/CAD. Trade risk = stop pips × lots × pip value, as `computeR` in `packages/core` does.
- **Costs:** $5 per lot round turn, the rate on the two trades already detailed above (12 Oct: $80 on 16 lots; 19 Nov: $50 on 10 lots). Swap $0 (all intraday).
- **Exits:** a whole number of pips from entry. A stop-out fills at the stop, a breakeven stop at entry. A 5R partial closes half the lots (rounded down), the trailed stop the rest. Gross = Σ pips × lots × pip value; net = gross − commission; R = net ÷ trade risk.
- **Target** = the model's minimum reward from the stop (2R for SLQ, 5R for Traditional SMC and SMC 2.0; risk_management.md §2).
- USD/CAD gross uses the entry-rate pip value; a real cTrader file converts at the exit rate, so these rows will not match an imported file to the cent.

| Day | Open | Close | Pair | Dir | Entry | Stop | Stop pips | Target | Lots | Risk | Exits (price × lots) | Commission | Gross | Net | R | Balance after |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 Nov | 07:22 | 08:41 | USD/CAD | Short | 1.39240 | 1.39340 | 10.0 | 1.39040 | 13.92 | $999.71 | 1.39140 × 13.92 (Manual close, 08:41) | $69.60 | +$999.71 | +$930.11 | +0.93R | $100,930.11 |
| 3 Nov | 13:40 | 13:52 | EUR/USD | Short | 1.08660 | 1.08740 | 8.0 | 1.08500 | 12.50 | $1,000.00 | 1.08740 × 12.50 (Stop, 13:52) | $62.50 | −$1,000.00 | −$1,062.50 | −1.06R | $99,867.61 |
| 5 Nov | 08:31 | 11:06 | EUR/USD | Long | 1.08315 | 1.08215 | 10.0 | 1.08815 | 9.98 | $998.00 | 1.08815 × 4.99 (Partial at 5R, 10:12); 1.08615 × 4.99 (Trailed stop, 11:06) | $49.90 | +$3,992.00 | +$3,942.10 | +3.95R | $103,809.71 |
| 6 Nov | 12:47 | 14:38 | USD/CAD | Long | 1.39010 | 1.38890 | 12.0 | 1.39610 | 11.58 | $999.64 | 1.39010 × 11.58 (Breakeven stop, 14:38) | $57.90 | $0.00 | −$57.90 | −0.06R | $103,751.81 |
| 9 Nov | 08:14 | 08:33 | EUR/USD | Short | 1.08540 | 1.08640 | 10.0 | 1.08340 | 10.00 | $1,000.00 | 1.08640 × 10.00 (Stop, 08:33) | $50.00 | −$1,000.00 | −$1,050.00 | −1.05R | $102,701.81 |
| 11 Nov | 14:22 | 14:58 | EUR/USD | Long | 1.08120 | 1.07995 | 12.5 | 1.08370 | 8.00 | $1,000.00 | 1.08120 × 8.00 (Breakeven stop, 14:58) | $40.00 | $0.00 | −$40.00 | −0.04R | $102,661.81 |
| 12 Nov | 07:51 | 10:20 | USD/CAD | Short | 1.39385 | 1.39485 | 10.0 | 1.38885 | 13.93 | $999.39 | 1.38885 × 6.96 (Partial at 5R, 09:25); 1.39035 × 6.97 (Trailed stop, 10:20) | $69.65 | +$4,246.87 | +$4,177.22 | +4.18R | $106,839.03 |
| 13 Nov | 09:05 | 09:51 | EUR/USD | Short | 1.08470 | 1.08550 | 8.0 | 1.08070 | 12.50 | $1,000.00 | 1.08470 × 12.50 (Breakeven stop, 09:51) | $62.50 | $0.00 | −$62.50 | −0.06R | $106,776.53 |
| 16 Nov | 12:36 | 12:59 | EUR/USD | Long | 1.08310 | 1.08210 | 10.0 | 1.08510 | 10.00 | $1,000.00 | 1.08210 × 10.00 (Stop, 12:59) | $50.00 | −$1,000.00 | −$1,050.00 | −1.05R | $105,726.53 |
| 17 Nov | 13:18 | 15:21 | USD/CAD | Long | 1.38870 | 1.38750 | 12.0 | 1.39470 | 11.57 | $999.78 | 1.39470 × 5.78 (Partial at 5R, 14:40); 1.39230 × 5.79 (Trailed stop, 15:21) | $57.85 | +$3,998.27 | +$3,940.42 | +3.94R | $109,666.95 |
| 18 Nov | 08:20 | 08:36 | EUR/USD | Long | 1.08205 | 1.08125 | 8.0 | 1.08605 | 12.50 | $1,000.00 | 1.08125 × 12.50 (Stop, 08:36) | $62.50 | −$1,000.00 | −$1,062.50 | −1.06R | $108,604.45 |
| 19 Nov | 08:42 | 09:57 | EUR/USD | Short | 1.08425 | 1.08525 | 10.0 | 1.08225 | 10.00 | $1,000.00 | 1.08225 × 10.00 (Target, 09:57) | $50.00 | +$2,000.00 | +$1,950.00 | +1.95R | $110,554.45 |

Starting balance $100,000.00; balance after the month $110,554.45 (+$10,554.45, matching the Derived line).

**Gross pips and duration** (for the pips view mode and the trade-duration chart). Gross pips are the price move from entry, lot-weighted across exits, before costs; they are labelled "gross pips" wherever shown.

| Day | Gross pips | Duration (min) |
|---|---|---|
| 2 Nov | +10.0 | 79 |
| 3 Nov | −8.0 | 12 |
| 5 Nov | +40.0 | 155 |
| 6 Nov | 0.0 | 111 |
| 9 Nov | −10.0 | 19 |
| 11 Nov | 0.0 | 36 |
| 12 Nov | +42.5 | 149 |
| 13 Nov | 0.0 | 46 |
| 16 Nov | −10.0 | 23 |
| 17 Nov | +48.0 | 123 |
| 18 Nov | −8.0 | 16 |
| 19 Nov | +20.0 | 75 |

**SMC exits (approved by Ikram, 18 Nov 2026).** The stop is trailed only **after** the 5R partial; before it, the stop sits at breakeven once an M5 BOS has printed (playbook §6 Breakeven and Exit). The five Traditional SMC and SMC 2.0 trades are redrafted to fit:
- **5, 12 and 17 Nov:** 50% closed at 5R; the other 50% closed on the stop trailed behind a new M15 higher low (longs) or lower high (shorts) formed after the partial (+3R, +3.5R, +3R). The next M15 structural level was not reached first, so the 25% legs never triggered and star V passes. Partial to trailed exit: 54, 55 and 41 minutes.
- **6 and 13 Nov:** M5 BOS after entry, stop to breakeven, stopped at entry before 5R. Breakeven trades at −0.06R.
- **12 Nov is 5/5** (Ikram, 17 Nov): `entry can be refined` is a refinement note, not a star III failure.

### Tags

Session and Execution Window are derived from the open time and are not listed. Per playbook §8 (Ikram, 18 Nov 2026), SLQ trades carry no Trend, Point of Interest or Premium/Discount tags; instead each carries one of `pro trend` / `counter trend` and, when the sweep also took PDH / PDL, `pd swept` (in Setups, next to the setup tag).

| Day | Model | SLQ context | Trend (M15) | Point of Interest | Premium/Discount | News | Mistakes |
|---|---|---|---|---|---|---|---|
| 2 Nov | SLQ | `counter trend` | – | – | – | `no news` | `pre-target exit` |
| 3 Nov | SLQ | `pro trend` | – | – | – | `no news` | `market chased` |
| 5 Nov | Traditional SMC | – | `confirmed reversal` | `strong` | `discount` | `no news` | – |
| 6 Nov | Traditional SMC | – | `trending` | `strong` | `discount` | `no news` | – |
| 9 Nov | SLQ | `counter trend`, `pd swept` | – | – | – | `no news` | – |
| 11 Nov | SLQ | `pro trend` | – | – | – | `no news` | `premature breakeven` |
| 12 Nov | Traditional SMC | – | `trending` | `strong` | `premium` | `no news` | `entry can be refined` |
| 13 Nov | SMC 2.0 | – | `trending` | `strong` | `premium` | `no news` | – |
| 16 Nov | SLQ | `counter trend` | – | – | – | `no news` | `no dxy confirmation` |
| 17 Nov | Traditional SMC | – | `trending` | `strong` | `discount` | `no news` | – |
| 18 Nov | SMC 2.0 | – | `trending` | `strong` | `discount` | `no news` | – |
| 19 Nov | SLQ | `pro trend` | – | – | – | `no news` | – |

**SLQ context (approved by Ikram, 18 Nov 2026).** `pro trend` on 3, 11 and 19 Nov; `counter trend` on 2, 9 and 16 Nov; `pd swept` on 9 Nov only. Sample data: the fixtures do not record the M15 direction itself.

### Failed-star reasons (approved by Ikram, 18 Nov 2026)

Drafted by Claude Code from the audit_rubric.md §1 wording for each model and star, to fit the row and its Mistakes tag. They are sample review text, not rules. The 16 Nov reason above is Ikram's.

| Day | Model | Star | Reason |
|---|---|---|---|
| 2 Nov | SLQ (London, Option 1) | V Management | Closed by hand 10 pips in profit (+1.00R gross, +0.93R net). Option 1 was logged: a fixed 2R target with no early exit. |
| 3 Nov | SLQ (NY V2) | II Liquidity & DXY | NY Variation 2: London's liquidity was taken before New York, but the entry came without M5 manipulation after New York opened. |
| 3 Nov | SLQ (NY V2) | IV Execution & Risk | Entered with a market order instead of a resting limit order. |
| 11 Nov | SLQ (NY) | V Management | Stop moved to breakeven before the 2R target. NY is fixed 2R with no breakeven. |

### Health score (Phase 5B, 29 Nov 2026; closes question 9)

The formula in feature-parity "Health score" (Q9, Q12, Q153) on the fixture month. `apps/web/src/lab/dashboard-figures.test.ts` checks every row. Unrounded sums; values shown rounded.

| Axis | Weight | Value | Score |
|---|---|---|---|
| Win % | 15% | 41.67% (5 of 12) | 69.44 |
| Profit factor | 25% | 3.54 | 100 |
| Avg win / avg loss | 20% | 2.83 | 100 |
| Recovery factor | 10% | 8.92 ($10,554.45 ÷ $1,182.73) | 100 |
| Max drawdown | 20% | −1.14% of peak ($1,182.73), realised fill by fill: from the peak after 5 Nov to 12 Nov's entry fill (half its commission paid) | 98.86 |
| Consistency | 10% | 19.02 (σ of the 12 days' net $ ÷ total) | 80.98 |
| **Health score** | | 12 trades with R | **93.29 → 93** |

Drawdown is realised fill by fill (Ikram, 29 Nov 2026: half the round-turn commission at entry, each exit as it closes). Measured at each trade's close it would be −1.11% ($1,147.90). The Derived line's "deepest drawdown −1.15R" is the R depth of the same fall, counting the trades closed in it.

**Reports and the Dashboard (approved by Ikram at 5C-i Checkpoint A, 30 Nov 2026):** the realised drawdown is fill by fill everywhere, R depth included (each fill its share of the trade's R): max −1.14% ($1,182.73), R depth **−1.18R**, peak after 5 Nov → 12 Nov's entry, 5 episodes (Start → 2 Nov, −0.035%, is 2 Nov's entry commission alone), average drawdown −0.86%, recovery factor 8.92. The Derived line's −1.15R (5 → 11 Nov) stays as the close-only check of core `maxDrawdown`.

### Insights (Phase 5E, 30 Nov 2026; proposed thresholds, for Checkpoint A)
Core `insightsFor` on the month, the month being its own history (`apps/web/src/lab/insights-data.test.ts`):

| Insight | Where |
|---|---|
| Closed in parts (`scale-out`) | 5 Nov, 12 Nov, 17 Nov (the 50% partial at 5R, then the trailed stop) |
| Perfect day | 2, 3, 5, 6, 9, 11, 12, 13, 16, 17, 18 Nov (Progress; 19 Nov is still open) |

Nothing else fires: the comparisons with "your average" need 10 trades in the 60 days before a day, so only 18 and 19 Nov are compared, and neither trips one; the month has no typed MAE/MFE, one trade a day and no losses close together. Weekly recaps: 2–6 Nov counts 4 perfect days and 1 "Closed in parts"; 9–13 Nov the same. Edge scan over 9–13 Nov's 4 graded trades: "No breakeven before target." missed once, +1.01R (outperformed when missed). Over 2–6 Nov (SLQ and Traditional SMC, so each row names its model): SLQ "Limit order." −1.99R, "No early exit." +1.99R (outperformed when missed), "V2: M5 manipulation after the session opens." — none kept.

### Tools (Phase 5F, 1 Dec 2026; for Checkpoint A)
Worked by hand from the rows above (`apps/web/src/lab/reports-tools.test.ts`):

| Tool | Result |
|---|---|
| What-If, target 2R | 5, 12 and 17 Nov capped at 2R gross, each keeping its own costs (+1.95R, +1.93R, +1.94R); 19 Nov closed at 2R already; 8 unchanged (nothing shows 2R was reached; the month has no typed MFE). Net +10.57R → **+4.32R** |
| What-If, leave out SLQ | 6 left out (2, 3, 9, 11, 16, 19 Nov); **+10.89R** over the other 6 |
| What-If, cut-off 13:00 | 3 Nov 13:40, 11 Nov 14:22 and 17 Nov 13:18 left out; **+7.73R** over 9 |
| Pivot, model × result, trades | SLQ 2 W / 1 BE / 3 L · Traditional SMC 3 / 1 / 0 · SMC 2.0 0 / 1 / 1 |
| Custom stats, after 1 loss | 5, 11, 12, 17, 19 Nov (11 Nov's breakeven doesn't break the run): **+13.98R** over 5; 7 others |

## Backtest (Phase 6A, 2 Dec 2026; sample data, for Checkpoint A)
Sample SLQ backtest data on the London/NY FX template's SLQ rules, separate from the fixture month. Built in `apps/web/src/lab/backtest-data.ts`; every figure below is checked in `apps/web/src/lab/backtest-data.test.ts`. R is after costs; breakeven ±0.1R.

**Rule sets (`rule_hash`, Q177, Q184):**
- Version 1: the template's scored rules. 14 of the January trades were graded on it; the last 6 on a **reworded** "No early exit" rule. The rewording keeps the same set (text is not in the hash).
- Version 2: "Limit order" archived, so a new set. The March session is graded on it.

**Sessions:**

| Session | Market range | Studied on | Trades | Rule-following | Discretionary | To grade | Goal |
|---|---|---|---|---|---|---|---|
| SLQ London · Jan 2026 | from 5 Jan | 10–19 Nov | 20 | 20 (version 1) | 0 | 0 | 20 |
| SLQ London · Mar 2026 | from 2 Mar | 23 Nov–1 Dec | 15 | 12 (version 2) | 2 (+0.15R, shown apart, Q186) | 1 | 30 |

**Backtest cohorts:**

| Set | Trades | Net R | W / BE / L | Win % | PF | Expectancy | Deepest fall | Discipline |
|---|---|---|---|---|---|---|---|---|
| Version 1 (rules as of 10 Nov) | 20 | +9.95R | 9 / 2 / 9 | 45% | 2.11 | +0.50R | −2.10R | 97 |
| Version 2 (rules as of 23 Nov, current) | 12 | +5.13R | 5 / 1 / 6 | 41.7% | 1.86 | +0.43R | −2.10R | 95 |

**Live sets:** version 1, 5 trades from 2 Nov, +1.76R; version 2, 12 trades from 16 Nov, +1.04R, 4 / 1 / 7, deepest fall −3.15R, Discipline 86.7 (52 of 60 sections). All live SLQ: 17 trades, +2.80R.

**Live vs Backtest (default: the current set against live on the same rules):**
- Small-sample note (each side under 30 trades). Curves by trade number; at #3 backtest −0.20R, live −0.30R.
- Friction 0.10R per backtest trade (Q178): +3.93R, PF 1.61, deepest fall −2.30R; the line before friction stays +5.13R (dashed).
- Adherence drift (live − backtest), by rule id: `s5.no-early-exit` −25 pts, `s1.window` −16.7, `s2.dxy-confirmed` (hard) −8.3, `s3.entry-fvg-ob` +8.3, the rest 0.
- Earlier set against all live: "Limit order" is marked "no longer in the model" (Q-D), live 4 of 5, backtest 18 of 20, low sample.

**Quick-entry row** (23 Mar 2026 08:20–10:05, long, entry 1.0862, stop 1.0848, target and exit 1.0890; 1% risk on 100,000, $5 per lot):
- 1% = $1,000; 14 pips × $10 = $140 per lot → 7.14 lots (rounded down); commission $35.70.
- Gross 28 pips × $10 × 7.14 = $1,999.20; net $1,963.50; risk $999.60 → **+1.96R**.
- Session London; window `9 - 10am` (8–29 Mar is a DST-mismatch week, audit_rubric §4).

**Where the edge lives (V1.2 P1, 7 Dec 2026; the March session's 12 rule-following trades, checked in `apps/web/src/lab/backtest-stats.test.ts`):** the sample puts every 4th March trade on USD/CAD and every 5th in New York (13:15–15:40), so the Stats sections have more than one bucket; the session's name and default symbol ("SLQ London", EURUSD) are the row's defaults only. No figure above changes.
- Instruments: EUR/USD 9 (+4.28R), USD/CAD 3 (+0.85R). Sessions: London 10 (+6.10R), New York 2 (−0.97R).
- Setups: slq london sweep asia 6 (+7.40R), slq frankfurt sweep asia 4 (−1.30R), slq ny sweep london 2 (−0.97R). Long 8 (+6.43R), Short 4 (−1.30R).
- Exit: at target 4 (+9.50R), at stop 5 (−5.25R), at entry 0, own exit price 3 (+0.88R).
- Instrument × session: EUR/USD × London 7 (+5.25R), EUR/USD × New York 2 (−0.97R), USD/CAD × London 3 (+0.85R); total +5.13R.

**Streaks and likely ranges (V1.2 P2, 7 Dec 2026; rebuilt from #103 on 9 Dec; the March session's 12 rule-following trades, checked in `apps/web/src/lab/backtest-stats.test.ts`):** in replay order the results run W L L W BE L W L W L W L.
- Longest win run **1**, longest loss run **2** (the breakeven neither extends nor breaks a run).
- Win % likely **19–68%**: Wilson at 95%, 5 wins of 12 trades with a result (z = 1.96).
- Expectancy likely **−0.60R to +1.46R**: mean +0.4275R, sample sd 1.6213R, ± t(11) 2.201 × 1.6213 ÷ √12 (Student's t under 31 trades; with 1.96 it would read −0.49R to +1.34R).
- The May session (8 trades with R) shows no range (under 10).

Lab-only session "SLQ London · May 2026" (`may`, 8 trades, 4 on each rule set) shows the Q194 rule-set picker. It is kept out of `BACKTEST_TRADES`, so every figure above is unchanged.

## Data-integrity fixture (real trade, not part of the fixture month)
Used by `/lab/trade/12-oct` and the `packages/core` tests. Source: Ikram's TradeZella, FTMO account. The account is in **USD** (confirmed 16 Nov 2026): 16 lots × $10 per pip per lot = $160 per pip.
12 Oct 2026, EUR/USD long, **Session Liquidity model**, setup `slq frankfurt sweep asia`, `pro trend`, no `pd swept`, `no news`, 5★ review, 16 lots, $160 per pip, entry **07:17:05 UK** at 1.12016, exit **07:30:44 UK** at 1.12086 (7.0 pips), window `7 - 8am`, session `london`, commission $80, swap $0, gross $1,120, net $1,040.
Ikram, 18 Nov 2026 (closes question 2): the trade was SLQ. TradeZella logged the setup as `frankfurt sweep reversal` (a Traditional SMC tag) and showed the times two hours ahead (09:17:05 → 09:30:44); the UK times above derive the `7 - 8am` window the review note gives.
Review levels: stop 1.11979 (3.7 pips, about $592 risk), take profit 1.12090. Expected: gross ≈ 1.89R, net ≈ 1.76R, commission ≈ 0.14R.
TradeZella's own fields for this trade are wrong and must be flagged, not copied: stop field = 1.12016 (equals entry, so R shows blank), target field = 1.12118, MAE = 1.1189, MFE = 1.1195 (below the exit), Running P&L starting near −$1,000.

`/lab/trade/12-oct` shows the stop as imported: rejected, no R, a **No stop** flag, with the review note's stop (1.11979) offered as the level to enter. The MAE / MFE row shows a data-quality flag with two reasons, MFE below the exit and below the entry (Q6), and the note's target (1.12090) is shown as differing from the target field (1.12118). Running P&L uses only the known points (entry ≈ −$80, exit +$1,040).
