# Design Proposal: Focused Weekly Behavioural Review (`#172` · Wave 1 N01)

13 Dec 2026 · Owner: Ikram · Author: Antigravity Neon (`gemini/weekly-review-design`) · Status: **Proposal (decisions `W1`–`W5` confirmed; awaiting PR #185 merge and `C03`/`C05` before Wave 3 `/lab/*` build)**

Related: [Issue #172](https://github.com/Ikram10/chartemis/issues/172) · [Trader Review (12 Dec 2026)](../reviews/2026-12-12-codex-trader-review.md) (`S1`, `S2`, `W2`, `W3`, §5 #2) · Dependencies before shared UI edits: **C03 (`#173`)** and **C05 (`#176`)** · Related sample-count alignment: **C01 (`#170`)**.

---

## 0. Goal & Scope

Turn the existing Weekly Review (`/review` and `/lab/review`) into a **focused, under-5-minute behavioural review** anchored in concrete trade evidence rather than abstract counts alone:

1. **Close last week's loop** — keep previous week's watched rule visible at the top with clear pass/miss progress and direct evidence when missed.
2. **Surface up to three concrete trade examples** — **Profitable rule break**, **Disciplined loss**, and **Recurring mistake** — drawn deterministically from stored snapshots, with direct links to each trade's **grade**, **note**, and **screenshots**.
3. **Skip absent categories** — never draw empty placeholder boxes for categories that did not occur that week.
4. **Handle zero-trade, incomplete-grade, and low-sample weeks honestly** — preserve no-trade journal credit, flag ungraded trades without blocking review, and align with `C01`/`C03`/`C05` population and cost labels.
5. **Fix responsive & interaction friction found in live `/lab/review` inspection** across Midnight & Marble at `1440px` and `375px`.

**Out of scope for this PR:** No code edits, no live data loaders, no trading math changes, no migrations, and no edits to `docs/00-handoff.md`. After Ikram approves this proposal and Codex completes `C03 (#173)` and `C05 (#176)`, Neon will build the fixture-only lab PR in Wave 3 (`week-review.tsx`, `lab/review-data.ts`, `lab/routes.ts`, `e2e/lab-review.spec.ts`), followed by separate live wiring by the active backend owner in Wave 5 (`B01 #182`).

---

## 1. Baseline Inspection Findings (`/lab/review` at `1440px` & `375px`, Midnight & Marble)

Inspected all existing lab states live on `http://localhost:3000/lab/review*` (`/lab/review`, `/lab/review/2026-11-02`, `/lab/review/2026-11-09/new`, `/lab/review/2026-11-02/new`, `/lab/review/2026-10-26`) in both Midnight and Marble.

### Baseline measurements

| Route | `1440×900` height | `375×812` height (Midnight / Marble) | Horizontal overflow |
|---|---:|---:|---:|
| `/lab/review` (9 Nov, saved) | `1011px` | `2021px` / `2023px` | `0px` |
| `/lab/review/2026-11-02` (2 Nov, saved + rule break) | `1271px` | `2282px` / `2284px` | `0px` |
| `/lab/review/2026-11-09/new` (9 Nov, unsaved form) | `1011px` | `2152px` / `2152px` | `0px` |
| `/lab/review/2026-11-02/new` (2 Nov, unsaved form) | `1271px` | `2413px` / `2413px` | `0px` |
| `/lab/review/2026-10-26` (26 Oct, quiet/zero trades) | `900px` (bottom `747px`) | `1548px` / `1548px` | `0px` |

### Concrete gaps & UX defects found

| # | Area | Observed behaviour today | Fix in this proposal |
|---|---|---|---|
| **F1** | **No trade-level behavioural spotlight** | `Rules you missed` shows aggregate rule bars and `Rule breaks and mistakes` lists losing rule breaks, but profitable rule breaks (`Broke rules · won`), disciplined losses (`Kept rules · lost`), and recurring mistake trades have no dedicated spotlight with note/screenshot links. | Add **`Trades to look at`** card (max 3 slots, absent slots skipped) directly below `The week` (§3). |
| **F2** | **Metric contradiction (`Days on plan` vs `Rule break`)** | On `2026-11-02`, `Tue 3 Nov` shows `✓ Progress rules kept` and `Days on plan: 5 of 5` directly above `3 Nov · EUR/USD short · Rule break`. | Harmonise `The week` stats and day legend with **C03 (`#173`)**: `Daily checks met` + `Journaled days` kept explicitly separate from trade-level adherence (`All rules kept` / `Passed model` / `Rule break`) (§2 & §6). |
| **F3** | **Mobile `375px` Friday orphan tile** | `DayStrip` uses `grid-cols-2 sm:grid-cols-5`, putting Mon–Thu in 2×2 and stranding `Fri` alone on row 3 (`~315px` tall). | Below `sm`, render a compact 5-row weekday list (`Mon`–`Fri`, 1 row per day, full precision, ~`215px` tall, zero orphan) (§7). |
| **F4** | **Mobile `375px` Net hero wrapping** | When `The week` header wraps at `375px`, the `Net` label and `+3.03R` hero sit right-aligned inside a narrow block, reading awkwardly detached. | Use `items-start sm:items-end` on the Net block so it aligns cleanly with the card title on `< sm` (§7). |
| **F5** | **Mobile `375px` `InfoTip` overlaps sticky header** | Opening `"How rule cost is worked out"` when `Rules you missed` sits near the top of a `375px` screen places the tooltip at `y=31px`, covering the sticky top `<header>`. | Add top collision padding (`collisionPadding={{ top: 64, right: 12, bottom: 12, left: 12 }}`) / bottom-flip priority so tooltips stay clear of the sticky app bar (§7). |
| **F6** | **Mobile `375px` `LowSamplePill` tap disclosure** | `LowSamplePill` uses hover/focus `<Tooltip>` without tap-to-pin (`sample-size.tsx:29`), so tapping it on mobile shows no explanation. | Match `InfoTip`'s tap-to-pin click handler on `LowSamplePill` (or pair with `InfoTip` behaviour) (§7). |
| **F7** | **Mobile jump link copy on saved weeks** | `"Write your review"` renders on `xl:hidden` even when the week is already saved (`v.saved !== null`). | Show `"Write your review"` when unsaved and `"View your review"` when saved (§7). |
| **F8** | **No incomplete-grade state** | Fixtures have `4 of 4` graded; there is no visible prompt when a week still has ungraded trades. | Add a quiet inline `⚠ N of M trades not graded yet` banner with `Grade remaining` link + dedicated lab fixture state (§5). |

---

## 2. Page Structure & 5-Minute Review Flow

Keep the proven 2-column desktop rhythm (`xl:grid-cols-[minmax(0,1fr)_minmax(380px,440px)]`) and avoid card sprawl. Total left-column cards stay at **at most 3–4 compact cards** (often 2–3 when a week is clean or quiet).

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Header: Weekly review · Week of 9 Nov                                        │
│         9–13 Nov 2026 · Monday to Friday · Active live accounts   [Jump*]    │
│ WeekPicker chips: [✓ 9 Nov] [✓ 2 Nov] [• 26 Oct] ...                         │
│ LastWatch banner (only when previous week picked a rule):                    │
│   👁 Last week you chose to watch Limit order. (SLQ)    ● ● ✕  kept 2 of 3   │
├───────────────────────────────────────────┬──────────────────────────────────┤
│ LEFT COLUMN (Evidence of the week)        │ RIGHT COLUMN (Sticky xl+)        │
│                                           │                                  │
│ 1. The week                               │ Your review                      │
│    Net hero (40px) · Hunt line            │  ✓ Keep  [one line, ≤280]        │
│    Mon–Fri strip (5 cols sm+ / 5 rows xs) │  ⊘ Stop  [one line, ≤280]        │
│    Stats: Streak · Daily checks ·         │  ⚗ Try   [one line, ≤280]        │
│           Journaled · Discipline          │                                  │
│    [⚠ Incomplete grades strip, if any]    │  One rule to watch next week     │
│    Open the weekly recap                  │  ┌────────────────────────────┐  │
│                                           │  │ 👁 Suggested / picked rule │  │
│ 2. Trades to look at (NEW — max 3 slots)  │  │ Model · Reason · Marks     │  │
│    [1] ⚠ Profitable rule break (if any)   │  │ Choose another · Reset     │  │
│    [2]   Disciplined loss      (if any)   │  └────────────────────────────┘  │
│    [3]   Recurring mistake     (if any)   │                                  │
│    (Omitted completely if 0 slots match)  │  [ Save review ]  (one primary)  │
│                                           │                                  │
│ 3. Rules you missed (when trades > 0)     │  (Saved state reads as a calm    │
│    Cost bars w/ kept & missed counts(C01) │   note with [Edit] outline btn)  │
│    No-cost misses                         │                                  │
│                                           │                                  │
│ 4. Other rule breaks & mistakes           │                                  │
│    (Only renders if additional rule       │                                  │
│     breaks, other recurring tags, or      │                                  │
│     costliest mistake remain beyond #2)   │                                  │
└───────────────────────────────────────────┴──────────────────────────────────┘
 * Mobile (<xl): Jump link reads "Write your review" (unsaved) or "View your review" (saved).
```

### Target scan & completion budget (< 5 minutes)

| Step | What the trader does | Target time |
|---|---|---:|
| 1. Check `LastWatch` + `The week` | Confirm how last week's watched rule held up, see week's net R shape, daily checks, and whether any trades still need grading. | `~30 s` |
| 2. Inspect `Trades to look at` (≤ 3 examples) | Review the 1–3 concrete trades that actually matter; open a trade's note or screenshots in 1 click if memory is hazy. | `~90 s` |
| 3. Scan `Rules you missed` | Glance at the top missed rule(s) with kept/missed counts (and C05 realised vs comparative mistake cost where present). | `~30 s` |
| 4. Complete `Your review` | Write 1 line each for Keep / Stop / Try, confirm or swap `One rule to watch next week`, click **Save review**. | `~90 s` |
| **Total** | **Full behavioural loop closed** | **`~4 min`** |

No-trade weeks omit cards 2–4 and finish in **~1 minute**.

---

## 3. Focused Behavioural Spotlight: `Trades to look at`

### Design principles
- **Quiet UI, zero coaching sentences.** Present facts from stored grade snapshots (`non-negotiable 3`): what happened, which rule(s) were kept or broken, actual R, and direct links to the trader's own evidence.
- **Strictly max 3 items** — at most one item per category, in fixed priority order:
  1. **Profitable rule break** (`Broke rules · won`)
  2. **Disciplined loss** (`Kept rules · lost`)
  3. **Recurring mistake** (`Mistakes` tag on `≥ 2` trades)
- **Skip absent categories.** If only 1 category has a match (e.g., Week of `9 Nov` has a disciplined loss on `9 Nov` and no profitable rule break or recurring mistake), the card renders **1 row**. If 0 categories match, **do not render the card at all**.
- **Population discipline & eligibility:**
  - Covers Monday–Friday closed trades on active live accounts (`JOURNAL_SCOPE`), never backtest trades.
  - Uses each trade's **stored grade snapshot** — never recomputes historical grades (`non-negotiable 3`).
  - **Slots 1 & 2 (Profitable rule break & Disciplined loss):** eligible trades are **graded, non-discretionary trades** (`Q140`) with a **usable R (`r !== null`)**. Ungraded trades, discretionary trades, and trades missing a usable stop / R (`r === null`) are excluded from win/loss R classification (`non-negotiable 2`).
  - **Slot 3 (Recurring mistake):** follows `packages/core/src/analytics/recaps.ts#L88-L109` and `packages/core/src/analytics/tags.ts#L108-L124`:
    - **Occurrence count (`trades`):** counts all graded non-discretionary trades carrying the `Mistakes` tag in the active window (including trades with `r === null` so repeated behavioural slips are never hidden).
    - **Missing-R exclusion from cost math:** comparative cost (`costR = net.r − cleanAvgR × withR`) and the clean baseline (`cleanAvgR`: graded, no `Mistakes` tag, no rule break, no hard rule missed, `r !== null`) exclude trades with `r === null`. When `withR === 0`, display the occurrence count with `no R available` rather than `0.00R`; when `withR < trades`, note the excluded count (`n with R of M`).
    - **4-week fallback (confirmed `W2 = B`):** first check for any `Mistakes` tag with `≥ 2` trades (`RECURRING_MIN_TRADES`) inside the current Mon–Fri week. Only if none qualifies, fall back to tags present on `≥ 1` trade in the current week whose count across the trailing 4 Mon–Fri weeks (`[monday − 21d, friday]`, ending this week's Friday) is `≥ 2`. In fallback mode, explicitly label the window (`× 1 this week · 3rd time in 4 weeks`) and compute actual net R, comparative cost, and clean baseline over that same 4-week window so every figure shares one population.

### Deterministic selection rules (pure, auditable, no AI)

| # | Category | Eligible population & qualifying filter | Deterministic pick (1 item) |
|---|---|---|---|
| **1** | **Profitable rule break** | Graded, non-discretionary, `r !== null`, `processOutcome === "lucky-win"` (rule break verdict **and** net `R > +breakevenR`). | Highest net `R` first (biggest lucky win), then latest `closedAt`. |
| **2** | **Disciplined loss** | Graded, non-discretionary, `r !== null`, `processOutcome === "good-loss"` (within rules **and** net `R < -breakevenR`). | **Full adherence (`allKept`) first** before threshold passes (`Passed model · 4/5`, per C03), then largest `|net R|`, then latest `closedAt`. |
| **3** | **Recurring mistake** | Graded, non-discretionary trades carrying a `Mistakes` tag (`recaps.ts#L88-L109`): **primary** = `≥ 2` trades in the current Mon–Fri week; **fallback (`W2 = B`)** = if none in-week, `≥ 1` trade this week **and** `≥ 2` trades across the trailing 4 Mon–Fri weeks (`[monday − 21d, friday]`). Missing-R trades count toward occurrences but are excluded from `netR`/`costR`/`cleanAvgR`. | Highest count in the active window (current week, or 4-week window in fallback), then worst comparative cost (`costR` most negative), then worst realised net `R`, then alphabetical tag name. Representative trade: lowest net `R` (with `r !== null` preferred over `r === null`) among that tag's trades **this week**, then latest `closedAt`. |

### Card anatomy & visual tokens (Midnight & Marble, no raw hex)

Each present example sits as a clean row inside the `card-surface` (`p-5`, `radius-panel` 16px), separated by `border-t border-border pt-4` when 2 or 3 examples are present.

#### Row 1 — Profitable rule break
- **Category eyebrow:** Ochre `⚠` (`AlertTriangle`, `size-3.5 text-ochre`) + foreground text **`Profitable rule break`** (`type-label font-medium text-foreground` — never ochre words, per `design-direction.md` §5.1). When `count > 1` profitable rule breaks occurred this week, append muted `· 1 of N` beside the eyebrow.
- **Trade headline line:**
  - Left: Trade link (`19 Nov · EUR/USD short · SLQ`, `text-sm font-medium text-foreground underline-offset-4 hover:underline`).
  - Right: `SignedRText` (e.g. `+1.95R`, tabular) + `GradeMark` (`4/5 ✕` in crimson, plus moonlight `ExecutionStarsDisplay` when rated).
- **Reason line:** `RuleBreakBadge` + exact stored break reason (`Hard rule missed: No DXY confirmation.` or failed section names, `type-label text-muted-foreground`).
- **Evidence strip:** Compact inline links (only rendered when available; see Evidence Rules below):
  - `Open trade` → `/trades/[id]?tab=strategy`
  - `Note` (with 1-line truncated excerpt, `line-clamp-1`, when a note exists) → `/trades/[id]?tab=notes`
  - `Screenshots (N)` (`Image` icon, when `screenshotCount > 0`) → `/trades/[id]?tab=attachments`

#### Row 2 — Disciplined loss
- **Category eyebrow:** Plain foreground label **`Disciplined loss`** (`type-label font-medium text-foreground`) + quiet C03 adherence badge (`All rules kept` with `APlusLaurel` when earned, or `Passed model · 4/5` when a non-hard rule was missed). When `count > 1`, append muted `· 1 of N`.
- **Trade headline line:**
  - Left: Trade link (`9 Nov · EUR/USD short · SLQ`).
  - Right: `SignedRText` (`−1.05R`, tabular) + `GradeMark` (`5/5` + A+ laurel if earned, plus moonlight `ExecutionStarsDisplay` when rated).
- **Setup context line (1 quiet line):** Setup tag / window (e.g., `London sweep Asia · 8–9am`, `type-label text-muted-foreground`). No celebratory green badge and no coaching sentence — the plain fact that every rule was kept on a `−1.05R` stop-out speaks for itself.
- **Evidence strip:** Same compact links (`Open trade`, `Note` + excerpt if written, `Screenshots (N)` if attached).

#### Row 3 — Recurring mistake
- **Category eyebrow:** Plain foreground label **`Recurring mistake`** + amber `TagChip` (`category="mistakes"`, e.g. `Market chased`) + muted **`× 2 this week`** (`type-label tabular-nums text-muted-foreground`).
- **C05 dual-figure cost line** (greyed under `SMALL_SAMPLE` with explicit counts, never summing overlapping costs; comparative cost = `netR − (withR × cleanAvgR)` per `packages/core/src/analytics/tags.ts#L116-L123`):
  - `Actual −2.11R (2 trades) · −3.91R vs clean baseline (+0.90R, n = 4)` *(arithmetic: `−2.11R − (2 × 0.90R) = −3.91R`)*
  - When no clean baseline exists in the window: `Actual −2.11R (2 trades) · no clean baseline in this window`
  - When actual trades with the mistake beat clean trades: `Actual +0.40R (2 trades) · outperformed clean baseline (+0.15R, n = 3)` (neutral foreground/muted, never laurel!).
- **Representative trade line (indented subtly in `bg-raised/60 rounded-lg px-3 py-2.5`):**
  - Trade link (`3 Nov · EUR/USD short · SLQ`), `SignedRText` (`−1.06R`), `GradeMark`, and evidence links (`Open trade`, `Note`, `Screenshots (N)`).
- **Drill-down link:** `View all N trades with <tag>` → filtered Trades table (`/trades?range=custom&from=<from>&to=<friday>&tag=<id>&graded=yes&disc=exclude` in live — using `/trades` since `/trades/table` resolves as a trade ID route, `<monday>` for in-week or `<monday − 21d>` for the 4-week fallback, matching `apps/web/src/lib/analytics/filter-params.ts` and spotlight eligibility (`graded=yes`, `disc=exclude`), while preserving `JOURNAL_SCOPE` active live account scope so a narrower header account selection does not hide matching trades; `/lab/trades/table` in lab).

### Evidence strip rules (Notes & Screenshots)

| State of the trade | What renders in the evidence strip |
|---|---|
| Has note + screenshots | `Open trade` · `Note` (`NotebookPen` + 1-line excerpt below) · `Screenshots (2)` (`Image`) |
| Has note only | `Open trade` · `Note` (`NotebookPen` + 1-line excerpt below) |
| Has screenshots only | `Open trade` · `Screenshots (2)` (`Image`) |
| Neither note nor screenshots | `Open trade` · muted `No note or screenshots attached` |

- **Why links + count instead of inline full-width images (`W3 = A` confirmed)?** Keeps the weekly review fast to scan (`< 5 min`), avoids extra signed-URL storage queries on every page load, stays compact at `375px`, and never leaks chart P&L figures in privacy mode.
- **Link targets:** Opening `Note` or `Screenshots (N)` goes straight to `/trades/[id]?tab=notes` or `/trades/[id]?tab=attachments`, keeping the trade's stats and grade one tab away (1 click from weekly review to evidence, beating the Trader Review's "2 interactions or fewer" bar).

### Deduplication with `Rule breaks and mistakes`
To avoid repeating the exact same trade twice on the left column:
- If `Trades to look at` already displays the week's only rule break **and** only recurring mistake (with no additional costliest mistake), omit the separate `Rule breaks and mistakes` card completely.
- If **additional** rule breaks exist (e.g., losing rule breaks, or a 2nd/3rd profitable rule break), or other recurring mistakes / a separate `Costliest mistake` (from a single-occurrence tag like `Market chased` on `2 Nov`) remain, keep `Rule breaks and mistakes` below `Rules you missed` showing the remaining items (using C05 dual figures: actual net + comparative cost + named clean baseline).

---

## 4. Previous Week's Watched Rule (`LastWatch`) & Next Week's Focus (`WatchPicker`)

### Closing the loop (`LastWatch`)
Retain the full-width top banner above the 2-column grid so last week's commitment is the first thing the trader faces:
- **Normal graded week:** `👁 Last week you chose to watch <rule text> (<model>)` on the left; `RuleMarks` + `kept K of N` on the right.
  - When `missed > 0` (`kept < decided`), add `⚠` (`text-ochre`) beside foreground `kept K of N · M missed` and link to the missed trade(s) (or filter/previous week's review) so the trader can inspect why it slipped.
  - When `kept === decided` and `decided > 0`: plain foreground `kept K of K` (no celebration confetti, no coaching text).
- **Zero-trade week:** `No trades this week` (muted).
- **Trades exist, none graded on that rule's model (or ungraded):** `No graded trades on <Model> this week` (distinguishes "you didn't grade yet" / "didn't trade SLQ" from "not graded").
- **No rule picked last week:** Banner omitted.
- **Link back:** Subtle muted link `Last week` → `/review/<prevMonday>` beside the rule name when `prevHref` exists, so the trader can check why they picked it in 1 click.

### Picking one focus for next week (`WatchPicker`)
Keep the existing `Your review` sticky card on the right (`Keep` / `Stop` / `Try` + `One rule to watch next week` + single primary **Save review** button):
- **Suggested rule priority (unchanged pure rule):** costliest active Check/Hard rule this week (`costR < -0.005R`), else most-missed active Check/Hard rule.
  - Update the suggestion reason line to include **both populations** (aligned with **C01**): e.g., `Suggested · −1.99R cost (missed 1, kept 1)` instead of only `(missed 1 of 2)`.
- **Zero-trade / clean-week continuity helper:** When `v.suggestion === null` and `v.lastWatch` exists (e.g., a quiet week or a week where the watched rule had 0 opportunities), show a quiet secondary link **`Keep watching last week's rule`** beside `Choose a rule` so the trader can carry their focus forward in 1 click without hunting through the 56-rule radio list.
- **56-rule `WatchPicker` radio list (`W5 = A` confirmed):** Keep models with missed rules sorted first. Add a lightweight client-side filter input (`Filter rules…`) inside the expanded `radiogroup` only when `v.rules.length > 12`, keeping keyboard navigation fast without changing the stored payload.

---

## 5. Empty, Incomplete-Grade & Low-Data States

Every edge state works cleanly in both Midnight and Marble at `1440px` and `375px` with zero empty-box clutter:

| State | `The week` | `Trades to look at` | `Rules you missed` | `LastWatch` | `Your review` |
|---|---|---|---|---|---|
| **Zero trades** (e.g. `2026-10-26`) | `"No trades this week. Journaled days still count toward your streak."` No Net hero, no hunt line, no Discipline stat. Mon–Fri strip shows `Journaled` and `Daily checks met`. | Omitted | Omitted | `"No trades this week"` (if prior rule existed) | Fully editable; `WatchPicker` offers `Choose a rule` + `Keep watching last week's rule` (if prior rule existed). |
| **Trades exist, 0 graded** | Net hero + hunt line + Mon–Fri strip + `Discipline score: — (0 of N graded)`. Inline `⚠ N of N trades not graded yet` with `Grade remaining` link. | Omitted | `"No graded trades this week."` | `"No graded trades on <Model> this week"` | Editable; `WatchPicker` says `"No graded trades this week, so nothing is suggested."` |
| **Incomplete grades** (e.g. `2 of 4` graded) | Net hero + hunt line + `Discipline score` over graded count (`of 2 graded`). Inline `⚠ 2 of 4 trades not graded yet` with `Grade remaining` link. | Shows qualifying examples from the **graded** trades only; subtitle notes `From 2 of 4 graded trades`. | Computed over graded trades; `Low sample` pill shown. | Marks over graded trades only. | Editable as normal; saving never blocked. |
| **Low-sample week** (`1–9` graded) | Normal figures. | Shows present examples normally (each example is an actual trade, not a statistical claim). | `Low sample` pill (tap-to-pin on mobile) + C01 kept & missed counts per rule; cost figures greyed when `min(kept, missed) < 10`. | Normal marks. | Suggestion reason stays factual with counts. |
| **Clean week** (all rules kept, no losses or no mistakes) | Full figures; `All rules kept` count clear. | Omitted if 0 of 3 slots match (or shows only `Disciplined loss` if a clean loss occurred). | `"You kept every rule on your graded trades."` | `kept K of K` | `"You kept every rule you graded this week, so nothing is suggested."` + `Choose a rule` (+ carry-over helper if prior watch existed). |
| **Trades without R / Discretionary trades** | `No stop` trades counted in trade count, left out of R hero/curve (with quiet note `N trade without R left out of R figures` when present). Discretionary trades noted `+ N discretionary, apart`. | Excluded from rule-following win/loss slots (`Q140`, `non-negotiable 2`). | Excluded (`Q140`). | Excluded (`Q140`). | Unchanged. |

---

## 6. Alignment & Sequencing with Wave 1–3 Codex Tickets (`C01`, `C03`, `C05`)

Per `docs/agent-workflow.md`, shared edits to `apps/web/src/components/review/week-review.tsx` are strictly serialised:

1. **Wave 1 (this PR — docs only):** `N01 (#172)` proposal opens in parallel with Codex `C01 (#170)` and `C02 (#171)`. Zero code overlap.
2. **Wave 2 — Codex `C03 (#173)` lands first on `week-review.tsx`:**
   - Separates `The week` stat labels: **`Daily checks met`** (Progress rules) and **`Journaled days`** stay distinct from trade-level model compliance (**`All rules kept`**, **`Passed model · 4/5`**, **`Rule break`**).
   - Resolves baseline finding **F2** (`Tue 3 Nov` showing `Days on plan 5 of 5` beside a `Rule break`).
3. **Wave 3a — Codex `C05 (#176)` lands next on `week-review.tsx`:**
   - Separates **realised net R** from **comparative mistake cost** and explicitly names the **clean baseline** on `Costliest mistake` and mistake rows.
   - `C01 (#170)` pattern brings **both kept and missed counts** + smaller-group sample qualification (`min(kept, missed) < 10`) to `Rules you missed`.
4. **Wave 3b — Neon `N01 (#172)` lab build (after Ikram approves this proposal AND `C03`/`C05` merge):**
   - Builds `Trades to look at`, incomplete-grade notice, `LastWatch` refinements, mobile `375px` fixes (`F3`–`F7`), new fixture states in `lab/review-data.ts`, `lab/routes.ts` entries, and `e2e/lab-review.spec.ts` checks on top of `C03`/`C05`.
   - Reuses C03's exact adherence labels and C05's exact actual-vs-comparative cost helper — zero duplicated math.

---

## 7. Responsive (`375px` & `1440px`), Theme & Accessibility Spec

### Mobile `375px` improvements (fixing `F3`–`F7`)
- **Mon–Fri weekday strip (`< sm`):** Switch from `grid-cols-2` (Friday orphan) to a compact 5-row tinted list (`flex flex-col gap-1.5 sm:grid sm:grid-cols-5`):
  - Each mobile row (`min-h-10 px-3 py-2 rounded-md`, tinted identically by day R with WCAG AA foreground ink): `[Mon 9]` · `[1 trade]` · `[−1.05R tabular]` · `[NotebookPen] [Check/X]`.
  - Eliminates the Friday orphan, preserves full precision with zero truncation, and saves ~`100px` of vertical height.
- **Net hero alignment (`< sm`):** `items-start sm:items-end` so `"Net"` and `+3.03R` left-align cleanly below `"The week"` when wrapped on `375px`.
- **`Trades to look at` at `375px`:**
  - Single-column stack inside the card; trade title wraps cleanly, `SignedRText` + `GradeMark` stay right-aligned on the first line (or wrap onto a tidy sub-row without overflow).
  - Evidence links (`Open trade`, `Note`, `Screenshots (N)`) meet `min-h-10` (`40px`) touch targets on `max-sm` (matching `P1-9` mobile a11y floor).
- **`InfoTip` collision padding:** Set top collision padding (`64px`) so opening `(i)` near the top of a `375px` screen flips below the trigger instead of overlapping the sticky `<header>`.
- **`LowSamplePill` mobile disclosure:** Support tap-to-pin on click/tap (matching `InfoTip`) so mobile users can read the low-sample explanation without hover.
- **Dynamic mobile jump link:** `"Write your review"` when `!v.saved`, `"View your review"` when `v.saved` (still focuses the first input or `Edit` button).

### Midnight & Marble token discipline
- **No raw hex.** Semantic tokens only: `card-surface`, `bg-raised`, `text-foreground`, `text-muted-foreground`, `text-laurel`, `text-terracotta`, `text-crimson`, `text-ochre` (icons/borders only — never ochre text!), `fill-moonlight text-moonlight` (execution stars), `APlusLaurel` (A+ only), brass/ink primary on **Save review** only.
- **Colour-blind mode (`V1.1 P1-12`):** Laurel/terracotta gains and losses inherit `--color-laurel` / `--color-terracotta` automatically, and every figure carries a sign (`+`/`−`) or text label.
- **Typography:** Strictly Inter 4-size figure scale (`40px` Net hero · `28px` unused here · `20px` stat figures · `13px`/`14px` trade rows & table text) with `tabular-nums`; no Cinzel anywhere on the page outside the top-bar wordmark.
- **Keyboard & screen readers:**
  - `Trades to look at` uses semantic `<section aria-labelledby="review-examples">` and `<ul className="divide-y divide-border">` with plain spoken labels (no hidden duplicated grade strings on copy).
  - `LastWatch`, `WatchPicker`, `InfoTip`, and `LowSamplePill` remain fully keyboard-operable with visible focus rings (brass in Midnight, moonlight in Marble) and zero axe WCAG 2.1 AA violations in both themes.

---

## 8. Planned Wave 3 Lab Scope & Wave 5 Backend Wiring Handoff

### Wave 3 Lab PR (Neon — after proposal approval & `C03`/`C05`)
- **Files:**
  - `apps/web/src/lib/review/week.ts` — pure spotlight selection types & helpers (`ReviewSpotlightTrade`, `ReviewSpotlight`, `pickWeeklyExamples`) consuming trades/grades/evidence metadata passed in by lab or live callers.
  - `apps/web/src/components/review/week-review.tsx` — `TradesToLookAt`, incomplete-grade notice, `LastWatch` refinements, mobile `DayStrip` + `Net` + jump-link polish, optional `WatchPicker` filter.
  - `apps/web/src/components/info-tip.tsx` & `apps/web/src/components/sample-size.tsx` — mobile header collision padding + tap-to-pin `LowSamplePill`.
  - `apps/web/src/lab/review-data.ts`, `apps/web/src/app/lab/review/**`, `apps/web/src/lab/routes.ts` — keep existing routes (`2026-11-09`, `2026-11-02`, `2026-10-26`, `/new`, `?w=375`) untouched in canonical `FIXTURE_TRADES`, and add explicitly labelled sample routes:
    - `/lab/review/sample-full` (all 3 examples: profitable rule break + disciplined loss + recurring mistake with note excerpts & screenshots, plus `LastWatch` with a miss; also `?w=375`).
    - `/lab/review/sample-incomplete` (`2 of 4 trades not graded yet`, partial examples; also `?w=375`).
  - `apps/web/e2e/lab-review.spec.ts` + `apps/web/src/lib/review/week.test.ts` — unit & Playwright tests covering zero trades, incomplete grades, all 3 examples, absent-slot skipping, mobile `375px` overflow/collision, and axe WCAG AA in Midnight & Marble.

### Wave 5 Live Wiring Handoff (Active backend owner — `B01 #182`)
No database migration is required (all underlying tables exist: `trades`, `trade_reviews`, `notes`, `attachments`, `weekly_reviews`). The backend owner wires:
1. **`apps/web/src/lib/review/live.ts`:**
   - Pass each week's closed trades (with `id`, `symbol`, `direction`, `modelName`, `setup`, `r`, `closedAt`, `executionStars`, `hasNoR`) and stored grades into `weekReview` so `pickWeeklyExamples` selects up to 3 trade IDs purely from snapshots.
   - Fetch lightweight evidence metadata **only for the ≤ 3 selected spotlight trade IDs** (1 batched query for `notes` presence + plain-text excerpt ≤ 140 chars, and 1 batched `count` query on `attachments` per trade ID — no signed URLs needed per confirmed `W3 = A`).
   - Compute `ungradedCount` and `tradesWithoutR` for the week's active live trades (`JOURNAL_SCOPE`), and pass `gradeHref: "/grade"`.
2. **`apps/web/src/app/(app)/trades/[id]/page.tsx`:**
   - Read optional `?tab=strategy|notes|attachments|running` from `searchParams` and forward validated values to `LiveTradeBody`'s existing `defaultTab` prop so weekly review evidence links land directly on the trade's Note or Screenshots tab.
3. **Recurring mistake drill-down URL:**
   - Wire the `"View all N trades"` link to `/trades?range=custom&from=<from>&to=<friday>&tag=<id>&graded=yes&disc=exclude` (using `/trades`, which is the live Table view—never `/trades/table`, which resolves as `/trades/[id]`; `<from>` = `<monday>` for in-week matches or `<monday − 21d>` for the `W2 = B` 4-week fallback), matching `apps/web/src/lib/analytics/filter-params.ts` and the spotlight's eligibility population (`graded=yes`, `disc=exclude`, Mon–Fri closed trades).
   - **Account-scope preservation:** Weekly Review reads `JOURNAL_SCOPE` (all active live accounts) regardless of the header's account selector. Preserve/align the active live account scope on this drill-down link (e.g., passing the active live account scope or clearing a single-account header restriction when navigating from `/review`) so `/trades` displays the exact same trades counted in the weekly review.
4. **Update `docs/00-handoff.md` and `docs/design/design-direction.md`** once live wiring merges.

---

## 9. Confirmed Decisions (`W1`–`W5`)

Confirmed by Ikram on 13 Dec 2026: **`W1 A · W2 B · W3 A · W4 A · W5 A`**.

| # | Decision | Confirmed choice |
|---|---|---|
| **W1** | **Card placement & deduplication** | **Confirmed — Option A:** Place **`Trades to look at`** directly below `The week` (before `Rules you missed`), and omit the lower `Rule breaks and mistakes` card whenever `Trades to look at` already covers every rule break and mistake for the week. |
| **W2** | **Recurring mistake scope** | **Confirmed — Option B:** Primary = `≥ 2` trades in the current Mon–Fri week; fallback (when none qualifies in-week) = `≥ 1` trade this week **and** `≥ 2` trades across the trailing 4 Mon–Fri weeks (`[monday − 21d, friday]`), explicitly labelled with the 4-week window and computing cost/baseline over that same window. |
| **W3** | **Screenshot evidence presentation** | **Confirmed — Option A:** Compact **`Screenshots (N)`** link straight to `/trades/[id]?tab=attachments` + **`Note`** link with 1-line excerpt (no inline signed thumbnails). |
| **W4** | **Mobile (`375px`) Mon–Fri strip** | **Confirmed — Option A:** Compact 5-row tinted weekday list below `sm` (eliminates the Friday orphan and preserves full R precision); keep `sm:grid-cols-5` on tablet/desktop. |
| **W5** | **`WatchPicker` rule search** | **Confirmed — Option A:** Add a lightweight client-side filter input (`Filter rules…`) inside the expanded radio list when `v.rules.length > 12`. |
