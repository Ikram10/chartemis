# Design Proposal: Results-Hidden Grading (`#174` · Wave 2 N02)

13 Dec 2026 · Owner: Ikram · Author: Antigravity Neon (`gemini/results-hidden-grading-design`) · Status: **Proposal (awaiting Ikram's review and `H1`–`H4` decisions; lab build waits on `C04 #175`)**

Related: [Issue #174](https://github.com/Ikram10/chartemis/issues/174) · [Trader Review (12 Dec 2026)](../reviews/2026-12-12-codex-trader-review.md) (`W2`, `V2`, §6) · Prerequisite before `grade-panel.tsx` edits: **C04 (`#175`)** · Sequential coordination on `grade-panel.tsx`: **N04 (`#179`)** · Live wiring: **B01 (`#182`)**.

---

## 0. Goal & Scope

Add an **opt-in results-hidden grading mode** to Chartemis so traders can grade setup rules, tags, emotion, and 1–5 execution stars **before seeing net R, money P&L, or win/loss colours** — removing hindsight bias while preserving Chartemis's speed (`< 3 minutes` for 3 straightforward grades) and immutable grade snapshots (`non-negotiable 3`).

1. **Zero outcome leakage while hidden** — remove net R, net money, win/loss/breakeven colours, close time, snapshot R, outcome-scoped rule filtering, and ungraded queue R badges from the **rendered DOM** (not merely blurred or `opacity-0`), so neither eyes nor screen readers see the result prematurely.
2. **Airtight two-phase handling for outcome-dependent rules (`appliesTo !== "always"`)** — defer `winner` / `loser` / `breakeven` rules behind an outcome-independent count until reveal, then unlock and focus only the rules that apply before Save.
3. **Zero extra friction on standard models** — models whose rules are all `appliesTo: "always"` (including Ikram's `SLQ`, `Traditional SMC`, and `SMC 2.0` templates) still grade and save in one pass, with manual keyboard/click **Reveal result** (`V`) available anytime.
4. **Honest edge states** — handle wins, losses, breakevens, missing-R / no-stop trades (`12-oct`), discretionary trades, re-grades, empty queue (`AllGraded`), reload with zero flash, and Midnight & Marble at `1440px` and `375px`.
5. **Fix concrete baseline defects found during live inspection** (`D1`–`D3`) without colliding with Wave 3 `C04 (#175)`.

**Out of scope for this PR:** Zero app code edits, zero migrations, zero `docs/00-handoff.md` edits. After Ikram approves this proposal (`H1`–`H4`) and Codex lands `C04 (#175)`, Neon will build the fixture-only lab PR in Wave 5 (`grade-panel.tsx`, `grade-frame.tsx`, `keys.ts`, `lab/grading-lab.ts`, `lab/routes.ts`, `e2e/lab-grade.spec.ts`), followed by separate live wiring by the active backend owner (`B01 #182`).

---

## 1. Baseline Inspection Findings (`/lab/grade*` at `1440px` & `375px`, Midnight & Marble)

Inspected all six grading lab routes live on `http://localhost:3000` (`main` at `478e982d`) in both Midnight and Marble at `1440×900` and `375×812`.

### Baseline measurements

| Route | `1440×900` height | `375×812` height | Horizontal overflow | Key layout observation |
|---|---:|---:|---:|---|
| `/lab/grade` (19 Nov win) | `1873px` (`2605px` details open) | `4358px` (`5486px` details open) | `0px` | Left rail cards stack to `909px` (`> 868px` max-h), pushing `"The trade"` below the `900px` fold; at `375px`, `"The trade"` (`y=371..599`) sits **above the fold** before Model and rules. |
| `/lab/grade/12-oct` (missing stop / no R) | `1841px` | `4474px` | `0px` | `"The trade"` (`292px`) promoted above `Quick picks` on desktop (`y=432..724`); at `375px`, `"The trade"` (`340px`, `y=371..711`) places the `Initial stop` input (`y=641..673`) partially **behind** the `153px` sticky bottom bar (`y=659..812`). |
| `/lab/grade/9-nov` (loss `−1.05R`) | `1873px` | `4358px` | `0px` | Identical rhythm; terracotta `−1.05R` / `−$1,050.00` prominent above fold on mobile. |
| `/lab/grade/11-nov` (breakeven `−0.04R`) | `1873px` | `4358px` | `0px` | Neutral muted `−0.04R` / `−$40.00` (distinct colour from win/loss). |
| `/lab/grade/done` (`AllGraded`) | `900px` | `812px` | `0px` | Summary card prints no R/P&L, but the queue rail / chip strip still shows `+1.95R` on `19 Nov`. |
| `/lab/app-shell/backtest/mar/grading` | `1678px` | `2486px` | `0px` | At `1440px`, the `1040px` sheet covers the session table's `Exit` & `Net R` columns, while the dimmed left strip (`x=60..385`) still shows session `Net R after costs +5.13R`. |

### Header horizontal budget for the new controls
- **`1440×900` (`/lab/grade*`):** `556px`–`565px` of open space between the trade `<h1>` (`x=336..734`) and `Undo` + `?` (`x=1290..1401`) on one `52px` row — plenty of room for a calm **`Hide results`** switch/toggle with zero wrapping.
- **`1440×900` (backtest drawer):** `467px` free between `<h1>` and `Undo` + `?`.
- **`375×812` (`/lab/grade*`):** `<h1>` wraps to 2 lines (`60px`), and `Undo` + `?` sit on row 2 (`x=16..131`) with **`~213px` free** to the right edge — enough for a compact **`Hide results`** control on the same row without adding a third header row. (Inside the narrower backtest drawer at `375px`, `~121px` remains, so concise copy **`Hide results`** / **`Reveal`** is essential.)

### Every outcome leak & baseline defect audited in code

| # | Location | Observed behaviour today | Fix in N02 |
|---|---|---|---|
| **L1** | **Queue rail & mobile chips** (`grade-frame.tsx:74–108`) | Every queue item with R displays `formatR(r)` in `text-laurel` (win), `text-terracotta` (loss), or `text-muted-foreground` (breakeven), spoiling the current and upcoming trades. | While `hideResults` is ON, omit R and `rTone` completely on all **ungraded** queue items (`!(slug in saved)`). Keep `⚠ Stop needed` (data status, not outcome). Show `✓` + `formatR(r)` only after a trade is saved in this session. |
| **L2** | **`"The trade"` card — R & Net** (`grade-panel.tsx:740, 941–942`) | Shows `<RValue value={v.r} />` and `<span className={netTone}>{money(t.net, { signed: true })}</span>`. On `12-oct` (missing stop), `Net` still prints `+$1,040.00`, leaking that the trade won; typing a stop immediately reveals computed R + colour. | While `hiddenActive` (`hideResults && !revealed`), do **not** render R, Net, or win/loss colours into the DOM; render neutral `Hidden` (`text-muted-foreground`) in both slots. Typing a stop on a missing-R trade validates pre-trade stop direction and updates `Stop` + pre-trade risk-cap checks without revealing R/Net. |
| **L3** | **`"The trade"` card — Close time** (`grade-panel.tsx:955`) | `Time` prints `08:42–09:57` (`openTime–closeTime`), leaking hold duration (e.g. a 2-minute stop-out vs multi-hour runner). | While `hiddenActive`, change the label to **`Opened`** and render `openTime` (`08:42`) only; restore `Time` (`08:42–09:57`) on Reveal. Keep `Session` and `Window` (derived from `openTime` only). |
| **L4** | **Outcome-scoped rules & score total** (`grade-panel.tsx:448, 475, 503, 1110, 1170–1180`, `engine.ts:230, 339–395`) | Filtering rules by `r.appliesTo === v.outcome` (`winner` / `loser` / `breakeven`), running `autoResults()` on outcome-scoped rules, or including them in `v.score.total` immediately reveals whether the trade won, lost, or scratched. | While `hiddenActive`, evaluate grading UI with `effectiveOutcome = null`: only `appliesTo === "always"` rules are active, auto-checked, keyed, and counted (`"so far"` when outcome-scoped rules exist). Outcome-scoped rules stay held back behind an outcome-independent count until Reveal (§3). |
| **L5** | **`"What's saved with this grade"`** (`grade-panel.tsx:367–397, 1310–1314`) | Expanding `<SnapshotPreview>` prints `· +1.95R` (`line 374`) and labels non-matching outcome-scoped rules `N/A` (`line 384`). | While `hiddenActive`, omit `snapshot.r` (`Results hidden · shown on reveal or save`) and show every outcome-scoped rule as `After reveal` regardless of `v.outcome`. |
| **L6** | **Pre-attached trade screenshots** (`grade-panel.tsx:936`, `live-grading-provider.tsx:25`) | Live trades with existing post-trade screenshots display them expanded immediately, often showing TP/SL hits on the chart. | While `hiddenActive`, veil existing trade attachments behind a quiet toggle (`Screenshots hidden (N) · Show`) and auto-expand on Reveal (`H3`). Keep the paste/drop zone usable for entry charts. |
| **D1** | **Privacy mode colour leak (baseline bug)** (`grade-panel.tsx:740, 942`) | When `viewMode === "privacy"`, `money()` masks digits to `•••`, **but `netTone` still colours `•••` in `text-laurel` or `text-terracotta`**. | Set `netTone = undefined` whenever `viewMode === "privacy"` or `hiddenActive`. |
| **D2** | **Missing `breakevenR` prop (baseline bug)** (`grade-panel.tsx:941`) | `<RValue key="r" value={v.r} />` omits `breakevenR={t.breakevenR}`, falling back to default `±0.1R` even on accounts with a custom band. | Pass `breakevenR={t.breakevenR}` to `<RValue>` (matching `grade-frame.tsx:78`). |
| **D3** | **Mobile `375px` queue squeeze & `12-oct` stop overlap** (`grade-frame.tsx:60–68`, `grade-panel.tsx:974–1012`) | Below `xl`, `"2 to grade"`, the `<ol>` chip list, and `"Practice on the month"` share one flex row, squeezing `<ol>` to `~102px` wide. On `12-oct` at `375px`, `Initial stop` (`y=641..673`) sits partially behind the `153px` sticky bottom bar. | Below `xl`, place the count + `Practice` button on one top row above a full-width horizontal chip strip (`w-full`). Add `scroll-mb-44` to the stop input so focus/scroll always clears the sticky bottom bar. |

---

## 2. Mode Controls, State Machine & Layout (`1440px` & `375px`)

### Opt-in control placement
- **Default:** **OFF** (opt-in, preserving the existing default grading experience unchanged for traders who do not enable it).
- **Control:** A quiet **`Hide results`** switch (`<Switch>` + `<label>`, matching the existing `Discretionary` toggle pattern in `grade-panel.tsx:1077–1080`) placed in the **`GradePanel` header action cluster**, directly left of `Discard draft` / `Undo` / `?` (`aria-keyshortcuts="h"` — never printed as a keycap in the UI; documented in `?` `<ShortcutSheet>`).
  - Why in the header action cluster? It controls both the queue rail (`grade-frame.tsx`) and the panel (`grade-panel.tsx`), sits immediately visible above the fold on both `1440px` and `375px`, fits inside the measured `556px` (desktop) / `213px` (mobile) header gap without adding a new row, and never competes with the primary Save button or C04's rule-completion controls.
  - Because `GradeFrame` (queue rail) and `GradePanel` share the mode state, lift `hideResults` / `setHideResults` into `useGrading` (or `GradingContext`) so toggling `Hide results` updates the queue rail and panel atomically.

### Desktop (`1440×900`) layout — Hidden vs Revealed

```text
┌───────────────────┬──────────────────────────────────────────────────────────────────────┐
│ QUEUE RAIL (xl+)  │ Grade trades · 1 of 2                                                │
│ 2 to grade        │ Thu, 19 Nov 2026 · EUR/USD short       [○ Hide results] [Undo] [?]   │
│ ┌───────────────┐ ├──────────────────────────────┬───────────────────────────────────────┤
│ │ EUR/USD · Sh  │ │ SCORE & VERDICT (sticky)     │ [SLQ] [Trad SMC] [SMC 2.0]  [○ Disc.] │
│ │ 19 Nov · 08:42│ │ (ring) 0/5  Not fully graded │                                       │
│ └───────────────┘ │ 0 of 5 sections              │ ┌───────────────────────────────────┐ │
│ ┌───────────────┐ │ (C04 next-rule / Save flow)  │ │ Context & Window      Graded sec. │ │
│ │ EUR/USD · Lo  │ ├──────────────────────────────┤ │ Inside execution window  [✓ Met]  │ │
│ │ ⚠ Stop needed │ │ QUICK PICKS                  │ │ News rules respected     [M|X|N/A]│ │
│ │ 12 Oct · 07:17│ │ Setups · SLQ trend           │ │ ...                               │ │
│ └───────────────┘ │ Emotion · Execution (1–5 ★)  │ └───────────────────────────────────┘ │
│                   ├──────────────────────────────┤                                       │
│ [Practice month]  │ Screenshots hidden (1) [Show]│ ┌───────────────────────────────────┐ │
│                   ├──────────────────────────────┤ │ Management            Graded sec. │ │
│                   │ THE TRADE   [Reveal result]  │ │ No breakeven before target [M|X]  │ │
│                   │ R          Net      Entry    │ │ ───────────────────────────────── │ │
│                   │ Hidden     Hidden   1.08425  │ │ 2 result-dependent rules          │ │
│                   │ Stop       Target   Opened   │ │ Shown after you reveal the result │ │
│                   │ 1.08525    1.08225  08:42    │ └───────────────────────────────────┘ │
│                   │ Session    Window            │                                       │
│                   │ London     8–9am             │ ▸ What's saved with this grade        │
└───────────────────┴──────────────────────────────┴───────────────────────────────────────┘
  * When a trade has been saved in this session, its queue row gains: ✓ EUR/USD · Sh  +1.95R
  * On Reveal: "The trade" restores R (+1.95R), Net (+$1,950.00), Time (08:42–09:57),
    expands screenshots, and unlocks matching outcome-scoped rules (focusing the first one).
```

### Mobile (`375×812`) layout — Hidden state

```text
┌────────────────────────────────────┐
│ 2 to grade        [Practice month] │  ← Row 1: count + Practice (fixes D3 squeeze)
│ [EUR/USD · Sh 19 Nov] [12 Oct ⚠ ] │  ← Row 2: full-width scrollable chips (no R!)
├────────────────────────────────────┤
│ Grade trades · 1 of 2              │
│ Thu, 19 Nov 2026 ·                 │
│ EUR/USD short                      │
│ [Undo] [?]        [● Hide results] │  ← Fits in 213px gap, ≥40px touch targets
├────────────────────────────────────┤
│ Screenshots hidden (1)     [Show]  │  ← Compact 44px bar (H3)
├────────────────────────────────────┤
│ THE TRADE         [Reveal result]  │  ← Above fold, ZERO outcome/R/colour leak!
│ R         Hidden   Net    Hidden   │
│ Entry     1.08425  Stop   1.08525  │
│ Target    1.08225  Opened 08:42    │
│ Session   London   Window 8–9am    │
├────────────────────────────────────┤
│ [SLQ] [Trad SMC] [SMC 2.0]  [Disc] │
│ Context & Window ...               │
│ ...                                │
│ Management                         │
│   2 result-dependent rules ·       │
│   Shown after you reveal           │
├────────────────────────────────────┤
│ STICKY BOTTOM BAR                  │
│ [C04 next rule / tags]             │
│ (ring) 0/5   [Reveal / Save & next]│  ← Becomes "Reveal to finish" when outcome
└────────────────────────────────────┘     rules are pending; else Save & next (H2)
```

### State machine (`hideResults` × `revealed` × `hasOutcomeRules`)

| State | `hideResults` | `revealed` | Queue rail (ungraded / saved) | `"The trade"` card | Outcome-scoped rules (`appliesTo !== "always"`) | Primary action once Phase 1 is complete |
|---|---|---|---|---|---|---|
| **Standard (default)** | `false` | — | Shows `R` + `rTone` (or `Stop needed`) | Full `R`, `Net`, `Time`, screenshots | Filtered by `v.outcome` immediately (unchanged) | **`Save & next`** / **`Save`** |
| **Hidden · Phase 1 (no outcome rules)** | `true` | `false` | Ungraded: no `R`; Saved: `✓` + `R` | `R: Hidden`, `Net: Hidden`, `Opened` only, screenshots veiled, **`Reveal result`** outline button | None in model | **`Save & next`** / **`Save`** directly (`H2 = A`, preventing post-reveal hindsight edits; manual **`Reveal result`** available anytime) |
| **Hidden · Phase 1 (has outcome rules)** | `true` | `false` | Ungraded: no `R`; Saved: `✓` + `R` | Same as above | Held back behind neutral model count (`N result-dependent rules · shown after reveal`); excluded from `v.score.total`, `allMet`, and `autoResults` | **`Reveal to finish`** (transitions to Phase 2 and focuses first unlocked outcome-scoped rule; saving is blocked until unlocked rules are graded) |
| **Revealed · Phase 2** | `true` | `true` | Current trade & saved trades show `R`; **other ungraded queue trades stay hidden** | Full `R`, `Net`, `Time`, screenshots expanded; quiet muted label **`Result revealed`** (with **`Hide again`** only if no outcome-scoped rules exist — once outcome rules unlock, stay revealed so unlocked rules never vanish mid-edit) | Matching `r.appliesTo === v.outcome` rules unlocked & required; non-matching rules omitted (`N/A` in snapshot) | **`Save & next`** / **`Save`** |
| **After Save → Next trade** | `true` | resets to `false` | Just-saved trade shows `✓` + `R`; next trade starts hidden | Next trade opens completely hidden; quiet dismissible/non-blocking status line on the new trade (or `aria-live`): `Saved 19 Nov · +1.95R · Within the rules` (`H2 = A`) | Reset for next trade | Starts in Phase 1 |

---

## 3. Outcome-Dependent Rules (`appliesTo !== "always"`) & Auto-Checks

### Exact core semantics verified
- `AppliesTo` (`packages/core/src/models/types.ts:13–20`): `"always" | "winner" | "loser" | "breakeven"`.
- `AutoCheck` (`packages/core/src/models/types.ts:45–51`): `"stop" | "risk-cap" | "window"` — **all three evaluate pre-trade facts only** (usable stop present, risk % ≤ cap, opened inside execution window). None depend on exit price or net R.
- **Core already provides the exact deferral primitive:** `waitsForOutcome(rule, outcome)` (`packages/core/src/models/grade-input.ts:24`), `gradable(rule, outcome, results)` (`lines 31–35`), `allMet(model, results, outcome)` (`lines 38–43`), and `gradeView`'s `pendingIds` (`apps/web/src/lib/grading/engine.ts:347–365`).

### How Phase 1 prevents indirect outcome leakage
1. **`effectiveOutcome = hiddenActive ? null : v.outcome`:**
   - All Phase 1 UI queries (`keyedRules`, `allMet` / `markRest`, `navigable` groups, `ScoreRing`, section fold eligibility, and `C04`'s next-unanswered-rule jump) use `effectiveOutcome` rather than `v.outcome`.
   - `autoResults()` (`engine.ts:230`): when `hiddenActive` is true, pre-fill `autoCheck` rules **only** where `rule.appliesTo === "always"`. Once the trader reveals the trade, run `withFreshAuto` so any newly unlocked outcome-scoped rule with an `autoCheck` populates cleanly without touching rules the trader already set.
2. **Outcome-independent placeholder copy (zero leakage):**
   - Suppose a model's `Management` section has 2 rules with `appliesTo: "winner"` and 1 rule with `appliesTo: "loser"` (`3` total outcome-scoped rules in that section).
   - While `hiddenActive`, **every trade** (win, loss, breakeven, or missing-R) displays the exact same neutral row inside `Management`:
     - `3 result-dependent rules · shown after you reveal the result`
   - Never print `"winner rule"` or `"loser rule"`, and never display the *matching* count (`2` vs `1`) before reveal — only the **model's fixed total** of `r.kind !== "info" && r.appliesTo !== "always"` rules in that section!
   - If a whole section contains **only** outcome-scoped rules, the section card still renders its heading and that single neutral placeholder row, never disappearing on losses and appearing on wins.
3. **Score & verdict honesty in Phase 1:**
   - When the model has outcome-scoped rules (`hasOutcomeRules === true`) and `hiddenActive`:
     - `ScoreRing` and `scoreText` count only the graded sections/rules decidable in Phase 1, appending **`so far`** (matching existing `grade-panel.tsx:807`), and `verdict` stays `Not fully graded` (`open`) unless a hard rule or risk cap is already broken (`Rule break`) or `Discretionary` is on.
     - The status line reads **`Reveal the result to grade result-dependent rules`** once all Phase 1 rules, stop, hard-rule reasons, and required tags are done (never saying `"ready to save"` prematurely).
   - When the model has **no** outcome-scoped rules (`hasOutcomeRules === false`):
     - Every rule in the model is decidable in Phase 1, so `ScoreRing`, `verdict`, A+ laurel, and `"ready to save"` work with full precision while results remain hidden!
4. **What happens on Reveal when outcome-scoped rules exist:**
   - Clicking **`Reveal to finish`** (or **`Reveal result`** / pressing `V`) flips `revealed = true`.
   - **Edge case — 0 rules match this outcome:** Suppose a model has 1 `winner`-only rule and the trade turns out to be a **loss** (`v.outcome === "loser"`). On reveal, that `winner`-only rule is omitted (`N/A` in snapshot), `0` new rules need input, the `aria-live` region announces `"Result revealed: −1.05R, −$1,050.00. No result-dependent rules apply to this loss — ready to save."`, and the primary CTA becomes **`Save & next`**.
   - **Edge case — 1+ rules match this outcome:** Only the matching rules appear (with a subtle neutral pill `Result-dependent` on each newly unlocked row so the trader immediately sees what was added), focus moves to the **first unlocked rule's radiogroup**, and the page scrolls it smoothly into view (`block: "center"`, respecting `prefers-reduced-motion`).
   - **No silent tampering check:** Execution stars and Phase 1 rules remain editable (in case the trader genuinely misread an entry), never locked behind an error wall, while the two-phase separation naturally encourages finishing execution rating before reveal.
5. **Re-grading a previously graded trade (`t.previous`):**
   - If `hideResults` is ON when opening an already-graded trade, the trade opens in **hidden** state so the trader can re-audit unbiased, while keeping their saved `draft.results` intact (outcome-scoped answers remain preserved in `draft.results` and reappear when revealed).
   - If `t.previous.changedSince` is true (stop/closes edited since graded), the existing header banner (`grade-panel.tsx:894`) still reminds the trader to re-check outcome-dependent rules after reveal.

---

## 4. Complete Edge-State & Empty-State Matrix

Every state below must be verified in Midnight and Marble at `1440px` and `375px`:

| State | Queue rail / chip | `"The trade"` card | Rules & Tags | Reveal / Save behaviour |
|---|---|---|---|---|
| **Win (`19-nov`, `+1.95R`)** | `EUR/USD · Short` / `19 Nov · 08:42` (no R, no laurel) | `R: Hidden` · `Net: Hidden` · `Opened: 08:42` · Entry/Stop/Target/Session/Window visible · `[Reveal result]` | All `always` rules gradable; outcome-scoped rules (if any) held back behind model count. | `H2 = A`: `Save & next` saves directly (or `Reveal to finish` if outcome-scoped rules exist). Reveal shows `+1.95R` (laurel) + `+$1,950.00` (laurel, or `•••` neutral in privacy) + `08:42–09:57`. |
| **Loss (`9-nov`, `−1.05R`)** | `EUR/USD · Short` / `9 Nov · 08:42` (identical to Win!) | Identical hidden layout & neutral ink — zero visual difference from Win or Breakeven. | Identical Phase 1 rules. | Reveal shows `−1.05R` (terracotta) + `−$1,050.00` (terracotta, or `•••` neutral in privacy). |
| **Breakeven (`11-nov`, `−0.04R`)** | `EUR/USD · Short` / `11 Nov · 08:42` (identical!) | Identical hidden layout & neutral ink. | Identical Phase 1 rules. | Reveal shows `−0.04R` (muted, using `t.breakevenR`) + `−$40.00` (neutral ink). |
| **Missing stop / No R (`12-oct`)** | `EUR/USD · Long` · `⚠ Stop needed` (data status, not outcome) | `R: Hidden` · `Net: Hidden` (never `+$1,040.00`!) · `No stop` & `Data quality` flags · `Initial stop (needed for R)` input promoted & visible. | Phase 1 `always` rules gradable. Typing valid stop `1.11979` updates `Stop`, validates pre-trade side, checks risk cap, shows `"Stop set · R hidden until reveal"` — **never** leaks `+1.76R` or green! | Save blocked (`NO_OUTCOME`) until valid stop is typed. Once stop is valid: behaves like Win/Loss/BE above. If revealed *before* typing stop: `Net` reveals in **neutral ink** (Q78), `R` stays `—`, Save stays blocked until stop is typed. |
| **Privacy mode + Hide results** | Same (no R) | `R: Hidden` · `Net: Hidden`. On Reveal: `R` reveals (with `rTone`), `Net` stays `•••` in **neutral ink** (fixing `D1`, Q49). | Risk-cap warning masks `%` to `•••` as today. | Both protections compose cleanly with zero colour leak. |
| **Discretionary trade** | Same (no R) | Same hidden state; risk-cap warning stays ochre (`text-warn`, Q120). | Verdict reads `Discretionary`; hard-rule misses stay non-crimson. | Same Reveal/Save behaviour; outcome-scoped rules still unlock on reveal if the model defines any. |
| **Reload while hidden** | `Hide results` stays ON from first paint (zero SSR flash, `H1 = A`). | Starts `revealed = false`; `R`/`Net` never flash on reload. | Draft rules, reasons, tags, emotion, execution stars, and stop text rehydrate from local + server `grading_drafts` unchanged (`use-draft-sync.ts`). | Ready to continue grading; any previously answered outcome-scoped rule answers stay intact in `draft.results` and show once revealed. |
| **Empty queue / All graded (`/grade/done`)** | All session rows are saved (`✓` + `R`). | N/A (`AllGraded` card). | N/A. | `AllGraded` stays strictly process-first (`N of M within the rules · K A+`, `Close the day` primary) — never turns into a profit scoreboard. When queue starts empty (`0` ungraded), `Hide results` toggle does not render on the empty state. |

---

## 5. Keyboard, Accessibility & Visual Token Spec (Midnight & Marble)

### Keyboard interaction (no visible keycaps — `design-direction.md` & `AGENTS.md` §6)
- **`H`** (`aria-keyshortcuts="h"`): Toggles **`Hide results`** ON/OFF from anywhere inside the grading panel (ignored while typing in an input, matching `isTypingTarget` in `keys.ts:21–25`).
- **`V`** (`aria-keyshortcuts="v"`): Reveals the current trade's result when `hideResults` is ON and `!revealed`. (Note: **`R` is already bound to Execution stars** at `keys.ts:10` and `grade-panel.tsx:714` — never rebind `R`!)
- **`Enter`**: Keeps its existing role — triggers the primary action (`Save & next` when ready, or `Reveal to finish` when Phase 1 is complete and outcome-scoped rules await reveal).
- **`?` (`<ShortcutSheet>`)**: Add two rows to `GRADE_KEYS` in `apps/web/src/components/grading/keys.ts`:
  - `H` — `Hide or show trade results`
  - `V` — `Reveal this trade's result (when hidden)`
- **Backtest drawer `Escape` layering (`session-grading.tsx:139–153`)**: N02 adds zero modal dialogs or popovers, so `Escape` keeps its exact three-stage behaviour (close `?` shortcuts → return focus to panel → close drawer).

### Screen-reader & DOM anti-leak contract
1. **Strict DOM omission while hidden:** Never render `formatR(r)`, `money(t.net)`, `closeTime`, or `rTone` / `netTone` in the DOM (not `blur`, not `opacity-0`, not `sr-only`, not `title` / `aria-label`) while `hiddenActive` is true.
2. **Accessible labels:**
   - Header toggle: `<Switch id="hide-results" checked={hideResults} ... aria-keyshortcuts="h" />` with visible `<label htmlFor="hide-results">Hide results</label>` (or `aria-pressed` button).
   - Reveal button inside `"The trade"` card: `<Button variant="outline" size="sm" aria-keyshortcuts="v">Reveal result</Button>` (or `Reveal to finish` in the primary action slot when outcome-scoped rules block Save).
   - Queue items while hidden: accessible name reads `"EUR/USD · Short, Thu, 19 Nov 2026 · 08:42, to grade"` — zero R spoken.
   - Live announcements (`aria-live="polite"` via `say(...)`):
     - Toggle ON: `"Results hidden. Net R, money and outcome colours stay hidden until you reveal or save."`
     - Toggle OFF: `"Results shown."`
     - Reveal: `"Result revealed: +1.95R, +$1,950.00."` (respecting privacy mode: `"Result revealed: +1.95R, money hidden."`; missing R: `"Result revealed: no R yet, +$1,040.00."`), appending `"N result-dependent rules unlocked."` when applicable.
3. **Focus management on Reveal:**
   - If outcome-scoped rules unlocked (`unlockedCount > 0`): focus moves to the first unlocked rule's active radio button and scrolls it into view (`scrollIntoView({ block: "center" })`).
   - If `unlockedCount === 0`: focus moves to `"The trade"` section heading/card (with `tabIndex={-1}` and no disruptive scroll if already visible) or returns cleanly to panel root, so keyboard shortcuts (`1–9`, `A`, `S`, `E`, `R`, `Enter`) continue working immediately.

### Midnight & Marble token discipline
- **Tokens only — zero raw hex.**
  - Hidden placeholders (`Hidden`, `2 result-dependent rules · shown after reveal`): `text-muted-foreground` on `card-surface` / `bg-raised` (≥ 4.5:1 WCAG AA in both Midnight and Marble).
  - **`Hide results` active indicator:** Use the existing `<Switch>` component tokens (never decorative brass fills; gold/brass stays strictly for primary action, active nav, focus ring in Midnight, and A+ laurel per `design-direction.md` §5.1). Focus ring stays brass in Midnight and moonlight in Marble.
  - **`Reveal result` button:** `variant="outline"` inside `"The trade"` card (secondary, quiet). Only when Phase 1 is complete and outcome-scoped rules are the sole remaining gate does **`Reveal to finish`** take the single `variant="default"` primary button slot (replacing `Save & next` until revealed — strictly **one primary action** at a time).
  - **Warnings (`Stop needed`, `No stop`, save problems):** Ordinary foreground text + ochre `⚠` (`text-warn`), never ochre words (`design-direction.md` §5.1).
  - **Execution stars (`ExecutionStarsPicker`):** Remain moonlight filled / muted outline (never gold), and now work truly blind while `Hide results` is ON!
  - **Colour-blind mode (`V1.1 P1-12`):** Revealed R and Net continue to inherit `--color-laurel` / `--color-terracotta` tokens automatically and always carry explicit `+`/`−` signs.
  - **Typography:** Inter tabular figures only; prices (`Entry`, `Stop`, `Target`) remain `font-mono` (JetBrains Mono).
  - **Touch targets (`375px`):** `Hide results` switch label, `Reveal result` button, `Screenshots hidden · Show` button, and queue chips all meet `min-h-10` (`40px`) on `max-sm` with `0px` horizontal overflow.

---

## 6. Sequencing & Clean Boundary with `C04 (#175)` and `N04 (#179)`

Per `docs/agent-workflow.md`, edits to `apps/web/src/components/grading/grade-panel.tsx` are strictly serialised:

1. **Wave 2 (this PR — docs only):** `N02 (#174)` proposal opens while Codex works on Wave 2 `C03 (#173)`. Zero code overlap.
2. **Wave 3 — Codex `C04 (#175)` lands first on `grade-panel.tsx`:**
   - Prioritises the next unanswered applicable rule above secondary bulk marking (`Mark all N met`), updates `actions()` and the mobile sticky bottom bar, and adds `lab-grade.spec.ts` coverage.
3. **Wave 4 — Neon `N04 (#179)` proposal** designs cross-device resumable mobile review (`grade-panel.tsx` + `draft-conflict.tsx` + Today) on top of `C04` and this `N02` design.
4. **Wave 5a — Neon `N02 (#174)` fixture-only lab PR (after Ikram approves this proposal AND `C04` merges):**
   - Composes cleanly on top of `C04`: `C04`'s "next unanswered rule" simply reads `effectiveOutcome` (`hiddenActive ? null : v.outcome`), so in Phase 1 it walks only `appliesTo === "always"` rules and after Reveal it jumps directly to the newly unlocked outcome-scoped rule!
   - Keeps `N02` UI controls cleanly separated from `C04`'s rule-completion controls (header toggle, queue rail masking, `"The trade"` card + screenshot veil, deferred rule placeholder, and `"What's saved"` redaction).
5. **Wave 5b — Active backend owner (`B01 #182`) live wiring PR** after Ikram approves the `/lab/grade` preview.

---

## 7. Planned Wave 5 Lab Scope & Live Wiring Handoff

### Fixture-only Lab PR (Neon — after proposal approval & `C04 #175`)
- **Pure helpers & store (`apps/web/src/lib/grading/engine.ts`):**
  - Add optional `hideResults` preference state + ephemeral `revealed: Record<string, boolean>` map (resetting on save/reset) and pure helper `gradeView(..., { hideResults, revealed })` (or `effectiveOutcome` derivation + `outcomeScopedCount(group)` + `hasOutcomeScopedRules(model)`).
  - Ensure `autoResults()` skips `appliesTo !== "always"` rules while hidden and populates them via `withFreshAuto` on reveal.
- **UI components:**
  - `apps/web/src/components/grading/grade-frame.tsx`: Hide R + `rTone` on ungraded queue rows while `hideResults` is ON; stack queue count + `Practice` button above full-width chip strip below `xl` (`D3`).
  - `apps/web/src/components/grading/grade-panel.tsx`: Header `Hide results` toggle (`H`), `"The trade"` masked state + `Reveal result` (`V`), `Opened` time masking, `SnapshotPreview` redaction, deferred outcome-scoped rule placeholder & reveal focus transition, privacy `netTone` fix (`D1`), `<RValue breakevenR={t.breakevenR} />` fix (`D2`), stop-input mobile `scroll-mb-44` (`D3`), and veiled screenshots (`H3`).
  - `apps/web/src/components/grading/keys.ts`: Register `H` and `V` in `GRADE_KEYS`.
- **Lab fixtures & routes (`apps/web/src/lab/grading-lab.ts`, `apps/web/src/app/lab/grade/**`, `apps/web/src/lab/routes.ts`):**
  - Keep all existing canonical routes and `FIXTURE_TRADES` untouched.
  - Add explicitly labelled lab preview routes (both Midnight & Marble, `1440px` and `375px`):
    - `/lab/grade/19-nov/hidden` (win, results hidden — standard model, zero outcome-scoped rules)
    - `/lab/grade/9-nov/hidden` (loss, results hidden — visually identical to win while hidden)
    - `/lab/grade/11-nov/hidden` (breakeven, results hidden)
    - `/lab/grade/12-oct/hidden` (missing stop / no R, results hidden — `Net` hidden, `Initial stop` input usable without leaking R)
    - `/lab/grade/19-nov/hidden-scoped` (labelled sample variant adding 1 `winner`-scoped rule and 1 `loser`-scoped rule to `Management` to preview Phase 1 deferral → `Reveal to finish` → Phase 2 unlock!)
    - Mobile captures: `/lab/grade/19-nov/hidden?w=375` and `/lab/grade/12-oct/hidden?w=375`.
- **Verification (`apps/web/e2e/lab-grade.spec.ts` + `apps/web/src/lib/grading/engine.test.ts`):**
  - Unit tests: `effectiveOutcome` deferral, `autoResults` non-leakage on outcome-scoped rules, outcome-independent section counts, missing-stop stop entry keeping R hidden, `SnapshotPreview` redaction.
  - Playwright tests (Midnight & Marble, `1440px` & `375px`):
    - Wins (`19-nov`), losses (`9-nov`), breakeven (`11-nov`), and missing R (`12-oct`) render **zero** R, Net, close time, or win/loss colour in the DOM while hidden.
    - Keyboard `H` toggles mode, `V` reveals and announces via `aria-live`, focus moves to first unlocked outcome-scoped rule when present.
    - Hard reload preserves `Hide results = ON` without exposing results (`H1`).
    - Accessible labels, `aria-keyshortcuts`, and axe WCAG 2.1 AA pass with 0 violations in both themes.

### Live Wiring Handoff (Active backend owner — `B01 #182`, after lab preview approval)
**No database migration is required** (under recommended `H1 = A`; `grading_drafts` keeps its exact 8-field `GradeDraft` JSON payload). The active backend owner wires:
1. **Preference persistence (`H1 = A`):**
   - Read the non-sensitive `chartemis_grade_hide_results` cookie in `apps/web/src/app/(app)/grade/layout.tsx` (and `/backtest/[session]/grade/[id]` / session page if `H4 = A`), passing `initialHideResults` into `LiveGradingProvider` so the very first SSR render hides results with **zero flash of R/colour on reload**.
   - On toggle change, write both `document.cookie` (`Path=/; Max-Age=31536000; SameSite=Lax`) and `localStorage["chartemis.grade.hideResults"]`.
2. **Live attachment gallery veil (`H3 = A`):**
   - Pass `hiddenActive` (or wrap `src.attachments(slug)` inside `GradePanel`) so `AppAttachmentGallery` (`live-grading-provider.tsx:25`) renders behind the quiet `Screenshots hidden (N) · Show` disclosure while hidden and expands on Reveal (passing `attachmentCount` from the existing `attachments` query or letting `AppAttachmentGallery` accept a `veiled` prop so no extra storage/signed-URL requests fire while veiled!).
3. **Update `docs/00-handoff.md` and `docs/design/design-direction.md`** once live wiring merges.

---

## 8. Decisions Needed from Ikram (`H1`–`H4`)

Please confirm or pick options for these four choices before the Wave 5 lab build:

| # | Decision | Options | Recommendation |
|---|---|---|---|
| **H1** | **Preference persistence & reload behaviour** | **A.** Browser cookie + `localStorage` (`chartemis_grade_hide_results`, zero migration, zero SSR flash on hard reload); per-trade `revealed` resets to hidden on reload/next trade.<br>**B.** `localStorage`-only (no cookie read in layout; requires client hydration veil).<br>**C.** Store `hide_results` on user profile in Supabase (syncs across devices; requires a small migration in Wave 5). | **Option A** — zero migration, zero SSR flash on reload, and safe-by-default reload behaviour. |
| **H2** | **Save flow when a model has NO outcome-scoped rules** *(default `SLQ`, `Trad SMC`, `SMC 2.0`)* | **A.** Allow direct **`Save & next`** (`Enter`) while hidden (locks out hindsight bias, keeps 3 grades `< 3 min`), show the saved trade's `✓ +1.95R` in the queue + a quiet status line on the next trade, and keep manual **`Reveal result`** (`V`) available anytime.<br>**B.** Force a two-step **`Reveal result`** → **`Save & next`** pause on every trade, even with zero outcome-scoped rules. | **Option A** — prevents post-reveal hindsight edits to Execution stars and keeps grading fast. *(Models WITH outcome-scoped rules always use two-phase Reveal → finish → Save.)* |
| **H3** | **Pre-attached trade screenshots while hidden** | **A.** Veil existing attachments behind a compact **`Screenshots hidden (N) · Show`** toggle while hidden (auto-expands on Reveal); keep paste/drop open for entry charts.<br>**B.** Keep existing screenshots always expanded while hidden. | **Option A** — prevents post-trade TP/SL chart screenshots from spoiling the outcome while keeping 1-click access when needed. |
| **H4** | **Backtest grading scope (`SessionGrading` drawer & `/backtest/[session]/grade/[id]`)** | **A.** Offer the same **`Hide results`** toggle inside `GradePanel` everywhere (live `/grade` + backtest grading), noting that the session table outside the drawer is outside N02's scope.<br>**B.** Show **`Hide results`** on live `/grade` only (omit when `onSaved` / `src.returnPath` is set). | **Option A** — consistent grading panel for traders who use `"Save, grade later"` in backtest sessions, with zero extra code duplication. |
