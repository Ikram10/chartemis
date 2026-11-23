# Risk Management Rules (v4 — Nov 2026)

General risk rules for all models and all accounts. All rules confirmed.

---

## 1. Risk Per Trade

- **Max risk:** 1% of account balance per trade, all models.
- **Discretion trades** (outside the playbook): max **0.5%**.
- **Lot size formula:** `lots = (balance × risk %) ÷ (SL pips × pip value per lot)`
  - **EUR/USD:** $10 per pip per standard lot.
  - **USD/CAD:** pip value = $10 ÷ USD/CAD rate (≈ $7.20 at 1.39). Recalculate each trade.
- **Order type:** Resting limit orders only. No market chasing. Do not place the limit until DXY has confirmed (playbook §2).
- **Stop loss:** Per model (playbook §5–7). Placed with the order; never widened after entry.

---

## 2. Minimum Reward by Model

| Model | Minimum available R before entry | Filter |
|---|---|---|
| **SLQ** | 2R | No opposing session level or Daily POI before 2R, otherwise no trade |
| **Traditional SMC** | 5R to the external swing | No opposing Daily POI or session level before 5R, otherwise no trade |
| **SMC 2.0** | 5R to the external swing | Same as Traditional SMC |

---

## 3. Daily & Exposure Limits

- **Daily stop:** stop trading for the day at **−2%** realised loss.
- **Max trades per day:** **3**, across both pairs.
- **Correlated exposure:** EUR/USD and USD/CAD are both USD pairs — max **1% combined** open risk across both at any time.
- **Drawdown rule:** cut risk to **0.5%** per trade after a **−5%** drawdown from the equity peak. Return to **1%** once **half of the deepest drawdown reached** is recovered, measured from the equity peak (e.g. deepest point −5% → back to −2.5%; deepest point −8% → back to −4%).

---

## 4. News Rules

Applies to **all models**.

- **No trading the session** containing **CPI, NFP or FOMC**.
- **Retail Sales / Core PCE:** no new entries from **15 minutes before** until **15 minutes after** the release (e.g. 13:15–13:45 UK for a 13:30 release).
- **Pending orders:** cancel any unfilled limit orders **15 minutes before** the release.

**TradeZella news tags:** `no news`, `entered after news`, `held through moderate news`, `closed before high impact`.
