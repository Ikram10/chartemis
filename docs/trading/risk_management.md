# Risk Management Rules (v4 — Nov 2026)

General risk rules for all models and all accounts. All rules confirmed, except those marked *pending*.

---

## 1. Risk Per Trade

- **Max risk:** 1% of account balance per trade, all models.
- **Discretion trades** (breaking part of a model's rules, or outside the playbook): max **0.5%**.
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
- **Drawdown rule:** cut risk to **0.5%** per trade after a **−5%** drawdown from the equity peak. Return to **1%** once **half of the deepest drawdown reached** is recovered, measured from the equity peak (e.g. deepest point −5% → back to −2.5%; deepest point −8% → back to −4%). The deepest drawdown resets at a **new equity peak**. If equity falls back to **−5%** after risk has returned to 1%, before a new peak, risk is **cut to 0.5% again**. Exactly −5.00% cuts risk, and exactly half recovered restores it (Ikram, 23 Nov 2026, Q3). Risk also stays at 0.5% until equity is **better than −5%**, so a deepest point past −10% restores just above −5%, not at half (e.g. deepest −12% → back above −5%) (Q82).

---

## 4. News Rules

Applies to **all models**. Rules apply to **US releases only** (USD); the calendar's impact label is never used. Rewritten by Claude Code from Ikram's answers of 18 Nov 2026 (handoff Q31–Q35); wording to be approved by Ikram.

**One release, one event.** Calendar line items released at the same time are one event (e.g. CPI m/m, Core CPI m/m and CPI y/y at 13:30 = one CPI release).

**What counts as each release (US):**
- **CPI** — includes Core CPI.
- **NFP** — the payrolls release (Non-Farm Employment Change / Non-Farm Payrolls).
- **FOMC** — the rate decision, statement and press conference. FOMC minutes and Fed speeches do **not** count.
- **Retail Sales** — includes the core variants.
- **Core PCE** — includes headline PCE.

**Rules:**
- **No trading the session** containing **CPI, NFP or FOMC**. A release in the London session blocks London; in the New York session, New York. A release in the **London Lull or after the New York close blocks the New York session that day**.
- **Retail Sales / Core PCE:** no new entries from **15 minutes before** until **15 minutes after** the release (e.g. 13:15–13:45 UK for a 13:30 release). The window is time-based, wherever the release falls.
- **Pending orders:** cancel all unfilled limit orders **15 minutes before** the release, or at the **start of a blocked session**, whichever is earlier. This applies to the Retail Sales / Core PCE windows too (Ikram, 28 Nov 2026, Q38 and Q116).
- **Open positions:** for CPI, NFP and FOMC, an open position is flagged **close before high impact**, at the same time as the pending orders are cancelled (Ikram, 28 Nov 2026, Q38). A release outside every session blocks nothing and asks nothing (Q37).

**Warnings, not rules** (shown in the Pre-Market Memo and on Today; they do not block anything):
- FOMC minutes and Fed speeches.
- ECB and BoC rate decisions; euro-area and Canadian CPI and jobs releases (euro-area figures only, not member states: Ikram, 28 Nov 2026, Q39). *(Promotion to a rule: pending Ikram's decision.)*

**TradeZella news tags:** `no news`, `entered after news`, `held through moderate news`, `closed before high impact`.
