# TradeZella 5-Star Audit & Journal Templates (v3.7 — Nov 2026)

v3.7 (28 Nov 2026): the memo's News line (§3) gives the no-entries window as X–Y and has a slot for warnings (Q40). Nothing else changed from v3.6.

v3.6 (25 Nov 2026): what a discretion trade is, how it is graded and the tags it carries (§4). Nothing else changed from v3.5.
v3.5 (24 Nov 2026): the automatic fail verdict (§1) and the tags a discretion trade carries (§4). Nothing else changed from v3.4.

Every trade is graded on execution against **its own model**, independent of P&L.
Step 1 of every audit: identify the model (SLQ / Traditional SMC / SMC 2.0) using playbook §4. Each star then uses that model's criteria.
All definitions (break, pullback, swing levels, sweep, MSS, CHoCH, Frankfurt, M5 manipulation) are in playbook §3.

---

## 1. Model-Specific 5-Star Rubric

| Star | SLQ | Traditional SMC | SMC 2.0 |
|---|---|---|---|
| **⭐ 1 — Context & Window** | Inside an execution window. News rules respected. **M15 alignment not required** (mean reversion). Model logged before entry per playbook §4 Step 3. | Inside an execution window. News rules respected. Pro-trend M15 (any phase; `confirmed reversal` / `trending` preferred — note a `change of character` entry, don't fail it). Model logged before entry. | Inside an execution window. News rules respected. Pro-trend M15, phase = **`trending`**. Model logged before entry. |
| **⭐ 2 — Liquidity & DXY** | Exactly **one** side of the reference range swept (Asia for London, London for NY). Dual sweep = fail. V2: M5 manipulation after the session opens. **DXY swept and closed back inside on M15, before entry.** | AOI = **strong POI** or a **session sweep on the pullback side** (low swept → long, high swept → short). **DXY confirmed (M15 close) before entry.** | **Not a dual sweep** of the reference range (one side swept is allowed). **Strong M15 POI.** M5 liquidation at the POI against the trade. **DXY confirmed (M15 close) before entry.** |
| **⭐ 3 — Trigger & Location** | **M1 MSS** (body close through the confirmed **2-candle M1 swing** of the leg that made the current 1m high/low — a shift against the 1m leg). Entry at an FVG/OB on M1–M5 **created by the MSS displacement leg**. | **M1 CHoCH** from the AOI (body close beyond the protected swing — the lowest/highest wick of the **last valid 3-candle stepping pullback** behind the last BOS). M1 BOS only after a CHoCH from the AOI. Entry at an FVG/OB on M1–M5 from the CHoCH/BOS leg. Longs in discount, shorts in premium (M15 swing range). | **M1 MSS** after the M5 liquidation (body close through the 2-candle M1 swing of the leg that made the current 1m high/low). Entry at an FVG/OB on M1–M5 from the MSS leg. Longs in discount, shorts in premium (M15 swing range). |
| **⭐ 4 — Execution & Risk** | ≤ 1% risk. Limit order. **SL beyond the swing that launched the MSS.** ≥ 2R unobstructed — no opposing session level or Daily POI before 2R. | ≤ 1% risk. Limit order. **SL beyond the swing that launched the CHoCH** (BOS entry: beyond the higher low / lower high after the CHoCH). ≥ 5R to the external swing, no opposing Daily POI or session level before 5R. | ≤ 1% risk. Limit order. **SL beyond the M5 liquidation extreme.** ≥ 5R to the external swing, no opposing Daily POI or session level before 5R. |
| **⭐ 5 — Management** | **No breakeven before target.** London: profit plan chosen before entry, logged and followed (Option 1 fixed 2R = default, or Option 2: <2R → 2R; 2–4R → full close at opposing Asia; ≥4R → 50% at 4R, runner to BE). NY: fixed 2R. No early exit. | BE only after an **M5 BOS** in the trade direction post-entry. **50% at 5R → 25% at the next M15 structural level → 25% at the external swing.** Stop trailed behind each new M15 higher low / lower high. | Same as Traditional SMC. |

**DXY direction check:** EUR/USD long → DXY sweeps a high · EUR/USD short → DXY sweeps a low · USD/CAD long → DXY sweeps a low · USD/CAD short → DXY sweeps a high.

**A+ modifier (all models):** entry OB/FVG overlaps an LVN, VAH or VAL. Profile anchor: SLQ = reference session; SMC / SMC 2.0 = M15 swing range. Noted in the review; absence does not cost a star.

**Rating scale:** 5/5 = A+ execution · 4/5 = acceptable · 3/5 or below = rule break, review required.
**Automatic fail:** no DXY confirmation before entry · SLQ or SMC 2.0 taken after a dual sweep · trigger doesn't match the logged model.
**Automatic fail verdict:** any automatic fail makes the verdict "rule break, review required", whatever the stars, and adds its Mistakes tag (`no dxy confirmation`, `dual sweep violation`, `wrong trigger`). The fail is a separate flag, not a star (Ikram, 24 Nov 2026).

---

## 2. Trade Review Template

```
TRADE REVIEW: [Pair] [Session] [Setup Tag] 🔥

Overview:
- Model: [SLQ | Traditional SMC | SMC 2.0]
- Setup: [exact setup tag]
- Variation: [London V1 / London V2 / NY V1 / NY V2 / n/a]
- Direction: [Long | Short] — [with | against] M15 bias
- Market Context: [SMC: M15 phase + bias | SLQ: M15 direction → pro trend / counter trend] | [Liquidity swept: Asia H / Asia L / London H / London L / none] [+ PDH / PDL taken → pd swept] | [POI type — SMC only] | [Execution window]
- DXY: [level swept — session / daily / weekly, high or low] | [M15 close back inside at HH:MM, before entry: yes / no]
- FRVP: [LVN / VAH / VAL / none]

Setup Details:
- Entry: [Price] (Limit at M1/M5 [OB | FVG])
- Stop Loss: [Price] ([X.X] pips) | Lots: [X.XX] | Risk: [X.XX]%
- Target: [Price] ([SLQ Option 1: 2R fixed | SLQ Option 2: opposing Asia | 50% 5R → 25% M15 level → 25% external swing])
- Result: [+/− X.XR]

Rating: ⭐ [X/5] [+ A+ FRVP]
⭐ 1 Context & Window: [Pass / Fail + reason]
⭐ 2 Liquidity & DXY: [Pass / Fail + reason]
⭐ 3 Trigger & Location: [Pass / Fail + reason]
⭐ 4 Execution & Risk: [Pass / Fail + reason]
⭐ 5 Management: [Pass / Fail + reason]

TradeZella Tags:
- Model: 
- Trend: (Traditional SMC / SMC 2.0 only)
- Setups: (SLQ: setup + pro trend / counter trend [+ pd swept])
- Session: 
- Premium/Discount: (Traditional SMC / SMC 2.0 only)
- Point of Interest: (Traditional SMC / SMC 2.0 only)
- News: 
- Execution Window: 
- Mistakes: 

Key Takeaways:
- Lesson 1:
- Lesson 2:
- Missed Opportunities:
- External / Psychological Factors:
```

---

## 3. Pre-Market Bias Memo Template (TradeZella Daily Journal)

```
PRE-MARKET BIAS MEMO — [Day, Date]

📅 News: [events + UK times] → [Session status: clear | no entries X–Y | session blocked] · Warnings (not rules): [events]

💵 DXY
- HTF draw: [Daily — PDH/PDL, PWH/PWL, Daily FVG/OB]
- M15: [phase + bias]
- Liquidity map: [Asia H/L, London H/L, PDH/PDL, PWH/PWL, M15 equal highs/lows — which are already swept]
- Needed for confirmation: [EUR/USD long = DXY sweeps X high | EUR/USD short = DXY sweeps X low | USD/CAD mirrors DXY] — M15 close back inside before entry

🇪🇺 EUR/USD
- HTF draw: [PDH/PDL, PWH/PWL, Daily FVG/OB]
- M15: [phase] → bias [long / short]
- Asia range: [H] / [L] → swept: [none / high / low / both]
- Key POIs (M15): [strong / broad, with levels]
- FRVP: [LVN / VAH / VAL levels]
- Eligible models: [SLQ / SMC / SMC 2.0 + why, per playbook §4]

🇨🇦 USD/CAD
- (same structure)

🎯 Plan
- London: [model + scenario + trigger to wait for]
- New York: [model + scenario, London H/L to watch]
- Invalidation: [what kills the bias]
```

---

## 4. TradeZella Tag Taxonomy

### Model *(new category — create in TradeZella)*
- `slq` — Session Liquidity model
- `smc` — Traditional SMC model
- `smc 2.0` — SMC 2.0 model

### Trend *(Traditional SMC and SMC 2.0 only)*
- `change of character` — M15 swing range formed from a CHoCH (first phase of reversal)
- `confirmed reversal` — first M15 BOS after the CHoCH
- `trending` — after the second BOS

### Setups
- **Traditional SMC (existing):** `london sweep asia`, `frankfurt sweep continuation`, `frankfurt sweep reversal`, `lull continuation`, `lull reversal`, `ny continuation from london`, `ny sweep asia`, `ny sweep london`
- **Traditional SMC (new — create):** `london poi continuation`
- **SLQ (new — create):** `slq london sweep asia`, `slq frankfurt sweep asia`, `slq ny sweep london`, `slq lull sweep london`; plus one of `pro trend` / `counter trend` (trade vs M15 structure direction, any phase) and `pd swept` when the sweep also took PDH / PDL (playbook §8)
- **SMC 2.0 (new — create):** `smc 2.0 m5 liquidation`
- `discretion` — a trade that deliberately breaks part of a model's rules (for example entering early without confirmation), or an idea outside the playbook; full reasoning required; max 0.5% risk (more = ⭐ 4 fail). It names the model it partly follows when there is one, or none (Ikram, 25 Nov 2026; replaces 24 Nov "has no model").
  - **With a model:** graded against that model's rules, so the skipped rules show; the verdict reads "Discretionary" in place of "Rule break"; it carries that model's tags plus `discretion`; it is shown apart from the model's rule-following trades by default.
  - **With no model:** it carries `discretion` in Setups, plus News, Execution Window, Session and Mistakes (any mistake except `dual sweep violation`); no Model, Trend, Point of Interest or Premium/Discount tags.

### Session
- `london`, `new york`

### Premium/Discount *(Traditional SMC and SMC 2.0 only)*
- `discount`, `premium`

### Point of Interest *(Traditional SMC and SMC 2.0 only)*
- `strong`, `broad`, `weak`, `empty leg`

### News
- `no news`, `entered after news`, `held through moderate news`, `closed before high impact`

### Execution Window
- `7 - 8am`, `8 - 9am`, `9 - 10am`, `12 - 1pm`, `1 - 2pm`, `2 - 3pm`, `3 - 4pm`
- Labels are normal-period UK times. During DST mismatch weeks (UK = NY + 4h), windows run 1 hour earlier in UK time — tag by the equivalent normal-period window (e.g. 06:15 UK entry = `7 - 8am`).

### Mistakes
- `counter htf fade` — SMC models: traded into an opposing Daily POI before 5R. SLQ: opposing Daily POI inside the 2R path.
- `market chased` — market order instead of a resting limit
- `entry can be refined` — entry too wide; a refined entry would have given better R
- `premature breakeven` — moved to BE before the model's BE condition (SLQ: any BE except the Option 2 runner after the 4R partial; SMC: before an M5 BOS)
- `pre-target exit` — exited manually before the model target (2R SLQ / 5R partial SMC)
- Recommended merges: `moved stop loss to early` → `premature breakeven`; `sub 2r exit` → `pre-target exit`
- Recommended new: `wrong trigger` (trigger doesn't match the logged model), `dual sweep violation` (SLQ or SMC 2.0 taken after both sides swept), `no dxy confirmation` (entered before DXY's M15 close back inside)
