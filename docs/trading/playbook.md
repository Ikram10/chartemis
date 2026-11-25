# Trading Models Playbook

Three models: **Session Liquidity (SLQ)**, **Traditional SMC**, **SMC 2.0**.

## 1. Core Stack

- **Assets:** EUR/USD (primary), USD/CAD (secondary).
- **Confluence chart:** DXY — required on every trade. Inverse to EUR/USD, same direction as USD/CAD.
- **Timeframes:**
  - Daily — HTF POIs and draws on liquidity (PDH/PDL, PWH/PWL, Daily FVG/OB)
  - M15 — directional bias and trend phase
  - M5 — manipulation / liquidation, OB/FVG
  - M1 — CHoCH / MSS trigger, OB/FVG entry
- **Chart boxes:** 🟦 Blue = Asia (01:00–05:00) · 🟩 Green = London (07:00–10:00) · 🟨 Yellow = New York (12:00–16:00).
- **Execution windows:** London `7 - 8am`, `8 - 9am`, `9 - 10am` | New York `12 - 1pm`, `1 - 2pm`, `2 - 3pm`, `3 - 4pm`.
- **London Lull:** 10:00–12:00 — no entries.
- **Time zone:** All times are UK time, anchored to New York. They stay the same in BST and GMT and run **1 hour earlier during DST mismatch weeks** (14–27 Mar 2027, 31 Oct–6 Nov 2027). Tag execution windows by their normal-period label.
- **Trigger:** M1 MSS / CHoCH. **No additional M5 body close is required.**
- **Entry location (all models):** FVG or OB on **M1 to M5** — either is valid.
- **Structure indicator:** `SMC Engine V1` (TradingView, Pine v6) plots MSS / CHoCH / BOS exactly per §3, and its Market Structure table shows direction + trend phase (§3 M15 Trend Phases) on H4, 15M and 1M from the same engine, and **Weekly / Daily order flow** — the last closed W / D candle vs the one before it (Close > / < Prev High / Low, Swept Prev High / Low, Swept Both, Inside Bar). The W / D rows are HTF draw context for the Pre-Market Memo, not a model gate. It also marks internal structure — **iBOS** and **iCHoCH** (context only, see §3). **MSS is plotted on the 1-minute chart only** and feeds nothing else (no OBs, no table). It also draws **order blocks** per §3 (full candle + 50% line, on every timeframe). **External OBs** (from BOS / CHoCH) = `strong` POIs; **internal OBs** (from iBOS / iCHoCH) = internal POIs. The indicator draws **no OB from an MSS** — the M1–M5 FVG/OB from the MSS displacement leg (SLQ / SMC 2.0 entry) is marked manually. An OB fades once mitigated and is removed on a body close through it. **HTF liquidity lines:** PDH / PDL, PWH / PWL and PMH / PML (previous month) from the previous closed Daily / Weekly / Monthly candle, marked "taken" once price trades beyond them — the daily / weekly part of the Pre-Market Memo liquidity map and the 2R / 5R obstruction check. Source: `trading/smc_engine_v1.pine`.

---

## 2. Confluence Stack (all models)

### DXY — Required on every model

DXY must **sweep liquidity and reject** in the direction that confirms the trade. A sweep = price trades beyond the level, then closes back inside it. A break that holds beyond the level is **not** a sweep and does not confirm.

**Valid liquidity** (mark it in the Pre-Market Memo):
- Session liquidity — Asia / London / New York high or low
- Daily liquidity — PDH / PDL
- Weekly liquidity — PWH / PWL
- Equal highs/lows or prior swing highs/lows on M15 or higher, marked before the session

| Trade             | DXY must sweep and reject                          |
| ----------------- | -------------------------------------------------- |
| **EUR/USD long**  | A DXY **high** (buy-side liquidity) → USD weakness |
| **EUR/USD short** | A DXY **low** (sell-side liquidity) → USD strength |
| **USD/CAD long**  | A DXY **low** (sell-side liquidity) → USD strength |
| **USD/CAD short** | A DXY **high** (buy-side liquidity) → USD weakness |

Rule of thumb: EUR/USD moves **inverse** to DXY; USD/CAD moves in the **same** direction.

**Timing:** the DXY sweep must occur in the same session as the trade and be confirmed (M15 close back inside) **before entry**. Do not place the limit order until DXY has confirmed. DXY must not break the opposite side of its range between the sweep and entry.
**Timeframe:** the DXY sweep is judged on **M15** — the sweep is confirmed when an M15 candle closes back inside it.
**Observation (not a rule):** DXY is ~58% EUR and ~9% CAD, so it is a weaker read for USD/CAD. 

### FRVP — Additional (A+)

Entry OB/FVG overlaps an LVN, VAH or VAL. Strengthens the grade; absence does not fail the trade.

| Model | Profile anchor |
|---|---|
| **SLQ** | Reference session — Asia (London trades) / London (NY trades) |
| **Traditional SMC / SMC 2.0** | M15 swing range (same range used for premium/discount) |

## 3. Definitions

### Structure

| Term | Definition | Used by |
| --- | --- | --- |
| **Valid pullback** | At least **N counter-direction candles with stepping closes**. From a swing high: candle 1 = any **bearish** candle (close < open); each next counted candle must be bearish and **close below the LOW (wick) of the previous counted candle**. From a swing low: candle 1 = any **bullish** candle; each next must be bullish and **close above the HIGH (wick) of the previous counted candle**. A candle that only **wicks** beyond the previous counted candle does **not** count. **Swing candle:** counting starts **on the swing candle** — if it is itself a counter-direction candle (a **bearish** candle that makes the swing high / a **bullish** candle that makes the swing low), it is **candle 1**; a trend-direction swing candle or doji doesn't count. Applies to BOS / CHoCH, iBOS / iCHoCH **and MSS**. The candles need **not** be back-to-back — candles in the trend direction, dojis (close = open) and counter candles that don't close beyond the previous counted candle's wick are **ignored** (they neither count nor reset). **Reset:** while the pullback is building, any candle that makes a new extreme — by **body close or wick** — becomes the new swing candle and the count restarts **at it** (1 if it is a counter-direction candle, otherwise 0). Wicks never break structure. N = 2 for MSS, 3 for CHoCH / BOS and M15 bias. | All |
| **Swing levels** | Always **wick extremes**. Swing high/low = the highest/lowest wick of the leg. Once the pullback is **valid**, the swing is **locked** — a later wick beyond it is a **sweep** and does not move it; the BOS is a body close beyond the locked swing. The **protected swing** set by a BOS = the extreme of the **last valid pullback before the break** — the lowest wick from where that pullback started up to and including the BOS candle (mirror for a bearish BOS). If a wick sweeps the locked swing and a **fresh** valid pullback forms from that sweep before the break, the fresh pullback defines the protected swing (the BOS level itself stays the locked swing). After a CHoCH, the new protected swing = the high/low of the **last valid counter pullback inside the broken leg** whose starting low/high had already been closed beyond (at or before the CHoCH candle) — same rule as a BOS. If the leg has no such pullback, it is the leg's **true wick extreme**, including any sweep wick. | All |
| **External swing** | The swing that defines the current dealing range — the extreme of the **last valid pullback before the last BOS** (the protected swing). | All |
| **Internal structure** | **Context only — not a trigger in any model.** The counter-trend pullback leg inside the external dealing range, tracked with the **external rules** (3-candle stepping pullbacks). **iBOS** = body close beyond its last valid internal swing **in the pullback direction** (the pullback is extending). **iCHoCH** = see below. Both are plotted; MSS is **not** part of internal structure. | Context (all models) |
| **M1 swing (MSS)** | A swing used **only for MSS** on M1. Swings **alternate**: a swing **low** is valid only if the high before it was confirmed by a **valid 2-candle stepping bearish pullback** — the low is the lowest point of that pullback, confirmed by a **2-candle stepping bullish pullback**. The swing candle counts as candle 1 if it is counter-direction. A lower low before confirmation becomes the new swing and the count restarts. If price takes the last swing low before the high is confirmed, that low simply extends. Swing **high** = mirror. Example (12 Nov): the 09:01 high only had one counted bearish candle (09:01 itself; 09:02 and 09:05 didn't close below 09:01's low), so the 09:05 low is **not** a swing. | SLQ, SMC 2.0 |
| **Break** | **Body close** beyond the swing. Applies to BOS, CHoCH and MSS on every timeframe. Wick-only breaks never count. | All |
| **BOS** (Break of Structure) | A body close beyond the leg extreme **in the direction** of existing structure, **after a valid 3-candle pullback**. The BOS confirms the pullback low/high as the new external (protected) swing. A close beyond the extreme without a valid pullback is not a BOS — the leg simply extends and the count restarts. | All |
| **CHoCH** (Change of Character) | A body close beyond the **external (protected) swing** — the extreme of the last valid 3-candle pullback before the last BOS — **against** existing structure. Example: uptrend → bearish CHoCH = body close below the lowest wick of the last valid 3-candle pullback that led to the last bullish BOS. More confluence, later entry. | Traditional SMC |
| **MSS** (Market Structure Shift) | **M1 entry trigger only** (SLQ, SMC 2.0) — aggressive 2-candle rule, separate from internal structure; it does not create OBs or feed anything else. M1 is always in a **1m leg** (bullish or bearish). **Bullish leg:** the MSS level = the confirmed M1 swing low of the leg that **made the current leg high**. It moves only when price makes a **new leg high — by wick or close** — **after a valid 2-candle bearish pullback** (a confirmed M1 swing high since the current level): the level becomes the **lowest low of that pullback, from its swing high up to and including the candle that made the new high** (its wick counts, so the breakout candle's own low can be the level). No valid pullback since the level → it doesn't move. **Bearish MSS** = body close below the level → the leg turns bearish, and the new level = the confirmed M1 swing high of the leg that made the new low (if none is confirmed, the leg high). Bearish leg = mirror. MSS is always a **shift against the current 1m leg** — never a continuation, so two MSS in the same direction can't print in a row. Example (12 Nov): leg from the 08:27 low (1.10847, confirmed by 08:28–08:29) closes above the 08:04 high → bearish MSS level = 1.10847; the later 08:41 low doesn't move it, because 08:41–08:44 made no new high. Example (pullback extreme): 05:45 high confirmed by 05:46–05:47 → 05:52 breaks above it → level = 05:52's wick low (1.10799), the lowest point since 05:45 → 06:05 closes below = bearish MSS. A wick beyond the leg extreme counts as a new extreme (e.g. the 03:19 wick below the 02:38 low). Less confluence, earlier entry. **Read (and plotted) on the 1-minute chart only.** | SLQ, SMC 2.0 |
| **iCHoCH** (internal Change of Character) | **Context only — not a trigger in any model.** Creates an internal OB (internal POI). Inside the external dealing range, the counter-trend pullback leg is tracked with the **external rules** (3-candle stepping pullbacks). Its **internal protected swing** = the high/low of the last valid counter pullback whose starting low/high was closed beyond. A body close back through that swing **with** the external trend, before the external protected swing breaks, = **iCHoCH**: the pullback has ended and internal structure has turned back with the trend. Example: external uptrend → price pulls back making internal lower lows → bullish iCHoCH = body close above the internal lower high. An iCHoCH against the trend is not plotted — that break is the external CHoCH. | Context (all models) |
| **Order Block (OB)** | Created **only by a structure break**: BOS / CHoCH → **OB** (external — `strong` POI); iBOS / iCHoCH → **iOB** (internal). Inside the leg that broke structure — from its swing candle **forward**, never before the swing — the OB is the **last opposite-coloured candle before the displacement** (last bearish candle before a bullish move; mirror for bearish). **Displacement is required:** the leg must leave an **FVG** in the break direction; the first FVG marks the displacement. No FVG, or no opposite candle before it, = **no OB**. **Zone:** the full candle, wick to wick, with a 50% line. **Sweep:** not required — an OB that swept liquidity is A+ confluence only. **Mitigated** (price trades back in) = still valid; **invalid** on a **body close** through the far side. Shown on every timeframe. Not created by MSS — the M1–M5 entry FVG/OB from the MSS leg is marked manually. | All |
| **M15 bias** | Direction of M15 structure relative to its external swing points (same rules, N = 3). | SMC, SMC 2.0; SLQ `pro trend` / `counter trend` tag (§8) |

### Liquidity & Sessions

| Term | Definition | Used by |
| --- | --- | --- |
| **Session sweep** | Price trades beyond a prior session's high or low. The M1 MSS / CHoCH confirms the rejection. | SLQ, SMC |
| **Frankfurt (pre-London)** | 05:00–07:00 UK — after the Asia box closes, before London opens (04:00–06:00 during DST mismatch weeks). Any Asia sweep in this window = "before London" (SLQ V2) and uses the `frankfurt` setup tags. A sweep from 07:00 onwards = "during London" (SLQ V1). | SLQ, SMC |
| **Rollover wicks** | Candles opening **17:00–18:00 New York time** (22:00–23:00 UK; 21:00–22:00 UK in DST mismatch weeks), on charts **up to 1H**, use their **body instead of their wicks** for swing levels, pullback resets, sweeps, OB zones and PDH / PDL — broker spreads widen after the daily rollover and print fake wicks. Their **closes still count** for pullbacks and breaks. Example (11–12 Nov, M15): FTMO's 22:45 wick below the 14:45 low (1.10824) is ignored, so the bullish pullback reaches 3 at 23:00 and 02:30 is a bearish BOS with the protected high at ≈1.1100. H4 and higher are unaffected. | All |
| **M5 manipulation / liquidation** | Price takes an M5 swing high/low **after the session opens**. The shift back is confirmed by the **M1 MSS**, not by M5. | SLQ V2, SMC 2.0 |

### M15 Trend Phases (TradeZella Trend tags)

Tagged on Traditional SMC and SMC 2.0 trades only. SLQ trades use `pro trend` / `counter trend` instead (§8).

- `change of character` — M15 swing range formed from a CHoCH (first phase of reversal)
- `confirmed reversal` — first M15 BOS after the CHoCH
- `trending` — after the second BOS

### POI Types (marked on M15)

Tagged on Traditional SMC and SMC 2.0 trades only (§8).

- `strong` — formed from an area that caused a structural break (impact)
- `broad` — large auction range / previous cluster
- `weak` — formed from an area with no structural break (no impact)
- `empty leg` — no POI

### Premium / Discount

Tagged on Traditional SMC and SMC 2.0 trades only (§8).

- **Traditional SMC / SMC 2.0:** measured on the M15 swing range (external low to external high). Longs below 50%, shorts above 50%.
- **SLQ:** not graded — the sweep defines location.

---

## 4. Model Selection

**Step 0 — Gates (all models).**
- Inside an execution window, and news rules allow the session.
- DXY liquidity map marked (Pre-Market Memo). No DXY sweep at entry = no trade.

**Step 1 — Mark the reference range** (gates SLQ; dual-sweep check for SMC 2.0).
- London trades → Asia high and low.
- New York trades → London high and low.
- Traditional SMC may use any session sweep as its AOI (e.g. NY sweeping Asia).

**Step 2 — What has been swept?**

| Sweep status | Eligible models |
| --- | --- |
| **One side only** | **SLQ** (fade the sweep — with or against M15 bias), **Traditional SMC** (sweep is against the trade — low swept → long, high swept → short — and the trade matches M15 bias), or **SMC 2.0** (strong M15 POI, pro-trend `trending`, M5 liquidation + M1 MSS — either side may be the swept side) |
| **Both sides (dual sweep)** | SLQ **invalid**. SMC 2.0 **invalid**. **Traditional SMC only**, pro-trend, with its normal exit to the external swing (§6). PDH/PDL or PWH/PWL act as the draw and must sit beyond 5R. Applies to Asia (London trades) **and** London (NY trades). |
| **Neither side** | **SMC 2.0** (M5 liquidation + M1 MSS), or **Traditional SMC** from a strong POI |

**Step 3 — Choose the model at the sweep, before any trigger.**

| Situation | Model | Trigger to wait for |
| --- | --- | --- |
| Trade **against** M15 bias | SLQ | M1 MSS |
| **With** M15, ≥ 5R available to the external swing | Traditional SMC | M1 CHoCH (ignore the earlier MSS) |
| **With** M15, < 5R available | SLQ | M1 MSS |

Log the model **before entry**. Do not switch models or management plans mid-trade. A trigger that doesn't match the logged model = `wrong trigger`.

**Step 4 — Confirm DXY before entry.** DXY has swept and closed back inside on M15 in the confirming direction (see §2) before the limit order is placed.

---

## 5. Model A — Session Liquidity (SLQ)

**Thesis:** Mean reversion. Resting liquidity sits above and below previous session highs and lows. Once one side is taken, trade the opposite direction after an M1 MSS.

| Element | Rule |
| --- | --- |
| **Direction** | High taken → shorts. Low taken → longs. |
| **M15 bias** | Not required. May be traded with or against M15 — it is the mean reversion model. |
| **Trigger** | M1 MSS. |
| **Required confluence** | DXY liquidity sweep (§2). **A+:** FRVP. |
| **Entry** | Limit at an FVG or OB on M1 to M5 **created by the MSS displacement leg**. |
| **Stop loss** | Beyond the **swing that launched the MSS** (the low before the break for longs, the high before the break for shorts). |
| **Minimum reward** | 2R unobstructed — no opposing session level or Daily POI before 2R. |
| **Management** | **No breakeven** before target. Exception: London Option 2 runner moves to BE after the 4R partial. |
| **Target** | 2R (London Option 2 rules below). |
| **Timing** | Entry must be inside an execution window. |

### London

**Variation 1 — Asia liquidity taken during London**

1. Mark the Asia high and low.
2. After London opens, wait for price to take either level.
3. Wait for an M1 MSS, with DXY sweeping liquidity in the confirming direction.
4. Enter in the opposite direction to the sweep at an M1–M5 FVG/OB, SL beyond the swing that launched the MSS.

**Variation 2 — Asia liquidity taken before London (Frankfurt)**

1. Wait for London to open.
2. Look for M5 manipulation off a high or low on the side of Asia that was taken.
3. Wait for an M1 MSS, with DXY confirmation.
4. Enter in the opposite direction at an M1–M5 FVG/OB, SL beyond the swing that launched the MSS.

**London profit-taking (choose before entry, log the option in the journal):**

- **Option 1 (default):** Fixed 2R. Use this unless Option 2 is deliberately chosen before entry.
- **Option 2 (exception):** Target the opposing Asia high/low:
  - Target below 2R → target 2R instead.
  - Target between 2R and 4R → close the full position at the opposing Asia level.
  - Target at 4R or above → close 50% at 4R, leave 50% for the opposing Asia level.
  - After the 4R partial, move the stop on the remaining 50% to **breakeven** (worst case +2R on the trade). This is the only breakeven allowed on SLQ.

### New York

**Variation 1 — London liquidity taken during New York**

1. Mark the London high and low.
2. Wait for New York to take either level.
3. Wait for an M1 MSS, with DXY confirmation.
4. Enter in the opposite direction at an M1–M5 FVG/OB, SL beyond the swing that launched the MSS.

**Variation 2 — London liquidity taken before New York**

1. Wait for New York to open.
2. Wait for M5 manipulation.
3. Wait for an M1 MSS, with DXY confirmation.
4. Enter in the opposite direction at an M1–M5 FVG/OB, SL beyond the swing that launched the MSS.

**New York profit-taking:** Fixed 2R, always.

### SLQ Filters
- **Single-sweep rule:** valid only when one side of the reference range is taken.
  - **London:** both Asia high and low taken → SLQ invalid for London.
  - **New York:** both London high and low taken → SLQ invalid for New York.
- **Daily POI:** an opposing Daily POI inside the 2R path = no trade. Beyond 2R = allowed (and caps any Option 2 runner).

---

## 6. Model B — Traditional SMC

**Thesis:** Trade pro-trend with M15.

| Element | Rule |
| --- | --- |
| **Bias** | Pro-trend M15, relative to external swing points (see Valid pullback). Never against M15. |
| **Trend phase** | Any phase allowed, including `change of character`. **Preferred:** `confirmed reversal` or `trending`. |
| **Area of interest** | Strong POI **or** a session liquidity sweep against the trade (low swept → long, high swept → short). |
| **Entry trigger** | **M1 CHoCH** from the AOI. **M1 BOS** is valid only after a CHoCH has already printed from the AOI (continuation entry). |
| **Required confluence** | DXY liquidity sweep (§2). **A+:** FRVP. |
| **Location** | Longs in discount, shorts in premium of the M15 swing range. |
| **Entry** | Limit at an FVG or OB on M1 to M5 created by the CHoCH / BOS displacement leg. |
| **Stop loss** | Beyond the swing that launched the CHoCH (or, for a BOS entry, beyond the higher low / lower high formed after the CHoCH). |
| **Minimum target** | 5R available to the external swing, with no opposing Daily POI or session level before 5R. |
| **Breakeven** | Move to BE after an **M5 BOS** in the trade direction post-entry. |
| **Exit** | 50% at 5R → 25% at the next M15 structural level → final 25% at the external swing. Trail the stop behind each new M15 higher low / lower high **only after the 5R partial**; before it, the stop moves only to breakeven (after the M5 BOS). |
| **News** | See risk_management.md §4. |

**Setups:** All Traditional SMC setup tags are listed in §8.

---

## 7. Model C — SMC 2.0

**Thesis:** Aggressive version of Traditional SMC — enters earlier, without needing a session sweep, from a strong M15 POI.

| Element | Rule |
| --- | --- |
| **Pre-condition** | **Not a dual sweep** — at entry, both sides of Asia (London trades) or London (New York trades) must not have been taken. One side already swept (either side) is allowed; the M5 liquidation + M1 MSS at the POI is the trigger. |
| **Bias** | Pro-trend M15. Phase must be `trending` (after the second BOS). |
| **Area of interest** | **Strong M15 POI** — required. |
| **Trigger** | M5 liquidation at the POI **against** the trade (M5 swing low taken → long, M5 swing high taken → short), followed by an M1 MSS. |
| **Required confluence** | DXY liquidity sweep (§2). **A+:** FRVP. |
| **Location** | Longs in discount, shorts in premium of the M15 swing range. |
| **Entry** | Limit at an FVG or OB on M1 to M5 created by the MSS displacement leg. |
| **Stop loss** | Beyond the M5 liquidation extreme. |
| **Minimum target / Exit / Breakeven** | As Traditional SMC (§6). |

**Model choice at the POI (decide before any trigger):**
- An M5 swing is taken at the POI → **SMC 2.0** — enter on the M1 MSS.
- Price reaches the POI without taking an M5 swing → **Traditional SMC** — wait for the M1 CHoCH.

---

## 8. Setup Tags by Model

### Traditional SMC 

All Traditional SMC setups are pro-trend M15 with an M1 CHoCH (or BOS after a CHoCH).

| Tag | Description |
| --- | --- |
| `london sweep asia` | London sweeps the pullback side of Asia; M1 CHoCH in London |
| `frankfurt sweep continuation` | Frankfurt sweeps Asia + M1 CHoCH; M1 BOS entry during London |
| `frankfurt sweep reversal` | Frankfurt sweeps Asia; M1 CHoCH occurs in London |
| `lull continuation` | Lull sweeps London/Asia + M1 CHoCH; NY gives the continuation (M1 BOS) |
| `lull reversal` | Lull sweeps London/Asia; NY provides the M1 CHoCH |
| `ny continuation from london` | NY trade from a strong POI created between London open and NY open; M1 CHoCH |
| `ny sweep asia` | New York sweeps the pullback side of Asia; M1 CHoCH in NY |
| `ny sweep london` | New York sweeps the pullback side of London; M1 CHoCH in NY |

### Traditional SMC — new tag (create in TradeZella)

| Tag | Description |
| --- | --- |
| `london poi continuation` | No Asia sweep; London trade from a strong M15 POI with no M5 swing taken; M1 CHoCH |

### SLQ — tags (create in TradeZella)

All SLQ setups fade a single-side sweep with an M1 MSS; with or against M15.

**Every SLQ trade carries, in the Setups category:** exactly one setup tag, exactly one of `pro trend` / `counter trend`, and `pd swept` when it applies. SLQ trades carry **no** Trend (M15 phase), Point of Interest or Premium/Discount tags; those are SMC only. News, Execution Window, Session and Mistakes apply to every model.

| Tag | Variation |
| --- | --- |
| `slq london sweep asia` | London V1 — Asia taken during London |
| `slq frankfurt sweep asia` | London V2 — Asia taken in Frankfurt (05:00–07:00), M5 manipulation after London opens |
| `slq ny sweep london` | NY V1 — London taken during New York |
| `slq lull sweep london` | NY V2 — London taken in the Lull (10:00–12:00, between London and New York), M5 manipulation after NY opens |

| Context tag | Meaning |
| --- | --- |
| `pro trend` | The trade is in the direction of the M15 structure (SMC Engine table), whatever the phase. |
| `counter trend` | The trade is against the M15 structure direction, whatever the phase. |
| `pd swept` | The session sweep also took the previous day's high or low (PDH / PDL). A PWH / PWL alone does not count. Context only: it changes no rule and no star. |

### SMC 2.0 — new tag (create in TradeZella)

| Tag | Variation |
| --- | --- |
| `smc 2.0 m5 liquidation` | No dual sweep (one side swept allowed); M15 `trending`; strong M15 POI; M5 liquidation at the POI + M1 MSS |

### Outside the playbook

- `discretion` — a trade that deliberately breaks part of a model's rules (for example entering early without confirmation), or an idea outside the playbook. Full reasoning required in notes. **Max risk 0.5%.**
- It names the model it partly follows when there is one, or none (Ikram, 25 Nov 2026; replaces 24 Nov "has no model").
  - With a model, it is graded against that model's rules, its verdict reads "Discretionary" rather than "Rule break", and it carries that model's tags plus `discretion`. It is shown apart from the model's rule-following trades by default.
  - With no model, it carries `discretion` in Setups, plus News, Execution Window, Session and Mistakes (any mistake except `dual sweep violation`), and no Model, Trend, Point of Interest or Premium/Discount tags.
