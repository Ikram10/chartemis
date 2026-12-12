# Design Proposal: Execution Stars & "Rules vs Results" Matrix

12 Dec 2026 · Owner: Ikram · Status: **Proposal (awaiting approval before `/lab/*` build)**

This proposal covers two connected upgrades decided on 12 Dec 2026:
1. **Execution stars** (subjective 1–5 rating) alongside **Rules followed** (objective snapshot grade), with an **outcome-bias check** in Reports and a **Trades table alignment fix**.
2. **Renaming & redesigning "Process vs outcome" → "Rules vs results"** as a true 2×2 matrix with a per-row expectancy headline (Claude's recommendation for Ikram's confirmation).

**Scope of the follow-up lab PR (after approval):** `/lab/*` screens and shared UI components using fixture data only. No migrations, no server actions, no live `lib/**` data loaders, and no edits to `docs/00-handoff.md`. Claude will wire migration `0036` (`trade_reviews.execution_stars smallint`, nullable, 1–5) and the live data path after lab approval.

---

## 1. Two Separate Measures on Every Graded Trade

| Measure | Nature | Source | Visual mark | Effect on verdict / Discipline |
|---|---|---|---|---|
| **Rules followed** | Objective | Saved grade snapshot (unchanged; non-negotiable 3) | **Gold A+ laurel** on textbook trades; **crimson `✕`** on rule breaks; **`Discretionary`** on discretionary trades; `"4/5"` / `"9/10"` rules kept | Sets verdict, A+ laurel, and Discipline score |
| **Execution stars** | Subjective | Optional **1–5 stars** chosen while grading | **Filled ink/foreground stars** + **muted outline empty stars** (never gold — gold stays reserved for action, active, focus, and A+ achievement) | **None.** Optional, never blocks Save, never changes verdict, laurel, or Discipline |

### Visual & accessibility tokens (no raw hex)
- **Filled star:** `fill-foreground text-foreground` (Midnight ink `#E6EAF2`, Marble ink `#0F1626` — passes WCAG AA on all surfaces).
- **Empty star (picker & trade page only):** `fill-none text-muted-foreground/50` (`strokeWidth={1.5}`).
- **A+ laurel:** retains existing bronze/brass achievement glyph (`APlusLaurel`).
- **Rule break:** retains existing crimson `✕` (`text-crimson`).
- **Accessible text equivalent:** every rendered star rating exposes a single spoken label, e.g. `aria-label="4 of 5 stars, your execution rating"` (plus `", A+"` or `", rule break"` when paired in compact table cells).
- **Old / unrated trades:** never backfilled and never show 5 empty stars in lists.

---

## 2. Grading Panel (`/lab/grade`, `grade-panel.tsx`, `keys.ts`)

### Placement & wording
- **Desktop (`lg+`):** Sits inside the left sticky rail's **`Quick picks`** card right below `Emotion` (keeping `Score and verdict` + `Save & next` height-stable so the primary CTA never shifts while grading).
- **Mobile (`<lg`):** Sits in its own card directly beside/below the `Emotion` card, matching how `EmotionPicks` adapts across `lg`.
- **Copy:**
  - Label: **`Execution`** with quiet right-aligned `Optional` (or current selection `"4 of 5"` + `"Clear"` when rated).
  - Prompt beneath label: **`How well did you execute? Ignore the P&L.`**
  - Clicking the already-selected star clears the rating back to unrated (`null`).

### Keyboard shortcuts (checked against `apps/web/src/components/grading/keys.ts`)
`1`–`9` are already bound globally in the grading panel to cycle rules 1–9 in the active group (`G`, `J`/`K`, `A`, `S`, `M`, `E`, `D`, `T`, `Enter`, `Esc`, `Ctrl/Cmd+Z`, `?` are also bound).

| Key | Scope | Action |
|---|---|---|
| **`R`** | Anywhere in grading panel (outside text inputs) | Focuses the 1–5 Execution star radiogroup (same pattern as `G` Model, `S` Setup, `M` Mistakes, `E` Emotion) |
| **`←` / `→`** | Inside Execution star radiogroup | Moves roving focus and selects the star (1–5) |
| **`1`–`5`** | Inside Execution star radiogroup | Directly picks 1–5 stars without colliding with rule cycling |
| **`0` / `Backspace` / `Delete`** | Inside Execution star radiogroup | Clears the rating |
| **`Esc`** | Inside Execution star radiogroup | Returns focus to the grading panel root |

- **Hidden on canvas:** no visible keycap badges; exposed via `aria-keyshortcuts="r"` on the group trigger/radiogroup and listed inside the `?` Keyboard Shortcuts sheet.
- **Speed check:** grading a clean trade stays well under 30 seconds (`A` → `S` → `R` → `5` → `Enter`).

---

## 3. Compact Marks & Trades Table Alignment Fix

**Affected surfaces:** Trade tables (`live-trade-table.tsx`, `trade-table.tsx`), Day cards, Notebook trade list (`live-notebook.tsx`, `notebook.tsx`), Dashboard Recent trades (`dashboard-grid.tsx`), and Backtest session trade list (`backtest-lab.tsx`).

### What shows per row
- **Rated graded trade:** **compact stars + laurel (or `✕`)**, e.g. `★★★★☆` + laurel, or `★★☆☆☆` + `✕`.
- **Unrated graded trade:** **laurel or `✕` only — no empty stars**.
  - *Edge case (unrated, clean, non-A+ graded trade):* shows a quiet `—` (or `Kept`) in the star slot so it is distinct from `"Not graded"`, with `"4/5 rules kept · not rated"` in the tooltip. *(Confirm in §9 Decision D2.)*
- **Discretionary graded trade:** `Discretionary` chip (never abbreviated `Disc.`; plus stars if rated).
- **Simplified tooltips & Trade page:** `"4/5 rules kept"` (or `"9/10 rules kept"`) moves into a short, scannable row tooltip (e.g. `"5/5 rules kept · A+"` or `"4/5 rules kept · 4/5 execution"` — keeping tooltips concise and plain across the platform) and stays explicit on the Trade page.

### Why rows currently misalign & exact fix
In `grade-mark.tsx` and `star-rating.tsx`, `✕` is prepended only on rule breaks (`~10px`) and `APlusLaurel` is appended only on A+ (`16px`), while `A`/`B` grades render an empty `<span>` with a gap — causing numbers/marks to shift horizontally on every row.

**Fix (both themes, including `375px` mobile):**
Render compact marks inside a fixed-slot `inline-grid grid-cols-[1rem_auto_1rem]` (or right-aligned `grid-cols-[auto_1.25rem]` with the star cluster fixed-width at `5 × 12px + gaps` and a single trailing `w-5` status slot holding `APlusLaurel`, crimson `✕`, or empty space):

```text
Row 1 (5★ A+):         ★★★★★  [laurel]
Row 2 (4★ clean):      ★★★★☆  [  ·   ]   ← empty 20px slot, stars line up
Row 3 (2★ rule break): ★★☆☆☆  [  ✕   ]   ← ✕ sits in the same 20px trailing slot
Row 4 (unrated A+):           [laurel]   ← no empty stars; laurel lines up
Row 5 (unrated break):        [  ✕   ]   ← no empty stars; ✕ lines up
```

Placing **both** the A+ laurel and crimson `✕` in the **same fixed-width trailing slot (`w-5 justify-center`)** guarantees every star cluster and every status glyph aligns vertically across all rows, in Midnight, Marble, and at `375px`.

---

## 4. Trade Page Grade Card (`components/trade/grade-summary.tsx`)

Both measures appear side-by-side in the grade card header, clearly labelled and never blended:

| Field | Example (rated A+) | Example (rated rule break) | Example (unrated) |
|---|---|---|---|
| **Execution** | `Execution` · `★★★★☆` `(your rating)` | `Execution` · `★★☆☆☆` `(your rating)` | `Execution` · `Not rated` |
| **Rules kept** | `Rules kept` · `5/5` + `[A+ laurel]` | `Rules kept` · `3/5` + `[crimson ✕]` | `Rules kept` · `4/5` |
| **Outcome chip** | `Kept rules · won` | `Broke rules · lost` | `Kept rules · lost` |

The collapsible rule sections below stay unchanged. In Notebook's slim 1-row `GradeSummaryBar`, the compact `stars + glyph` mark sits beside `4/5 · SLQ`.

---

## 5. Filters (`components/filter-panel.tsx`, `filter-params.ts`)

1. **Execution stars filter** (replaces the legacy lab `"Trade rating"` filter under `General` / `Model`):
   - Label: **`Execution stars`**
   - Multi-select options: `5 stars`, `4 stars`, `3 stars`, `2 stars`, `1 star`, `Not rated`
   - Planned live URL key (for Claude): `stars=5,4,unrated`
2. **Rules vs results filter** (existing `outcome=` filter):
   - Display label renamed from `"Process vs outcome"` → **`"Rules vs results"`**
   - Option labels updated to the plain wording in §7; URL values (`earned-win`, `good-loss`, `lucky-win`, `earned-loss`, `kept-breakeven`, `broke-breakeven`) stay unchanged.

---

## 6. Reports → Rules vs Results (`/lab/reports/grades`) & Outcome-Bias Check

Add a new **`Execution ratings vs results`** card above (or beside) the Rules vs results breakdown table on `/lab/reports/grades`:

### Structure
1. **3-column summary row** comparing average execution stars by trade result (each showing trade count `n`, greyed under 10 rated trades per feature-parity's small-sample rule):
   - **Winners:** `4.4★` · `n = 5`
   - **Breakevens:** `3.7★` · `n = 3`
   - **Losers:** `2.5★` · `n = 4`
2. **Outcome-bias verdict line** (deterministic rule — no AI):
   - **Threshold:** `avg(winners) - avg(losers) >= 0.5` stars, checked once both Winners and Losers have `≥ 10` rated trades (sample-flagged when `< 10`).
   - **When triggered (winners ≥ 0.5★ higher than losers, `n ≥ 10` on both):**
     > ⚠ *Your execution ratings average **+1.2 stars higher on winners than losers** (4.3★ vs 3.1★). Your ratings may be following the result instead of your execution.*
   - **When clear (gap `< 0.5★`, `n ≥ 10` on both):**
     > *Winners and losers average similar execution ratings (3.9★ vs 3.7★) — no clear sign of outcome bias.*
   - **When under 10 rated trades on either side:**
     > *Fewer than 10 rated winners or losers — too few trades to judge outcome bias yet (showing early average).*
     *(In `/lab/reports/grades`, we will also provide a `?bias=sample` lab state with `n ≥ 10` sample counts labelled **`Sample`** so Ikram can review the live warning treatment alongside the 12-trade fixture month.)*
3. **Execution stars breakdown table (1★–5★ + Not rated):**
   - Columns: `Rating`, `Trades`, `Win %`, `Net R`, `Expectancy`, `Within rules %`.
   - Lets the trader cross-check whether 5★ self-ratings actually correlate with keeping rules.

---

## 7. Dashboard "Rules vs Results" 2×2 Matrix (Claude's Recommendation)

### Rename everywhere (stored keys & `outcome=` URL values unchanged)
| Stored key | Old label | Proposed plain label |
|---|---|---|
| *(section title)* | Process vs outcome | **Rules vs results** |
| `earned-win` | Earned win | **Kept rules · won** |
| `good-loss` | Good loss | **Kept rules · lost** |
| `lucky-win` | Lucky win | **Broke rules · won** *(ochre `⚠` — cell to watch)* |
| `earned-loss` | Earned loss | **Broke rules · lost** |
| `kept-breakeven` | Kept rules, breakeven | **Kept rules · breakeven** |
| `broke-breakeven` | Broke rules, breakeven | **Broke rules · breakeven** |

Applies everywhere the labels appear: Dashboard, Trade page `OutcomeChip`, Reports → Rules vs results (`/reports/grades`), Backtest Stats, Backtest Compare, and the `outcome=` filter labels.

### True 2×2 Matrix Design
- **Headline above the matrix:**
  - Card hero figure stays **`82% within the rules · of 11`**.
  - One expectancy gap line directly beneath it:
    > **`Kept rules: +1.29R a trade (9) · Broke rules: −1.05R a trade (2)`**
    *(average net R per trade per row, counts shown, row figure greyed under 10 trades).*
- **Matrix layout:**
  - Column headers along top edge: **`Won`** | **`Lost`**
  - Row headers along left edge: **`Kept rules`** | **`Broke rules`**
  - Each cell shows **only count + net R** (e.g. `4 · +13.00R`), shaded by share of total graded trades using a **neutral ink tint** (`color-mix(in srgb, var(--ct-foreground) <4–16>%, var(--ct-raised))`, never laurel/terracotta).
  - **`Broke rules · won`** carries an ochre `⚠` icon (and subtle ochre border when `count > 0`) as the one dangerous cell to watch.
  - Breakevens stay as one quiet line beneath (`3 breakeven · 3 kept, 0 broke rules`), and discretionary trades stay apart (`+ N discretionary, apart`).

### Dashboard Scores Card Crowding — Recommendation
Today the `Scores` card stacks **4 sections** on the Discipline tab (`SectionBars` + Discipline score + `ProcessMix` + `Rules costing you most`). Adding axis headers and the expectancy-gap headline inside `Scores` will make it even taller than `Cumulative net R` beside it.

**Options for Ikram to pick (keeping the Dashboard Progress card untouched):**
- **Option A (Recommended): 3rd tab inside `Scores` (`Discipline | Rules vs results | Health`).** Keeps the Dashboard card count at 8, eliminates vertical overflow on `Scores`, and gives the new 2×2 matrix + expectancy headline room to breathe without shrinking cells. *(Note: `Rules costing you most` stays visible below the tabs.)*
- **Option B: Keep inside `Scores → Discipline` in-place.** Compact 2×2 replaces `ProcessMix` directly; visible without clicking a tab, at the cost of a ~30px taller `Scores` card.
- **Option C: Promote `Rules vs results` to its own Dashboard card.** Most visible, but adds a 9th card to the Dashboard grid.

---

## 8. Lab Fixtures & Claude Live Handoff

### Lab PR scope (after Ikram approves this proposal)
- **Lab-only fixture ratings:** Add sample `executionStars` (1–5 and some `null` unrated) to the 12-trade fixture month in `apps/web/src/lab/` (explicitly labelled **`Sample`**), including enough spread between winners and losers to demonstrate the bias report.
- **Lab routes to add/update in `apps/web/src/lab/routes.ts`:**
  - Existing routes updated: `/lab/grade`, `/lab/trades/table`, `/lab/trades/day`, `/lab/trade/19-nov`, `/lab/trade/16-nov?tab=strategy`, `/lab/dashboard`, `/lab/reports/grades`, `/lab/app-shell/backtest/...`, `/lab/app-shell/notebook/trade`.
  - New lab state route: `/lab/reports/grades?bias=sample` (demonstrating the triggered `n ≥ 10` outcome-bias warning in both themes).
- **Verification before lab PR:** `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm screens`, and affected Playwright e2e specs.

### What Claude will build live (after lab approval)
1. **Migration `0036`:** Add nullable `execution_stars smallint check (execution_stars between 1 and 5)` to `trade_reviews`, written through `save_review` (and included in `reviews_rls.sql`).
2. **Live data loaders & actions:** Read/write `executionStars` in `apps/web/src/lib/grading/reviews.ts`, `stored.ts`, `actions.ts`, `live-trade-table.tsx`, `live-notebook.tsx`, `backtest` loaders, and `reports/grades`.
3. **Live URL filter:** Wire `stars=` in `apps/web/src/lib/analytics/filter-params.ts` and `packages/core/src/analytics/filter.ts`.
4. **Core outcome labels:** Update `PROCESS_OUTCOME_LABELS` in `packages/core/src/models/process-outcome.ts` (and `docs/00-handoff.md` + `docs/design/design-direction.md`).

---

## 9. Decisions for Ikram to Confirm Before Lab Build

| # | Decision | Recommendation |
|---|---|---|
| **E1** | **Grading panel star shortcut:** use **`R`** to focus the 1–5 star group (then `←`/`→` or `1`–`5`, and `0`/`Backspace` to clear), matching `G`/`S`/`M`/`E`? | **Yes** (`1`–`9` are already used for rule cycling). |
| **E2** | **Unrated, clean, non-A+ graded trade in tables:** show a quiet `—` in the star slot (with `"4/5 rules kept · not rated"` in the tooltip), distinct from `"Not graded"`? | **Yes** — keeps rows aligned and avoids showing 5 empty stars. |
| **E3** | **Outcome-bias threshold:** trigger the warning when `avg(winners) - avg(losers) >= 0.5` stars with `n ≥ 10` rated trades on each side? | **Yes** (`0.5★` is a clear half-star skew without false alarms). |
| **E4** | **Rename "Process vs outcome" → "Rules vs results"** with plain labels (`Kept rules · won`, `Kept rules · lost`, `Broke rules · won`, `Broke rules · lost`)? | **Yes** (Claude's recommendation; stored keys/URLs stay unchanged). |
| **E5** | **Dashboard placement for the 2×2 matrix:** **Option A** (3rd tab `Discipline \| Rules vs results \| Health` inside `Scores`), **Option B** (keep inside `Discipline` tab), or **Option C** (own Dashboard card)? | **Option A** (keeps 8 cards and prevents `Scores` card overflow; Progress card untouched). |
