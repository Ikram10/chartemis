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

## Data-integrity fixture (real trade, not part of the fixture month)
Used by `/lab/trade/12-oct` and the `packages/core` tests. Source: Ikram's TradeZella, FTMO account. The account is in **USD** (confirmed 16 Nov 2026): 16 lots × $10 per pip per lot = $160 per pip.
12 Oct 2026, EUR/USD long, setup tag `frankfurt sweep reversal`, strategy logged as "Session Liquidity Model", 5★ review, 16 lots, $160 per pip, entry 09:17:05 at 1.12016, exit 09:30:44 at 1.12086 (7.0 pips), commission $80, swap $0, gross $1,120, net $1,040.
Review levels: stop 1.11979 (3.7 pips, about $592 risk), take profit 1.12090. Expected: gross ≈ 1.89R, net ≈ 1.76R, commission ≈ 0.14R.
TradeZella's own fields for this trade are wrong and must be flagged, not copied: stop field = 1.12016 (equals entry, so R shows blank), target field = 1.12118, MFE = 1.1195 (below the exit), Running P&L starting near −$1,000.

Open check for Ikram: in `audit_rubric.md` §4 `frankfurt sweep reversal` is listed under the Traditional SMC setups, but this trade is logged against the Session Liquidity Model (the note says "Model 2"). Confirm which model it was; a setup tag from one model on another model's trade is the `wrong trigger` mistake.
