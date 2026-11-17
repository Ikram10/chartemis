# Design fixture month (use for every /lab screen)

Account: FTMO 100k · Challenge (Evaluation), start 2 Nov 2026, initial $100,000, risk 1% = $1,000 per R. R is after costs.
"Today" for fixtures = Thu 19 Nov 2026, 10:48 UK (London lull; New York opens in 1h 12m).
The R column is the net R of each trade as given (Ikram, 15 Nov 2026): rows are not re-costed, and only the 19 Nov trade carries a cost breakdown. A real full stop with costs is slightly worse than −1R.

| Day | Time | Pair | Dir | Model | Setup | Window | R | Stars | Failed stars | Rule break | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 Nov | 07:22 | USD/CAD | Short | SLQ | slq london sweep asia | 7 - 8am | +1.00 | 5 | – | no | Reviewed |
| 3 Nov | 13:40 | EUR/USD | Short | SLQ | slq ny sweep london | 1 - 2pm | −1.00 | 3 | 2, 4 | yes | Reviewed |
| 5 Nov | 08:31 | EUR/USD | Long | Traditional SMC | london sweep asia | 8 - 9am | +2.00 | 5 | – | no | Reviewed |
| 6 Nov | 12:47 | USD/CAD | Long | Traditional SMC | ny sweep london | 12 - 1pm | +1.50 | 5 | – | no | Reviewed |
| 9 Nov | 08:14 | EUR/USD | Short | SLQ | slq london sweep asia | 8 - 9am | −1.00 | 5 | – | no | Reviewed |
| 11 Nov | 14:22 | EUR/USD | Long | SLQ | slq ny sweep london | 2 - 3pm | +0.02 (BE) | 4 | 5 | no | Reviewed |
| 12 Nov | 07:51 | USD/CAD | Short | Traditional SMC | london sweep asia | 7 - 8am | +2.00 | 4 | 3 | no | Reviewed |
| 13 Nov | 09:05 | EUR/USD | Short | SMC 2.0 | smc 2.0 m5 liquidation | 9 - 10am | +1.00 | 5 | – | no | Reviewed |
| 16 Nov | 12:36 | EUR/USD | Long | SLQ | slq ny sweep london | 12 - 1pm | −1.00 | 4 | 2 (auto-fail: no DXY confirmation) | yes | Reviewed |
| 17 Nov | 13:18 | USD/CAD | Long | Traditional SMC | ny sweep london | 1 - 2pm | +2.00 | 5 | – | no | Reviewed |
| 18 Nov | 08:20 | EUR/USD | Long | SMC 2.0 | smc 2.0 m5 liquidation | 8 - 9am | −1.00 | 5 | – | no | Reviewed |
| 19 Nov | 08:42 | EUR/USD | Short | SLQ | slq london sweep asia | 8 - 9am | +1.95 | – | – | no | Unreviewed |

Derived (check your maths against these): 12 trades · net +7.47R = +$7,470 · 7 W / 1 BE / 4 L · win rate 58% · profit factor 2.86 · avg R +0.62 · avg win +1.64R · avg loss −1.00R · rule breaks 2 (cost −2.00R) · star pass rates I 100%, II 82%, III 91%, IV 91%, V 91% → Discipline score 91 · by model: Traditional SMC +7.50R (4), SLQ −0.03R (6), SMC 2.0 0.00R (2) · weekly: 2–6 Nov +3.50R, 9–13 Nov +2.02R, 16–20 Nov +1.95R · journaled no-trade days: 4 and 10 Nov · journaling streak 13 trading days.

19 Nov trade detail: entry 1.08425, SL 1.08525 (10.0 pips), TP 1.08225, 10.00 lots, closed 09:57, costs −$50, net +$1,950. DXY: Asia low swept, M15 close back inside 08:30.
16 Nov trade detail: entry 1.08310, SL 1.08210, TP 1.08510, 10.00 lots. DXY swept the London high, but the M15 close back inside came at 12:45, after the 12:36 limit.

## Extension for Phase 1C — DRAFT, awaiting Ikram's approval (17 Nov 2026)

Nothing below is used by any screen until it is approved. It is sample data, not rules.

How the numbers were built:

- Risk is 1% = $1,000 per trade: lots = $1,000 ÷ (stop pips × pip value), rounded to 0.01. Pip value per lot is $10 for EUR/USD and $10 ÷ the USD/CAD rate for USD/CAD (risk_management.md §1).
- Commission is $5 per lot round turn, the rate on the two trades already detailed above (12 Oct: $80 on 16 lots; 19 Nov: $50 on 10 lots). Swap is $0 (all intraday).
- Net $ = the row's stated R × $1,000. Gross = net + commission. The exit price follows from the gross.
- Target = the model's minimum reward from the stop (2R for SLQ, 5R for Traditional SMC and SMC 2.0; risk_management.md §2).
- Every row reproduces its stated R through `computeR` in `packages/core` (checked to two decimals).

### Prices, size and money

| Day | Open | Close | Pair | Dir | Entry | Stop | Stop pips | Target | Exit | Lots | Commission | Gross | Net | R | Balance after |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 Nov | 07:22 | 08:41 | USD/CAD | Short | 1.39240 | 1.39340 | 10.0 | 1.39040 | 1.39133 | 13.92 | $69.60 | +$1,069.60 | +$1,000.00 | +1.00 | $101,000.00 |
| 3 Nov | 13:40 | 13:52 | EUR/USD | Short | 1.08660 | 1.08740 | 8.0 | 1.08500 | 1.08735 | 12.50 | $62.50 | −$937.50 | −$1,000.00 | −1.00 | $100,000.00 |
| 5 Nov | 08:31 | 11:06 | EUR/USD | Long | 1.08315 | 1.08215 | 10.0 | 1.08815 | 1.08520 | 10.00 | $50.00 | +$2,050.00 | +$2,000.00 | +2.00 | $102,000.00 |
| 6 Nov | 12:47 | 14:38 | USD/CAD | Long | 1.39010 | 1.38890 | 12.0 | 1.39610 | 1.39197 | 11.58 | $57.90 | +$1,557.90 | +$1,500.00 | +1.50 | $103,500.00 |
| 9 Nov | 08:14 | 08:33 | EUR/USD | Short | 1.08540 | 1.08640 | 10.0 | 1.08340 | 1.08635 | 10.00 | $50.00 | −$950.00 | −$1,000.00 | −1.00 | $102,500.00 |
| 11 Nov | 14:22 | 14:58 | EUR/USD | Long | 1.08120 | 1.07995 | 12.5 | 1.08370 | 1.08127 | 8.00 | $40.00 | +$60.00 | +$20.00 | +0.02 | $102,520.00 |
| 12 Nov | 07:51 | 09:44 | USD/CAD | Short | 1.39385 | 1.39485 | 10.0 | 1.38885 | 1.39178 | 13.94 | $69.70 | +$2,069.70 | +$2,000.00 | +2.00 | $104,520.00 |
| 13 Nov | 09:05 | 09:51 | EUR/USD | Short | 1.08470 | 1.08550 | 8.0 | 1.08070 | 1.08385 | 12.50 | $62.50 | +$1,062.50 | +$1,000.00 | +1.00 | $105,520.00 |
| 16 Nov | 12:36 | 12:59 | EUR/USD | Long | 1.08310 | 1.08210 | 10.0 | 1.08510 | 1.08215 | 10.00 | $50.00 | −$950.00 | −$1,000.00 | −1.00 | $104,520.00 |
| 17 Nov | 13:18 | 15:21 | USD/CAD | Long | 1.38870 | 1.38750 | 12.0 | 1.39470 | 1.39117 | 11.57 | $57.85 | +$2,057.85 | +$2,000.00 | +2.00 | $106,520.00 |
| 18 Nov | 08:20 | 08:36 | EUR/USD | Long | 1.08205 | 1.08125 | 8.0 | 1.08605 | 1.08130 | 12.50 | $62.50 | −$937.50 | −$1,000.00 | −1.00 | $105,520.00 |
| 19 Nov | 08:42 | 09:57 | EUR/USD | Short | 1.08425 | 1.08525 | 10.0 | 1.08225 | 1.08225 | 10.00 | $50.00 | +$2,000.00 | +$1,950.00 | +1.95 | $107,470.00 |

Starting balance $100,000.00; balance after the month $107,470.00 (+$7,470.00, matching the Derived line).

### Tags

Session and Execution Window are derived from the open time and are not listed. Premium/Discount is left blank for SLQ, where the playbook says location is not graded.

| Day | Trend (M15) | Point of Interest | Premium/Discount | News | Mistakes |
|---|---|---|---|---|---|
| 2 Nov | `trending` | `strong` | – | `no news` | – |
| 3 Nov | `trending` | `weak` | – | `no news` | `market chased` |
| 5 Nov | `confirmed reversal` | `strong` | `discount` | `no news` | – |
| 6 Nov | `trending` | `strong` | `discount` | `no news` | – |
| 9 Nov | `trending` | `strong` | – | `no news` | – |
| 11 Nov | `confirmed reversal` | `strong` | – | `no news` | `premature breakeven` |
| 12 Nov | `trending` | `strong` | `premium` | `no news` | `entry can be refined` |
| 13 Nov | `trending` | `strong` | `premium` | `no news` | – |
| 16 Nov | `change of character` | `broad` | – | `no news` | `no dxy confirmation` |
| 17 Nov | `trending` | `strong` | `discount` | `no news` | – |
| 18 Nov | `trending` | `strong` | `discount` | `no news` | – |
| 19 Nov | `trending` | `strong` | – | `no news` | – |

### Things to decide before this is approved

1. **Exits sit half a pip off the stop or target.** Keeping the stated R (your decision of 15 Nov) means net = R × $1,000, so the commission has to come out of the price move: a "full stop" exits 0.5 to 0.75 pip *inside* the stop (3, 9, 16, 18 Nov) and winners exit that much beyond a round multiple. A real stop order cannot fill inside its stop. The alternative is to let costs fall where they really fall: a full stop is then about −1.05R and a 2R exit about +1.95R (as the 19 Nov row already is), and the Derived line becomes: net +6.88R = +$6,876.41 · 7 W / 1 BE / 4 L · win rate 58% · profit factor 2.63 · avg R +0.57 · avg win +1.58R · avg loss −1.06R · weekly +3.26R, +1.83R, +1.79R. Say which you want.
2. **2 Nov: an SLQ trade at +1.00R with 5/5 stars.** The playbook gives SLQ a fixed 2R target with no early exit, so a +1.00R result should fail star V. Either the R, the stars or the model of this row needs to change.
3. **5, 12 and 17 Nov: Traditional SMC at +2.00R with 5/5 stars (12 Nov: 4/5).** These never reached the 5R partial. That fits only if the stop was moved to breakeven after an M5 BOS and then trailed behind M15 structure until it was hit near +2R. If that is the intended story, I will say so in each trade's review; if not, these rows need changing too. The same applies to 6 Nov (+1.50R) and 13 Nov (SMC 2.0, +1.00R).
4. **Tags above are my reading of each row** (for example `premature breakeven` on the 11 Nov breakeven trade that failed star V, `market chased` on 3 Nov which failed star IV). Change any you disagree with. The reasons for failed stars on 3, 11 and 12 Nov are still not written anywhere.
5. **Not drafted, on purpose:** Health score values (the formula's edge cases are open, question 12), and the model of the 12 Oct trade (question 2).

## Data-integrity fixture (real trade, not part of the fixture month)
Used by `/lab/trade/12-oct` and the `packages/core` tests. Source: Ikram's TradeZella, FTMO account. The account is in **USD** (confirmed 16 Nov 2026): 16 lots × $10 per pip per lot = $160 per pip.
12 Oct 2026, EUR/USD long, setup tag `frankfurt sweep reversal`, strategy logged as "Session Liquidity Model", 5★ review, 16 lots, $160 per pip, entry 09:17:05 at 1.12016, exit 09:30:44 at 1.12086 (7.0 pips), commission $80, swap $0, gross $1,120, net $1,040.
Review levels: stop 1.11979 (3.7 pips, about $592 risk), take profit 1.12090. Expected: gross ≈ 1.89R, net ≈ 1.76R, commission ≈ 0.14R.
TradeZella's own fields for this trade are wrong and must be flagged, not copied: stop field = 1.12016 (equals entry, so R shows blank), target field = 1.12118, MFE = 1.1195 (below the exit), Running P&L starting near −$1,000.

Open check for Ikram: in `audit_rubric.md` §4 `frankfurt sweep reversal` is listed under the Traditional SMC setups, but this trade is logged against the Session Liquidity Model (the note says "Model 2"). Confirm which model it was; a setup tag from one model on another model's trade is the `wrong trigger` mistake.
