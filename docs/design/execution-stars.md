# Execution Stars Beside Rule-Based Grading — Design Proposal

12 Dec 2026 · Owner: Ikram · Design: Gemini · Status: **Proposal — awaiting Ikram's approval before building `/lab/*` screens**

---

## 1. Decision Summary

Every graded trade carries **two separate measures** that are never blended together:

| Measure | Nature | Source | Effect on Verdict / Discipline / A+ |
|---|---|---|---|
| **Rules followed** | Objective (unchanged) | Computed from the trade's locked grade snapshot (`passed / total`). | Determines Verdict (`Within the rules`, `Rule break`, `Discretionary`), Discipline score, **gold A+ laurel**, and **crimson `✕`**. |
| **Execution stars** | Subjective (new) | Trader picks **1–5 stars** while grading. **Optional** — never blocks Save. | **None.** Never changes the verdict, laurel, Discipline, or Process vs outcome. |

Old trades simply have no stars (`null`). Saved grades never change (CLAUDE.md non-negotiable 3).

---

## 2. Visual System & Accessibility Rules

- **No gold on stars:** Gold is reserved for action, active, focus, and achievement (`design-direction.md §5.1`).
  - **Filled star:** `text-foreground fill-current` (ink `#0F1626` on Marble, off-white on Midnight — high contrast, never brass).
  - **Empty star:** `fill-none text-muted-foreground` (`strokeWidth={1.5}`, ≥ 3:1 non-text contrast on both themes).
  - **A+ laurel:** Keeps its gold/bronze achievement token (`APlusLaurel`).
  - **Rule break `✕`:** Keeps `text-crimson`.
- **Tokens only:** Zero raw hex values in components.
- **Screen-reader text:** Every star readout carries a plain text equivalent: `"4 of 5 stars, your execution rating"`. In compact rows, the combined `aria-label` includes both measures (e.g. `"4 of 5 stars, your execution rating · Rules kept: 5/5, A+"`).

---

## 3. Screen-by-Screen Spec (Lab Build After Approval)

### 3.1 Grading Panel (`components/grading/grade-panel.tsx`, `/lab/grade`)

- **Placement:** Directly inside the **Score and verdict** panel (left rail on `lg+`, compact row above the sticky bottom bar on `< lg`) so it sits right beside the verdict without breaking the rule-checking flow.
- **Prompt wording:**
  - Label: **`Execution rating`** + quiet **`Optional`** tag.
  - Helper line: **`How well did you execute? Ignore the P&L.`**
- **Control & interaction:**
  - 5-button `role="radiogroup"` (`aria-label="Execution rating"`), each star `40×40px` min tap target on mobile (`max-sm:min-h-10 max-sm:min-w-10`), `32×32px` on desktop, with hover preview highlighting stars `1..n`.
  - Clicking (or pressing `Enter`/`Space` on) the **already-selected** star clears the rating back to unrated (`null`).
  - `Backspace` or `Delete` while focused inside the picker clears the rating.
- **Keyboard shortcuts (`components/grading/keys.ts`):**
  - `1–9` is already taken by **Cycle a rule in the current group**.
  - **Proposed key:** **`R`** (mnemonic for **R**ating, completely free in `GRADE_KEYS`).
    - Pressing **`R`** anywhere in the grading panel focuses the Execution rating `radiogroup` (the selected star, or star 1 if unrated).
    - While focused inside the `radiogroup`: **`←` / `→`** moves and selects `1–5`; pressing **`1`–`5`** directly picks that star (or clears if already selected); **`Backspace` / `Delete`** clears; **`Esc`** returns focus to the rule groups.
  - Shortcuts stay hidden on the canvas (`aria-keyshortcuts="R"` on the `radiogroup`, and one line added to the `?` shortcut reference sheet: `["R", "Execution rating (1–5 stars, optional)"]`).
  - **Speed check:** Grading a clean trade stays well under 30 seconds (`A` → `S` → `R` → `4` → `Enter`).

---

### 3.2 Compact Rows & Alignment Fix (`components/grade-mark.tsx`, `components/star-rating.tsx`, `components/trades/rating-cell.tsx`)

Applies to **Trade tables**, **Trades → Day cards**, **Notebook trade list**, and **Backtest session trade list**.

- **One compact mark per row:** **Execution stars + A+ laurel (or crimson `✕`)**.
  - The rules-kept count (`"5/5 sections"` or `"9/10 rules"`) moves to the **tooltip** and the **Trade page**.
  - **Unrated graded trade:** Never renders 5 empty stars.
    - Unrated + **A+**: shows the gold **A+ laurel** only.
    - Unrated + **Rule break**: shows the crimson **`✕`** only.
    - Unrated + **Within rules (non-A+)**: shows a quiet muted `—` (with tooltip `"Rules kept: 4/5 · Not rated"` so graded status is still readable on hover/focus, and distinguishable from ungraded `"Grade"` / `"Not graded"`).
    - **Discretionary**: shows the `Disc.` tag (plus filled/empty stars beside it if the trader chose to rate execution).
- **Fixed-width alignment fix (included in the same PR):**
  - **Root cause today:** `✕` renders only on rule breaks and the laurel renders only on A+, causing numbers/marks to shift horizontally across rows.
  - **Fix:** Give the compact mark a **3-slot fixed grid** (`inline-grid grid-cols-[1rem_4.25rem_1rem] items-center gap-1`) so every row lines up vertically in both Midnight and Marble and at `375px`:
    1. **Leading slot (`1rem` / `16px`):** crimson `✕` on rule break, else empty reserved slot.
    2. **Centre slot (`4.25rem` / `68px`):** 5 compact stars (`12px` each, `gap-0.5`), or `Disc.` pill, or muted `—` when unrated.
    3. **Trailing slot (`1rem` / `16px`):** gold `APlusLaurel` on A+, else empty reserved slot.
  - Right-aligned table columns (`Rating` / `Rules kept`) keep every `✕`, star cluster, and laurel vertically aligned down the entire column.

---

### 3.3 Trade Page Grade Card (`components/trade/grade-summary.tsx`)

Both measures appear side by side with plain labels above the collapsible rule sections:

- **Rules kept:** `Rules kept` · **`5/5`** (or `9/10 rules`) + **gold A+ laurel** (or crimson `✕` on rule break).
- **Execution:** `Execution` · **`★★★★☆`** `4/5 (your rating)` (or `Not rated` in muted text when `executionStars` is `null`).
- **Outcome & Verdict:** Existing `OutcomeChip` (`Earned win`, `Good loss`, `Lucky win`, `Earned loss`, …) and `VerdictBadge` (`Followed`, `Rule break`, `Discretionary`) remain unchanged beside them.
- In Notebook's slim 1-row expandable `GradeSummaryBar`, the compact mark shows stars + laurel/✕ followed by `5/5 · Model`.

---

### 3.4 Filters (`components/filter-panel.tsx`, lab filter store)

- The existing **"Trade rating"** filter group becomes **Execution rating** with options:
  - `5 stars`, `4 stars`, `3 stars`, `2 stars`, `1 star`, and `Not rated`.
- **Process vs outcome** (`Earned win`, `Good loss`, `Lucky win`, `Earned loss`, …) stays as its own separate filter group.

---

### 3.5 Reports → Process vs Outcome (`/lab/reports/grades`) — Outcome-Bias Check

Add a new **"Execution rating vs outcome"** card below the Process vs outcome table/chart on `/lab/reports/grades`:

- **Layout:** 3-row summary (or 3 side-by-side stat tiles on desktop, stacked on mobile) for **Winners**, **Breakevens**, and **Losers** (classified using each trade's net R and `breakevenR`, matching the rest of the app; unrated trades and No-R trades are excluded and counted in a quiet footnote: `"N graded trades have no execution rating"`).
  - Each row/tile shows:
    - Outcome label (`Winners`, `Breakevens`, `Losers`)
    - Average execution rating as **tabular figure + visual star bar** (e.g. `4.4★` / `4.4 of 5`)
    - Rated trade count (`of N trades`)
    - Greyed (`text-muted-foreground`) + `Low sample` badge when `count < 10` (matching `isSmallSample`).
- **Outcome-bias rule & exact wording:**
  - Let $\Delta = \text{avgStars}(\text{winners}) - \text{avgStars}(\text{losers})$.
  - **Threshold:** $\Delta \ge 0.5$ stars (with at least 1 rated winner and 1 rated loser).
  - **Exact sentences:**
    1. **Bias detected, adequate sample** ($\Delta \ge 0.5$, winners $\ge 10$ and losers $\ge 10$):
       > `⚠ Winners average 4.4★ against 2.9★ on losers (+1.5★). Your ratings may be following the result rather than execution.`
    2. **Bias detected, small sample** ($\Delta \ge 0.5$, either side $< 10$ rated trades):
       > `⚠ Winners average 4.4★ against 2.9★ on losers (+1.5★), on a small sample. Watch whether your ratings are following the result.`
    3. **No bias detected** ($\Delta < 0.5$, both sides have rated trades):
       > `Winners (3.8★) and losers (3.6★) are rated similarly — your ratings look independent of the result.`
    4. **Insufficient sides or no ratings yet:**
       - Only one side rated: `Rate both winning and losing trades to check whether your stars follow the result.`
       - Zero rated trades: `Rate execution while grading to check whether your stars follow the result.`
- **Warning styling:** Uses `text-warn` (foreground text with ochre `⚠` icon, per `design-direction.md §5.1`), never crimson and never ochre text.

---

### 3.6 Dashboard Scores Card — Recommendation: No Change

- **Recommendation:** Leave the Dashboard **Scores** card unchanged (keep Discipline bars, Process vs outcome 2×2, and top 3 costliest rules; keep the Dashboard **Progress** card untouched).
- **Why:** Execution stars are a subjective self-check whose value comes from being paired with the outcome-bias check on Reports → Process vs outcome. Putting an average-star KPI on the Dashboard risks turning it into a vanity score to maximise rather than an honest execution rating.

---

## 4. Lab Fixture Plan (Sample Data)

Add optional `executionStars?: 1 | 2 | 3 | 4 | 5 | null` to the **lab fixtures only** (`apps/web/src/lab/fixtures.ts`, clearly labelled **"Sample"** on `/lab/reports/grades` and `/lab/grade`):

- Assign realistic sample ratings to the 11 graded trades in the November fixture month (leaving 1 graded trade unrated to verify the unrated state, and keeping 19 Nov ungraded):
  - **Winners (5 rated):** e.g. 5★, 4★, 5★, 4★, 4★ (avg `4.4★`)
  - **Breakevens (2 rated, 1 unrated):** e.g. 4★, 3★, `null` (avg `3.5★`)
  - **Losers (4 rated):** e.g. 4★ (good loss), 3★, 2★ (rule break), 2★ (rule break) (avg `2.8★`)
- This produces a clear `+1.6★` small-sample delta so Ikram can visually verify the outcome-bias banner, greyed `< 10` counts, unrated graded row, rule-break `✕` + stars alignment, and A+ laurel + stars alignment across both Midnight and Marble themes.
- New/updated lab routes will be registered in `apps/web/src/lab/routes.ts`.

---

## 5. Handoff Scope for Claude (Live Wiring After Lab Approval)

The lab PR will **not** touch migrations, server actions, live `lib/**` loaders, or `docs/00-handoff.md`. After Ikram approves the lab PR, Claude will wire:

1. **Migration `0036`:** Add nullable `execution_stars smallint check (execution_stars between 1 and 5)` to `public.trade_reviews`; update `save_review` RPC to accept and validate `p_execution_stars` (nullable).
2. **Types & loaders:** Regenerate `database.types.ts`; thread `executionStars: number | null` through `StoredReview`, `TradeListRow`, `AnalyticsTrade`, and `GradeDraft`.
3. **Filters:** Add `stars=` URL param (`1`–`5`, `unrated`) to `apps/web/src/lib/analytics/filter-params.ts` and `packages/core/src/analytics/filter.ts`.
4. **Reports live loader:** Compute the outcome-bias summary (`winners`, `breakevens`, `losers` avg stars & counts) in `packages/core` / `apps/web/src/lib/reports/buckets.ts` and pass it into the live `/reports/grades` page.
5. **Docs:** Update `docs/00-handoff.md` and `docs/research/feature-parity.md`.

---

## 6. Decisions to Confirm Before Building the Lab

| # | Question | Proposed Default |
|---|---|---|
| **E1** | Keyboard shortcut in Grade panel | **`R`** focuses the 1–5 star `radiogroup` (`← →` or `1–5` inside it, click/Space/Backspace clears, `Esc` returns to rules). |
| **E2** | Unrated graded trade (within rules, non-A+) in compact tables | Quiet muted **`—`** in the centre slot with tooltip `"Rules kept: 4/5 · Not rated"` (never empty stars). |
| **E3** | Outcome-bias warning threshold | **$\ge 0.5\text{★}$** higher average on winners than losers, with explicit `"on a small sample"` phrasing when either side has $< 10$ rated trades. |
| **E4** | Dashboard Scores card | **No change** (keep stars out of the Dashboard KPI/Scores cards). |
