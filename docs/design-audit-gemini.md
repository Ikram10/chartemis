# Chartemis — Full UI & UX Audit

11 Dec 2026 · Branch: `gemini/design-audit` · Base: `main` (`58fce6c1`) · Read-only audit, no code changed.

**Scope:** Every live screen in `apps/web/src/app/(app)/**` and `apps/web/src/app/sign-in/**`, all shared UI/chart/shell components in `apps/web/src/components/**`, design tokens in `apps/web/src/app/globals.css`, and 25+ rendered captures in `design/screens/` across Midnight, Marble, mobile (`375px`), desktop (`1440px`), and ultrawide (`2560px`).

**Baseline:** Items already resolved by the 25 Nov UX review, 4 Dec trader review (V1.1 P0/P1), V1.2, Design Refresh (Phases 1–4), and UI Upgrade PRs 1–4 are excluded unless a gap, regression, or decision worth challenging remains on `main` today.

**Effort key:** `S` = < 1 day (small, isolated PR) · `M` = 1–2 days (single focused PR) · `L` = multi-PR or schema/query change.

---

## 0. Executive Verdict (What's Wrong First)

Chartemis's **analytical engine and visual baseline are now strong**: Midnight Brass, tabular Inter typography, R-net-of-costs maths, rule snapshots, prop buffers in R, live-vs-backtest drift, and the Weekly Review screen are genuinely ahead of TradeZella and Edgewonk.

Six classes of problems now hold it back from feeling like a finished, commercial-grade trading platform:

1. **Active user-facing bugs on `main`:**
   - Typing decimals (`.`), trailing zeros (`.0`), or negative swap credits (`-`) breaks in `/add-trade` and `/trades/[id]/edit` (`NaN` renders directly in the input).
   - `DailyRBars` mis-labels the "best day" on any week containing a no-trade day — painting Friday's `-0.06R` loss in **green** while leaving Thursday's `+4.18R` unlabelled.
   - Non-USD accounts (GBP/EUR) render `$` across every Dashboard chart and every Report screen.
   - Live production tabs `/models/[slug]/missed` and `/models/[slug]/notes` still display internal `"(Phase 4)"` placeholder copy.
   - Native `<input type="time">` fields in `Settings → Sessions & windows` clip `"AM"`/`"PM"` behind the clock icon on every row; `Backtest` buttons reference a non-existent `ring-control-border` token; Weekly Review renders a double warning triangle (`⚠ ⚠`).
2. **Earlier design decisions that now hurt daily flow and commercial users:**
   - Hiding *every* shortcut hint (PR #105) while leaving `tabIndex={-1}` on Backtest `Side` and `Next day` makes power features undiscoverable and breaks keyboard Tab order.
   - Removing `TodayCard` from the Dashboard once trades exist strands Open P&L entry, the Weekly Review "Rule to watch", and News release times on `/today` — while `/today` has **no sidebar link**.
   - A 2-point straight dashed "Running P&L" line dominates `/trades/[id]` (and 12× on Trades → Day), pushing actual Screenshots and Notes below the fold.
   - Trade Detail's Strategy tab and Notebook's Trade Note repeat the same grade across 3 stacked cards, pushing the Notebook editor ~1,200px below the fold.
   - Commercial non-FX traders are locked out of turning on Risk/Session/News toggles without applying Ikram's London/NY FX template first.
3. **Live `/trades` table lags the lab:** Hard-capped at 500 trades with no column sorting, no search, no pagination, and switching between Day / Week / Table drops all active URL filters.
4. **Navigation & IA friction:** `Today` has no sidebar link; `Trading accounts` in the main sidebar ejects the user into the Settings sidebar; `Settings → Content` opens a page titled `Tags`; Reports explodes every tag category into a 16-item `Edge` list; dead `$ / % / R / pips` switches appear on Settings, Progress, and Today Close.
5. **Responsive breaks at 375px and 1024px:** Filters panel (`46px` columns), Settings → Instruments (`824px` grid), Settings → News (`680px` rows), Models → RulesEditor (`732–940px` grid), Trades → Week (`grid-cols-5`), Notebook (`174px` editor at 1024px; 900px stacked above note on mobile), Grade (`256px` left rail at 1024px; crushed mobile footer without conflict Reload), and sticky `PageHeader` colliding with sticky sidebars on Reports and Trades.
6. **Accessibility & design-system drift:** `InfoTip` is `14×14px` (fails WCAG 2.2 AA 24px target minimum), untappable on touch, and double-reads to screen readers; mobile chips are `28px` tall; Grading `radiogroup` controls lack roving `tabIndex`; solid-ink selected pills on Today Close and Weekly Review clash with the Marble primary button; `DashboardGrid` still has an 8-card vs 7-card mismatch, a stale 10-card skeleton, and a 2,000px-wide Balance pancake at 2560px.

---

## 1. Challenging Earlier Decisions

These earlier decisions were reasonable when made, but real usage across the finished app exposes clear trade-offs worth revisiting:

| # | Earlier decision | Why challenge it now | Proposed direction | Proposal |
|---|---|---|---|---|
| **C1** | **Hide all shortcut hints globally** (8 Dec, PR #105) + **`tabIndex={-1}`** on Backtest row buttons (7 Dec, V1.2 P1) | Keeping the canvas clean was right, *not* deleting shortcuts from `?` / `⌘K` too. New users cannot discover `B/S/N/D/T/L/E` or `1–9/A/M/S/E`, and `tabIndex={-1}` traps keyboard-only users on `Long`. | Keep buttons clean on canvas, restore key hints inside `⌘K` / `?` (plus a `?` local shortcut sheet on Grade & Backtest), and keep `Side` / `Next day` Tab-reachable by default. | `P1-1` |
| **C2** | **Remove `TodayCard` from Dashboard once trades exist** (10 Dec, UI upgrade PR 2) + **omit `Today` from main Sidebar** (18 Nov, Q10) | Leaves **no sidebar entry** to `/today` once you leave Dashboard; strands **Rule to watch**, **News times**, and **Enter open P&L** (which `ChallengeCard` tells you to enter on the Today card!); still fetches 6 queries and flashes a 160px skeleton on every Dashboard load. | Add **Today** to the main sidebar (top operational group), put **Rule to watch** + **Next news** in Dashboard's `TodayBanner`, add **Enter open P&L** directly on `ChallengeCard`, and remove the dead Dashboard `Today()` Suspense fetch. | `P1-2` |
| **C3** | **Lead Trade Detail & Trades Day cards with fill-only `Running P&L`** (4B / V1.1 P1-2) | Without M1 tick data (V2), a 1-exit trade draws a 2-dot straight dashed diagonal line in a 750×380px hero slot (and repeats 12× on Trades → Day), adding zero information beyond the Result Band while pushing **Screenshots** and **Notes** below the fold. | Lead `/trades/[id]` right pane with **Screenshots + Notes** (default `Running P&L` only when `fills.length > 2` i.e. multi-partial trades). On Trades → Day, replace 1-trade straight-line sparklines with compact trade pills (Grade + Model + Setup + R). | `P1-3` |
| **C4** | **Render full 3-card Grade block (Stars + Rules by section + Hard rules) inside Trade Strategy tab & Notebook Trade Note** (4C / 4E) | Repeats the exact same failed rule and reason up to 3 times, splits hard rules out of their own section, and pushes the Notebook editor **~1,200px below the fold** — defeating the purpose of opening a trade note in Notebook. | Collapse Grade to **one unified list** (section rows with inline `Hard` lock badges, failed sections open, passed collapsed) on Trade Strategy, and show a **compact collapsible Grade summary bar** above the editor in Notebook so writing starts above the fold. | `P1-4` |
| **C5** | **Keep `Trade win %` and `Day win %` side by side on Dashboard Row 1 while omitting `Expectancy`** (Design direction §2.2 / PR 3) | On low-frequency intraday models (1 trade/day), `Trade win %` and `Day win %` are literally identical (`42%` and `42%`, same `5/3/4` bar), while **Expectancy (`+0.88R`)** — the #1 figure for an R-based journal — is absent from the Dashboard KPI row. | Replace `Day win %` in Row 1 with **Expectancy** (with Avg win / Avg loss or R-distribution), moving `Day win %` to the Calendar header or Reports → Overview. | `P1-5` |
| **C6** | **Explode every tag category into Reports → `Edge` left nav (16+ items)** (V1.1 P1-3) | Scales poorly as commercial users add custom tag categories; turns the Reports sub-nav into a 20+ item list and leaves mobile with a 20-link horizontal strip. | Make **Tags** a single entry under `Edge` (`Edge` drops from 16 items to 8) with category pills/tabs inside the Tags screen. | `P1-6` |
| **C7** | **Template-gated toggles in Trading Settings + FX-only onboarding preset** (3R-ii-a) | Switching on Risk per trade, Daily stop, or Anchor zone is `disabled` unless a template supplies a starter value; Getting Started offers only `"Use the London/NY FX setup"`. Blocks non-FX commercial traders (futures, indices, crypto, equities). | Allow toggling any rule on with sensible default / empty focused input independent of templates; offer market-neutral quick-start presets (or a 30s "Pick your market" step) in Getting Started. | `P1-7` |
| **C8** | **Mount full `$ / % / R / pips` switcher on Settings, Progress, and Today Close** (1C-xi / 4D) | 3 of the 4 units are inert on those screens — clicking `%` or `pips` on Settings → Risk or `/today/close` does nothing, eroding trust in global controls. | Mount a standalone **Privacy toggle** on screens without multi-unit figures, keeping `$ / % / R / pips` strictly where units actually change values. | `P1-8` |
| **C9** | **Backtest Compare uses `brass` (brand hunt line) for Backtest and muted blue for Live** (6A / 6C) | Brass is Chartemis's signature "your edge" line; giving it to the *simulated* curve visually demotes the trader's *real-money* live equity curve. | Assign **brass** to the **Live** curve (solid) and a quiet muted/moonlight dashed line to **Backtest** (the benchmark). | `P2-5` |

---

## 2. Prioritised Proposals

### P0 — Fix Immediately (Bugs, Broken Input, Wrong Data Labels & Major Layout Breaks)

#### P0-1. Fix broken decimal, trailing-zero, and negative-swap input in Add trade & Edit trade
- **Problem:** `apps/web/src/components/entry/add-trade.tsx:87, 433-452, 525-531` parses every keystroke through `Number(v)` straight into controlled numeric values. Typing `"1."` immediately strips the decimal point; typing `"1.105"` drops `"0"` to `"1.15"`; typing `"-"` for a negative swap credit renders literal `NaN` in the input. Additionally, privacy mode switches Lots/Commission/Fee/Swap inputs to `type="password"` (`add-trade.tsx:227, 436-449`), triggering browser password-save prompts and hiding what the user is typing, and saving calls `window.location.assign` (`add-trade.tsx:234`) causing a full hard reload.
- **Proposed change:** Store raw string drafts per input field (matching `entry-row.tsx`) and parse numbers only for live R derivation and submission; keep `type="text"` on active entry fields (masking only readouts in privacy mode); replace `window.location.assign` with `router.push`.
- **Screens affected:** `/add-trade`, `/trades/[id]/edit`.
- **Effort:** `M`

#### P0-2. Fix Recharts `DailyRBars` mis-labelling losing days in green on weeks with a no-trade day
- **Problem:** In `apps/web/src/components/charts/series-charts.tsx:112, 158-161, 211-230`, `extremes(points)` computes `best` and `worst` indexes over the full `points` array (including `plotted: null` no-trade days), but Recharts `<LabelList>` skips `null` entries when numbering `index`. On any week with a no-trade day before the best day (visible in `design/screens/app-shell-trades-week__midnight.png` on both `9–13 Nov` and `2–6 Nov`), Friday's `-0.06R` loss is labelled **green** (`colors.win`) as the best day while Thursday's `+4.18R` / `+3.95R` bar gets no label.
- **Proposed change:** Match `best` and `worst` by `day` key (or pre-compute `extremeLabel` on each point object and pass it to `LabelList`), never by `LabelList` callback `index`. Add a unit test covering a 5-day week with a mid-week `trades: 0` day.
- **Screens affected:** `/trades/week`, Dashboard (`Daily net R`), Reports (`Overview`, `Performance`).
- **Effort:** `S`

#### P0-3. Thread account currency through Dashboard charts & Reports (stop hardcoding `$` for GBP/EUR)
- **Problem:** `apps/web/src/lib/view-mode.ts:132-133` hardcodes `formatUsd` / `compactUsd` in `unitFor("currency")`, and `dashboard-grid.tsx:131-132`, `stat-parts.tsx:81`, and `overview-tab.tsx:230, 263-264` call it without currency. Any trader with a GBP (`£`) or EUR (`€`) account sees `$` across all Dashboard charts, Calendar, Recent Trades, Drawdown, Balance, and every Report table/chart when switching to currency mode.
- **Proposed change:** Add an account `CurrencyProvider` (mirroring `StepsProvider`) and pass `currency` into `unitFor` / `unitIn` and Overview's commission/swap formatters (showing mixed-currency fallback `"—"` / R only when selected accounts genuinely mix currencies).
- **Screens affected:** `/` (Dashboard), `/reports/*` (all 15+ report screens).
- **Effort:** `M`

#### P0-4. Remove live `"(Phase 4)"` placeholder tabs on Models and fix factual Progress copy bug
- **Problem:** Two live production routes — `/models/[slug]/missed` and `/models/[slug]/notes` (`apps/web/src/components/models-next/model-page.tsx:176-179`) — render internal placeholder text: `"Missed trades you log against this model show here (Phase 4)."` and `"Notes you write about this model show here (Phase 4)."`. Separately, `/progress/edit` (`apps/web/src/components/progress/progress-rules-editor.tsx:123`) tells users *"turning a rule off leaves past days' results as they were scored"*, contradicting Q143 (results recompute on read across the last 13 weeks).
- **Proposed change:** Wire `/models/[slug]/missed` to display actual missed trades logged against that model (data already exists in `trades`), hide `/models/[slug]/notes` until model-linked notes exist (per 3R-iv "no unbuilt screens in live UI"), and correct the `/progress/edit` copy to state that changes re-score the last 13 weeks while saved trade grades stay locked.
- **Screens affected:** `/models/[slug]/missed`, `/models/[slug]/notes`, `/progress/edit`.
- **Effort:** `M`

#### P0-5. Fix broken Backtest `ring-control-border`, `TimeInput` AM/PM clipping, Grade `.toFixed(5)`, and double `⚠ ⚠`
- **Problem:** Four crisp visual bugs currently live on `main`:
  1. `apps/web/src/components/backtest/entry-row.tsx:877, 914, 951` uses `ring-control-border`, which is not a defined Tailwind colour token (`globals.css` exposes `--color-input`), leaving `Next day`, `Long/Short`, and `Exit at` buttons borderless (WCAG 1.4.11 fail).
  2. `apps/web/src/components/trading-settings/parts.tsx:248` gives `<Input type="time">` a `w-28` (`112px`) width that clips `"AM"`/`"PM"` behind the browser clock icon on every session & window row (visible in `design/screens/settings-sessions__midnight.png`).
  3. `apps/web/src/components/grading/grade-panel.tsx:868-879` hardcodes `.toFixed(5)`, turning JPY (`154.32`), Gold (`2650.5`), and Futures (`5900.25`) into `5900.25000`.
  4. `apps/web/src/components/review/week-review.tsx:411, 421, 587` prepends a Unicode `⚠` inside an element with `text-warn` (which injects an ochre SVG `⚠` via `::before`), producing `⚠ ⚠`.
- **Proposed change:** Replace `ring-control-border` with `ring-input` (or `border-input`); replace native `<input type="time">` in `TimeInput` with a 24-hour `HH:MM` text input (matching Backtest & Add trade and matching the 24-hour timeline right above it); format Grade prices with `formatPrice(v, trade.priceDigits)`; strip the manual `"⚠ "` prefix in `week-review.tsx`.
- **Screens affected:** `/backtest/[session]`, `/settings/sessions`, `/grade`, `/grade/[id]`, `/review`, `/review/[week]`.
- **Effort:** `S`

#### P0-6. Fix mobile (`375px`) and tablet (`1024px`) horizontal overflow & crushed layouts
- **Problem:** Multiple live screens overflow horizontally or crush content into unreadable widths:
  - **Filters panel** (`filter-panel.tsx:106, 138`): `grid-cols-[180px_1fr]` + `grid-cols-2` leaves `46px` per checkbox column at 375px.
  - **Settings → Instruments** (`instruments-page.tsx:263`): 824px 6-column grid with no scroll overflows 375px, 768px, *and* 1024px (736px available).
  - **Settings → News** (`news-page.tsx:102`): 680px non-wrapping flex rows overflow cards on mobile/tablet.
  - **Models → RulesEditor** (`rules-editor.tsx:54`): 732–940px grid has no `overflow-x-auto`.
  - **Notebook** (`live-notebook.tsx:464`): 3-column grid at 1024px leaves **174px** for the TipTap editor; on mobile (`<1024px`), tapping a note renders ~900px of folders + list above the note; `rich-editor.tsx:97` uses fixed `h-10` so wrapped toolbar icons spill over text.
  - **Grade** (`grade-panel.tsx:124, 849, 1240-1273`): orphaned `max-sm:ml-8` indents every mobile rule; `lg:` squeezes left rail to `256px` (colliding 3-col prices); mobile bottom bar leaves `~77px` for verdict/errors and drops the 409 conflict `Reload` button.
  - **Trades → Week** (`live-periods.tsx:286`) & **Weekly Review** (`week-review.tsx:50`): `grid-cols-5` squeezes day tiles to `~54px` at 375px.
  - **Mobile `PageHeader` View button** (`page-header.tsx:46-48, 87-88`): reads lab store instead of URL state, showing stale `"All time"` and omitting active live filter count.
  - **Sticky `PageHeader` collision** (`page-header.tsx:66` vs `reports-nav.tsx:180` & `live-periods.tsx:487`): sticky header covers the top of sticky Reports nav and Trades mini calendar.
- **Proposed change:** Stack Filters panel to category tabs/accordion below `sm`; wrap/card-stack Instruments, News, and RulesEditor below `xl`/`lg`; use master-detail navigation (`← Back to folder`) on Notebook `<lg` and 3 columns only from `xl` (plus `min-h-10 py-1.5` on TipTap toolbar); remove `max-sm:ml-8`, widen Grade left rail to `minmax(22rem,1fr)` with `@container` 2-col prices, and put Grade mobile errors/Reload on a full-width strip above buttons; make 5-day strips `grid-cols-2 sm:grid-cols-5` (or horizontal snap scroll); sync live URL range + filter count into `PageHeader`; keep only title + toolbar sticky and offset child sticky rails to `top-20`.
- **Screens affected:** Filters panel, `/settings/instruments`, `/settings/news`, `/models/[slug]/rules`, `/notebook/**`, `/grade/**`, `/trades/week`, `/review/**`, `/reports/**`, `/`.
- **Effort:** `L` (split cleanly into 2 PRs: Shell/Filters/Notebook/Grade, then Settings/Models/Trades/Review)

#### P0-7. Fix Getting Started "Undo" persistence, Trades view-tab filter loss, and Today Close draft safety
- **Problem:**
  1. `apps/web/src/components/dashboard/getting-started.tsx:35-43` calls `onDismiss()` immediately on Dismiss, while Undo only resets local state — reloading permanently hides Getting Started.
  2. `apps/web/src/app/(app)/trades/periods-page.tsx:26, 42` links Day / Week / Table to bare routes, silently wiping all active URL filters and date range on switch.
  3. `apps/web/src/components/today/live-today.tsx:92-115, 167-178` has no unsaved-changes guard or draft recovery on `/today/close`, while restoring an abandoned Prepare draft and submitting it silently when clicking `Close day`.
  4. `apps/web/src/components/trade/live-trade-page.tsx:256` remounts `<Tabs>` on resize across `1280px` (`key={wide ? "wide" : "narrow"}`), wiping active tab & unsaved MAE/MFE edits.
- **Proposed change:** Delay `onDismiss()` until undo expires or add `onRestore`; preserve `useSearchParams()` in `LiveViewTabs`; scope localStorage drafts and `beforeunload` separately to Prepare and Close; replace `key={wide}` with controlled tab fallback.
- **Screens affected:** `/`, `/trades`, `/trades/day`, `/trades/week`, `/today`, `/today/close`, `/trades/[id]`.
- **Effort:** `S`

---

### P1 — High-Impact UX, Information Architecture & Decision Challenges

#### P1-1. Restore discoverable keyboard shortcuts (`⌘K` / `?`) & fix Backtest Tab-order traps (Challenge C1)
- **Problem:** PR #105 removed shortcut labels everywhere — including inside `command-palette.tsx:169-171` (even though its own comment at line 20 says `?` lists keys). Simultaneously, `entry-row.tsx:853, 867, 897, 945` sets `tabIndex={-1}` on `Next market day`, `Next day`, `Long/Short`, and `Exit at`, making `Short` unreachable by Tab for keyboard-only users, and `commands.ts:31-54` omits 13+ live routes (`/review`, `/reports/grades`, `/reports/compare`, `/backtest/compare`, bucket reports, tools).
- **Proposed change:** Keep the working canvas free of noisy keycap badges, **but** (1) render shortcuts inside the `⌘K` / `?` Command Palette, (2) add a compact `?` Shortcut Reference popover/sheet for local-key pages (Grade & Backtest), (3) remove `tabIndex={-1}` from Backtest `Side` and `Next day` (or make skip-tab an opt-in "Fast Tab" toggle), and (4) register all missing live routes in `commands.ts` (including `G W` for Weekly review) and focus the destination `<h1>` after palette navigation.
- **Screens affected:** App shell (`⌘K`/`?`), `/grade/**`, `/backtest/[session]`.
- **Effort:** `M`

#### P1-2. Put `Today` in the sidebar, restore Dashboard operational signals & kill Dashboard CLS (Challenge C2 & A6)
- **Problem:** Once you leave Dashboard, there is **no sidebar link to `/today`**. Meanwhile, `app/(app)/page.tsx:73-75, 349-350` still runs 6 queries and flashes an `h-40` skeleton for `Today()` only to return `null` when trades exist — stranding `Rule to watch`, `News today` release times, and `Enter open P&L` (while `challenge-card.tsx:154` still instructs users *"enter it on the Today card"* with no link!). Additionally, `app/(app)/page.tsx:246-253` still passes the 8th `Progress` card contradicting `dashboard-grid.tsx:176-178`, `WidgetsSkeleton` (`page.tsx:157-166`) still mocks the old 10-card layout with an `h-[900px]` calendar causing huge CLS, and `TodayBanner` / `LiveToday` highlight `Grade` as active on 0-trade days even while the CTA says `"Close the day"`. Also, `Trading accounts` in the main sidebar jumps out of the app sidebar into the Settings sidebar (`sidebar.tsx:45`).
- **Proposed change:**
  1. Add **Today** at the top of the main sidebar (right below Dashboard, or above Grade) so Prepare → Grade → Close is 1 click from everywhere.
  2. Surface **Rule to watch** (compact chip + marks) and **Next news event** in `TodayBanner` on Dashboard; mount the **Enter open P&L** trigger directly on equity-limit `ChallengeCard`s; remove the dead `Today()` Suspense block on populated Dashboards.
  3. Advance the `Prepare → Grade → Close` stepper to **Close** when `prepared && ungraded === 0`.
  4. Align `app/(app)/page.tsx` with the 7-card `DashboardGrid` (removing the duplicate Progress card since Streak is in TopBar, and fixing `WidgetsSkeleton` to match) and give `Trading accounts` a clear visual external/settings cue or keep the main sidebar visible with an inline Accounts page.
- **Screens affected:** Sidebar, `/` (Dashboard), `/today`, `/today/close`.
- **Effort:** `M`

#### P1-3. Re-prioritize Trade Detail (`/trades/[id]`) & Trades Day cards around Screenshots and Execution (Challenge C3)
- **Problem:** On `/trades/[id]` (`live-trade-page.tsx:371-404, 622-661`), a 750×380px `Running P&L` card drawing a single straight dashed line between 2 fills occupies the prime top-right viewport, pushing **Screenshots** and **Notes** below the fold. On `/trades/day` (`app-shell-trades-day__midnight.png`), 12 stacked day cards each repeat a 2-dot straight line + `"First entry, then the day's result at each close"`. Also on Dashboard `Recent trades`, the table shows only `Close | Symbol | Net` (no **Grade** or **Model**) and renders a 1-tab `"Recent trades"` tab bar with no second tab.
- **Proposed change:** On `/trades/[id]`, default the right pane to **Screenshots** (in a clean grid with click-to-zoom lightbox) + **Notes** side-by-side/tabbed, and move `Running P&L` to a secondary tab (auto-shown first only when `fills.length > 2`). On `/trades/day`, hide the intraday sparkline on 1-trade days and show a compact execution summary (Grade badge, Model, Setup, window, mistakes). On Dashboard `Recent trades`, drop the dead 1-tab underline and add a compact **Grade** column (`A+`, `B`, `✕`).
- **Screens affected:** `/trades/[id]`, `/trades/day`, `/` (Dashboard).
- **Effort:** `M`

#### P1-4. Consolidate the duplicated 3-card Grade view & put Notebook editor above the fold (Challenge C4)
- **Problem:** Both `/trades/[id]` (Strategy tab) and `/notebook/trade/[id]` render three stacked cards (`Grade` 5 stars → `Rules by section` → `Hard rules` → `Tags`), repeating failed rules and reasons up to 3 times and splitting hard rules away from their parent section (`design/screens/app-shell-trade-16-nov-strategy__midnight.png`). In Notebook (`design/screens/app-shell-notebook-trade__midnight.png`), this pushes the actual TipTap note editor **~1,200px below the fold**, and `Templates` floats alone on a separate row beneath the header.
- **Proposed change:** Merge the three Grade cards into **one clean `GradeSummary` card**: header with Letter + Score + Verdict + `Grade again`, then collapsible section rows containing *all* rules (with inline `Hard` lock badges and failed sections open by default). In Notebook, render a **slim 1-row expandable Grade summary bar** (`✕ 4/5 · SLQ · DXY swept… [Show rules ▾]`) above the TipTap editor so the editor is immediately visible above the fold; move `Templates` into the folder header/toolbar.
- **Screens affected:** `/trades/[id]` (Strategy tab), `/notebook/trade/[id]`, `/notebook/**`.
- **Effort:** `M`

#### P1-5. Upgrade live `/trades` table (sort, search, pagination, view modes) & Dashboard Row 1 KPIs (Challenge C5 & A4)
- **Problem:**
  1. Live `/trades` (`live-trade-table.tsx:25-114`) is capped at 500 trades with no pagination, no column sorting, no quick search, no `%`/`pips` mode support, no `Setup` or `Tags` column, underlined `Pair` links on every row, and an unclickable `"Not graded"` text label instead of a direct `Grade` link.
  2. On Dashboard Row 1, `Trade win %` and `Day win %` sit side by side showing identical `42%` (`5/3/4`) bars on 1-trade/day models, while **Expectancy (`+0.88R`)** is missing from the Dashboard KPI row, and `Net R` has awkward dead space at the bottom of its card.
- **Proposed change:** Add cursor/page pagination, clickable column sorting (Opened, Pair, Rating, Net, Net R), symbol/note quick search, `%` and `pips` mode rendering (with `withSteps` passed to `UnitControl`), row-click navigation (removing link underlines on every symbol), and direct `Grade` links on ungraded rows in `LiveTradeTable`. On Dashboard Row 1, replace `Day win %` with **Expectancy** (keeping `Day win %` in Reports → Overview and the Calendar header), and show Net `$` / `%` secondary readout inside the `Net R` hero card.
- **Screens affected:** `/trades`, `/trades/day`, `/trades/week`, `/` (Dashboard).
- **Effort:** `L` (split into Trades Table PR + Dashboard KPI PR)

#### P1-6. Simplify Reports IA & eliminate redundant rows / Low-sample clutter (Challenge C6)
- **Problem:**
  1. `Edge` in `ReportsNav` (`reports-nav.tsx`) lists **16 items** because every tag category is a separate sidebar link; below `1024px`, 20+ links dump into an un-scrolled horizontal row and hide `Export PDF`; at `1024px`, sidebar + ReportsNav leave only `504px` for charts.
  2. On `Reports → Overview` (`overview-tab.tsx`), `Results showing [Net v]` sits disabled above the hero in R mode, and `Average trade` (`+0.88R`) + `Trade expectancy (R, of 12)` (`+0.88R`) still duplicate each other back-to-back in R mode.
  3. `Reports → Grades` renders **5 separate `Low sample` pills** on one screen (`design/screens/reports-grades__midnight.png`), and `Models and rules` draws dotted underlines directly under `40px`/`28px` hero numerals (`design/screens/app-shell-reports-models__midnight.png`).
- **Proposed change:** Collapse all tag categories into one **Tags** item in `ReportsNav` with in-page category pills (`Edge` drops from 16 → 8 items); use a `"Report: [Name] ▾"` selector + Export button on `<lg`, and auto-collapse the main sidebar on Reports at `1024–1279px` (like Trade/Grade); hide the Net/Gross control in R mode and drop the duplicate `Average trade` row when in R mode; show at most **one** `Low sample` banner/pill per screen and remove dotted underlines from hero numerals.
- **Screens affected:** `/reports/**` (all report routes).
- **Effort:** `M`

#### P1-7. Make Trading Settings & Onboarding genuinely commercial (market-agnostic) (Challenge C7)
- **Problem:** In `risk-page.tsx:28-33`, `sessions-page.tsx:208`, and `news-page.tsx:162`, toggling on numeric Risk rules, zone anchoring, or limit-order cancellation is `disabled` when no template supplies a starter value. In `GettingStarted` (`app-shell__midnight.png`), the *only* quick-start option is `"Use the London/NY FX setup"` (3 FX models, EUR/USD + USD/CAD, London/NY UK clock), and below it sit 5 empty `—` KPI cards + a giant `No trades yet` box (3 stacked empty containers).
- **Proposed change:** Enable every Risk, Session, and News switch with sensible generic defaults (e.g. `1%` risk, `2%` daily stop, `15 min` cancel lead, or blank focused input) independent of any template. In `GettingStarted`, present 3–4 concise starter setups (e.g. *London/NY FX*, *US Indices / Futures*, *Blank custom*) and hide the 5 empty `—` KPI boxes while Getting Started is open so the onboarding checklist owns the screen cleanly.
- **Screens affected:** `/` (empty Dashboard), `/settings/risk`, `/settings/sessions`, `/settings/news`.
- **Effort:** `M`

#### P1-8. Fix Grade queue identity, primary-CTA hierarchy, and keyboard accessibility (roving `tabIndex`)
- **Problem:**
  1. In `Grade` (`design/screens/grade__midnight.png`), the left queue rail shows only `"19 Nov"` and `"12 Oct ⚠ Stop needed"` — no Pair, Side, or Net R. On a 3-trade day, all 3 rows read identically.
  2. While 16 rules remain ungraded, `Save & next` is a bright solid gold primary button even though it's blocked (`To save: 16 rules still to grade`), whereas `Mark all 16 met` (the action the trader actually wants) is muted secondary.
  3. `grade-panel.tsx:124-286, 949-982` gives every `role="radio"` button `tabIndex={0}` (40+ tab stops per trade, no arrow keys on `RuleRow`), re-attaches the `window` keydown listener on every render (line 598 missing dep array), and prints a verbose blue `"Checked for you: ... Change it if it's wrong."` paragraph under every auto-checked rule.
- **Proposed change:** Show `Pair · Side · Net R` (and time) on every queue row; visually elevate `Mark all N met` when rules remain blank and promote `Save & next` to full primary once gradable; implement standard WAI-ARIA roving `tabIndex` + Left/Right arrows per radiogroup; use a ref for the keydown handler; tighten auto-check helper text to a single crisp chip (`Auto-checked · editable`).
- **Screens affected:** `/grade`, `/grade/[id]`, `/backtest/[session]/grade/[id]`, Backtest grading drawer.
- **Effort:** `M`

#### P1-9. Fix `InfoTip` accessibility/touch targets, mobile touch sizes, and AppShell drawer `aria-modal`
- **Problem:**
  1. `apps/web/src/components/info-tip.tsx:15-24` is `14×14px` (fails WCAG 2.2 AA 24px minimum target size and is untappable on phones), relies on hover (useless on touch), and double-reads to screen readers (inline `.sr-only` + `aria-describedby` + portal Tooltip). Several screens (`live-kpis.tsx:70`, `overview-tab.tsx:56`, `stat-parts.tsx:132`) bypass `<InfoTip>` with inconsistent custom tooltips.
  2. Mobile touch buttons/chips (`ScalePills` `32px`, Grading Met/Missed/N/A & tag chips `28px`, `icon-sm` `28px`) cause frequent mis-taps at 375px.
  3. `app-shell.tsx:100-150` leaves `<TopBar>` outside `inert` while the `aria-modal="true"` mobile drawer is open.
- **Proposed change:** Give `<InfoTip>` a `24×24px` (`p-1.5 -m-1.5`) tap target, open on click/tap as well as hover, fix the double screen-reader announcement, and consolidate all custom `(i)` icons onto `<InfoTip>`; increase `max-sm:` min-height to `40px` on `ScalePills`, Grade controls, and primary mobile chips; mark `<TopBar>` `inert={open}` (or use `<Sheet>`) for the mobile drawer.
- **Screens affected:** Global (all screens).
- **Effort:** `M`

#### P1-10. Upgrade Import preview & Today Prepare plan UX
- **Problem:**
  1. Live `/import` (`app-import.tsx:139-354`) has no drag-and-drop dropzone (unlike lab), omits the **Entry price** column from the preview table (forcing users to guess stops blind without seeing Entry!), and offers `"View trades"` instead of `"Grade N trades"` after importing live trades that already have stops.
  2. Today → Prepare (`app-shell-day__midnight.png`, `fill-in-plan.tsx:88-98`) turns the memo into 15 cramped single-line `h-8` inputs that truncate placeholder text mid-word (`Session status: clear | no e`), leave emoji flags (`📅 💵 🇪🇺 🇨🇦 🎯`) in the template, render `USD/CAD: - (same structure)` as uneditable text, and display uploaded pre-market screenshots at **full 750×500px column width** instead of thumbnails.
  3. Also on Today: `TodayCard` flashes a blank `h-40` box during SSR (`today-card.tsx:119`) because `useWallClock` starts `null`.
- **Proposed change:** Add full-card drag-and-drop, an `Entry` column in Import preview, and a `"Grade N trades"` primary CTA on live import completion; upgrade `FillInPlan` inputs to auto-growing `field-sizing: content` textareas (or TipTap with clean section headings), strip template emoji flags, render Prepare screenshots in a compact 3-column thumbnail grid with lightbox zoom, and pass server `initialNow` into `TodayCard` to eliminate SSR flash.
- **Screens affected:** `/import`, `/today`.
- **Effort:** `M`

#### P1-11. Replace full `ViewModeSwitch` with standalone Privacy toggle on non-unit screens (Challenge C8)
- **Problem:** `SettingsFrame` (`/settings/*`) and `JournalFrame` (`/today`, `/progress`) render `$ | % | R | pips | 👁` even though `$ / % / R / pips` has zero effect on Settings, Progress, or `/today/close`.
- **Proposed change:** Extract `<PrivacyToggle />` and mount it alone on `/settings/*`, `/progress`, and `/today/close` (keeping full `ViewModeSwitch` on Dashboard, Trades, Trade Detail, Reports, and Notebook Trade Notes where units actually transform figures).
- **Screens affected:** `/settings/**`, `/progress`, `/today/close`.
- **Effort:** `S`

---

### P2 — Polish, Visual Craft, Ultrawide & Secondary Flows

#### P2-1. Unify design-system token drift (white solid pills, sticky gaps, Models dropdown wall, Backtest header)
- **Problem:**
  - `scale-pills.tsx:63` (Today Close Mood/Sleep/Confidence) and `week-review.tsx:609` (Weekly Review active week chip) use solid `bg-foreground text-background` — blazing white blocks in Midnight and identical to the Primary CTA (`#0F1626`) in Marble, violating `globals.css:339-342` (`chip-on`).
  - `rules-editor.tsx:754` and `trading-settings/parts.tsx:68` use `sticky top-14`, floating 56px below the viewport top on desktop where `TopBar` is `md:static`; `week-review.tsx:437` uses `xl:top-24`, floating 96px down.
  - `models-slq-rules` still displays 20 outlined `Check v` dropdowns in a vertical wall and shows noisy cost figures (`Outperformed when missed (n = 1)`) at `n < 3`; `model-page.tsx:239-276` uses a raw `<table>` without `LetterBadge`.
  - `Backtest` session header (`app-shell-backtest-mar__midnight.png`) puts destructive `Archive` as a top-level button while hiding `Edit session` inside `⋯`, prints the model name twice (`SLQ · account Backtest · SLQ`), and renders the Next Market Day control as a naked `>` chevron between Date and Open time.
- **Proposed change:** Switch `ScalePills` and active week chips to `chip-on` / `segment-active`; use `top-14 md:top-0` on desktop sticky toolbars and `xl:top-6` on Weekly Review; render rule `Kind` as a quiet chip turning into a select on hover/focus and hide rule cost below `n = 3` (tooltip explains); move `Archive` into `⋯` on Backtest session header, promote `Edit session`, deduplicate the model subtitle, and label the next-day button clearly (`+1d` / tooltipped icon button).
- **Screens affected:** `/today/close`, `/review/**`, `/models/[slug]/**`, `/settings/(trading)/**`, `/backtest/[session]`.
- **Effort:** `M`

#### P2-2. Fix Settings IA, popover scroll limits, and Sign-in dead theme toggle
- **Problem:**
  - `settings-frame.tsx:58, 69` labels Tags as `"Content"` (TradeZella relic) and omits the active brass edge (`shadow-[inset_2px_0_0_0_var(--ct-brass)]`) used in the main sidebar; `"Back to app"` always resets to `/`; the London/NY FX tag template still contains a legacy `Discretion` tag category even though Discretionary is a trade flag (Q101); `AccountSelector` and `SavedViews` popovers have no `max-h` + scroll (clipping off-screen at 15+ accounts / 20+ views) and `SavedViews` delete lacks Cancel + focus return.
  - `sign-in-screen.tsx:13, 22-25` pins `data-theme="midnight"` while rendering a visible `<ThemeToggle />` that appears broken when clicked, and shows a lone card in an empty dark screen with no commercial value framing.
- **Proposed change:** Rename `"Content"` → `"Tags"` and add the brass active edge; add `max-h-72 overflow-y-auto` (plus search for >8 accounts) to `AccountSelector` and `SavedViews` with proper Cancel/focus return; remove the dead `ThemeToggle` on `/sign-in` and add 3 concise value lines (R after costs · Rule grading · Prop buffers) for commercial visitors; clean up the redundant `discretion` template tag.
- **Screens affected:** `/settings/**`, `/sign-in`, Header toolbar (`AccountSelector`, `SavedViews`).
- **Effort:** `S`

#### P2-3. Fix Ultrawide (`2560px`) specificity bugs & Account Balance pancake
- **Problem:** `backtest-lab.tsx:201, 302, 1071, 1254`, `backtest-stats.tsx:334, 385`, and `models-report.tsx:248` still use `min-[2200px]:` instead of `3xl:` (`globals.css:84-87`), so `lg:grid-cols-2` overrides `min-[2200px]:grid-cols-1` on Backtest Home at 2560px. On Dashboard (`dashboard-grid.tsx:342`), `Account balance` spans `3xl:col-span-4` — stretching a 220px-tall line chart across ~2,300px (`dashboard-wide-2560__midnight.png`).
- **Proposed change:** Replace all `min-[2200px]:` with `3xl:`; pair `Drawdown` and `Account balance` as `3xl:col-span-2` each (or cap Dashboard max width around `1920px–2048px` so charts keep legible aspect ratios on ultrawide monitors).
- **Screens affected:** `/`, `/backtest/**`, `/reports/models`.
- **Effort:** `S`

#### P2-4. Polish Weekly Review inputs, Today Close trade rows, Notebook completeness & Progress actions
- **Problem:**
  - Weekly Review (`review-2026-11-09-new__midnight.png`) uses tall multi-line textareas for single-line `Keep / Stop / Try` fields (where `0035` rejects line breaks) with no `0 / 280` character counter, doesn't state which live accounts are included (`JOURNAL_SCOPE`), and displays relative mistake cost (`-3.01R over 1 trade` on a `-1.06R` loss) with no `(i)` tooltip explaining it is relative to the clean-trade average.
  - Today → Close (`app-shell-day-close-graded__midnight.png`) lists today's trades as `13:40 · EUR/USD · Short · -1.06R · Graded` — omitting the **Letter grade** (`✕` vs `A+`) and **Model**.
  - Notebook `RecapPane` omits `"One thing for tomorrow"` (`0033`), `DayPane` formats `planFirstSavedAt` without `timeZone`, `All notes` omits Weekly reviews, Notebook search skips Day/Recap content (`preview: ""`), and `NoteMenu` doesn't roll back optimistic `favorite` on error.
  - Progress Tracker's Today rules don't link Open rules (`Journal by` → `/today`, `Day closed` → `/today/close`), its heat map cells are hover-only (no keyboard focus), and TopBar's mobile `StreakIndicator` (`streak-indicator.tsx:39`) shows a bare unlabeled `"13"`.
  - Add trade (`add-trade.tsx`) shows raw lowercase setup slugs (`slq london sweep asia`) instead of P2-5 sentence-case labels, and puts a floating unstyled `+1d` button even on the first entry row.
- **Proposed change:** Switch Keep/Stop/Try to clean single-line inputs (with soft `N/280` counter near limit), add account-scope subtitle and `(i)` tip on mistake cost; show `LetterBadge` + Model on Today Close trade rows; wire `entry.tomorrow`, `timeZone`, search previews, Weekly reviews in `All notes`, and favorite rollback in Notebook; link Open Progress rules + make heat map cells focusable + show `"13d"` or icon on mobile StreakIndicator; apply `tagLabel()` to Add trade Setup select and hide `+1d` on row 0.
- **Screens affected:** `/review/**`, `/today/close`, `/notebook/**`, `/progress`, TopBar, `/add-trade`.
- **Effort:** `M`

#### P2-5. Chart character & consistency polish (Drawdown curve, Backtest Compare colour roles, Tools validation)
- **Problem:**
  - `DrawdownChart` (`series-charts.tsx:253`) draws harsh vertical square-wave walls (`0R → -1.1R → 0R`) on both Dashboard and Backtest Compare; Dashboard's Drawdown card mixes `%` (`Max −1.14%`) and `R` (`Deepest at a close −1.15R`) without stating current status (`At peak` vs `−X.XXR`).
  - Backtest Compare (`app-shell-backtest-compare__midnight.png`) assigns the brand **brass** hunt line to *Backtest* and dim blue to *Live* (Challenge C9).
  - Reports → Tools (`tools.tsx:156-168, 326-328`) silently ignores invalid What-If target strings (`"abc"`, `"-2"`) and lets Pivot pick identical Rows & Columns with no hint.
  - Trade Detail Result Band (`app-shell-trade-19-nov__midnight.png`) omits `Held` duration (specified in `design-direction.md §2.4`), and `Trade risk` displays `-$1,000.00` while Add trade Preview displays `$1,000.00`.
  - Trades Day/Week mini calendar (`live-periods.tsx:340`) has no Previous/Next month navigation (`"Earlier months: scroll the cards, or use Table"`).
- **Proposed change:** Smooth Drawdown fill transitions (linear point-to-point instead of harsh `stepAfter` where appropriate, or subtler area fill + explicit current-status pill `At peak` / `In drawdown`); swap Backtest Compare colours so **Live = brass** and **Backtest = muted/moonlight dashed**; add inline validation on What-If target and auto-swap on identical Pivot axes; add `Held` duration to Trade Result Band and standardize unsigned risk display; add month arrows to Trades mini calendar.
- **Screens affected:** `/`, `/backtest/compare`, `/reports/what-if`, `/reports/pivot`, `/trades/[id]`, `/trades/day`, `/trades/week`.
- **Effort:** `S`

---

## 3. Complete Screen-by-Screen Coverage Matrix

Every live screen area in Chartemis audited on `main` (`58fce6c1`):

| # | Screen area & live routes | Current state | Proposals |
|---|---|---|---|
| 1 | **App Shell, TopBar, Sidebar, PageHeader, `⌘K`, Filters, Saved Views** | Clean Midnight Brass shell & grouped toolbar, but `Today` missing from sidebar, mobile `View` badge stale, sticky header collides with child rails, `⌘K` missing 13+ routes & key hints, popovers un-scrolled, `InfoTip` & drawer a11y gaps | `P0-6`, `P1-1`, `P1-2`, `P1-9`, `P2-2`, `P2-4` |
| 2 | **Sign-in & Onboarding** (`/sign-in`, empty `/`) | Calm card, but dead theme toggle on dark-pinned Sign-in, FX-only quick-start, 3 stacked empty containers, Getting Started Undo doesn't persist | `P0-7`, `P1-7`, `P2-2` |
| 3 | **Dashboard** (`/`) | Strong visual benchmark, but GBP/EUR shows `$`, dead `Today()` Suspense CLS + stale 10-card skeleton, 8-vs-7 card drift, `Rule to watch`/Open P&L stranded, `Expectancy` missing from Row 1, 2560px Balance pancake, `Recent trades` lacks Grade | `P0-2`, `P0-3`, `P0-7`, `P1-2`, `P1-3`, `P1-5`, `P2-3`, `P2-5` |
| 4 | **Today** (`/today`, `/today/close`) | Strong Prepare→Grade→Close concept & live news calendar, but no sidebar link, Prepare fill-in clips hints & shows huge screenshots, SSR `h-40` flash, Close lacks draft/leave guard, white `ScalePills`, Close trades omit Grade, stepper mismatch on 0-trade days | `P0-7`, `P1-2`, `P1-10`, `P1-11`, `P2-1`, `P2-4` |
| 5 | **Grading** (`/grade`, `/grade/[id]`, `/grade/done`, drawer) | Fast engine with Mark-all + quick picks, but `.toFixed(5)` breaks JPY/Futures, queue hides Pair/Side/R, blocked gold Save competes with Mark-all, 256px `lg` rail, mobile bottom bar crushes errors & drops Reload, orphaned `max-sm:ml-8`, no roving `tabIndex` | `P0-5`, `P0-6`, `P1-1`, `P1-8`, `P1-9` |
| 6 | **Trades** (`/trades`, `/trades/day`, `/trades/week`) | Solid Day/Week/Table trio, but live Table lacks sort/search/pagination (500 cap) and ignores `%`/`pips`, view tabs drop URL filters, Week `DailyRBars` mis-labels losing Friday green, Week `grid-cols-5` breaks 375px, Day repeats 2-dot lines 12× | `P0-2`, `P0-6`, `P0-7`, `P1-3`, `P1-5`, `P2-5` |
| 7 | **Trade Detail & Edit** (`/trades/[id]`, `/trades/[id]/edit`) | Crisp Result Band, but 2-dot `Running P&L` hijacks top-right over Screenshots/Notes, Strategy repeats Grade 3×, resize across 1280px wipes tab/edits, backtest trade highlights `Trades` in sidebar, Result Band omits `Held`, Edit shares `AddTrade` decimal bug | `P0-1`, `P0-7`, `P1-3`, `P1-4`, `P2-5` |
| 8 | **Add Trade** (`/add-trade`) | Great live R & Size preview, but decimal/trailing-zero/`-` swap input is broken (`NaN`), privacy sets `type="password"`, save hard-reloads, raw lowercase Setup slugs, unstyled `+1d` on row 0 | `P0-1`, `P2-4` |
| 9 | **Import** (`/import`) | Best-in-class de-dupe & initial-stop validation, but live screen lacks drag-and-drop, omits `Entry` column in preview, and doesn't offer `Grade N trades` when stops are present | `P1-10` |
| 10 | **Notebook** (`/notebook/**`) | Good TipTap & virtual folders, but 3-card Grade pushes editor ~1,200px below fold, 1024px crushes editor to 174px, mobile stacks 900px above open note, TipTap toolbar overflows `h-10`, Recap drops `tomorrow`, Day drops `timeZone`, search misses Day/Recap | `P0-6`, `P1-4`, `P2-4` |
| 11 | **Models & Rules Editor** (`/models/**`) | Linear-style inline editing works well, but `/missed` and `/notes` show live `"(Phase 4)"` copy, `RulesEditor` overflows mobile/tablet & sticky bar floats 56px down, 20 outlined `Kind` dropdowns, noisy `n=1` cost, raw `<table>` lacks `LetterBadge` | `P0-4`, `P0-6`, `P2-1` |
| 12 | **Progress Tracker** (`/progress`, `/progress/edit`) | Clear discipline streak & 30-day average, but `/progress/edit` copy contradicts Q143, Open rules lack deep links to Today, heat map is hover-only, dead `$ / % / R / pips` switcher | `P0-4`, `P1-11`, `P2-4` |
| 13 | **Weekly Review** (`/review`, `/review/[week]`) | One of the strongest screens in the app, but double `⚠ ⚠` bug, white active pill in Midnight, `xl:top-24` sticky gap, `grid-cols-5` squeezes 375px, tall textareas for single-line fields, unstated account scope, unexplained `-3.01R` relative cost | `P0-5`, `P0-6`, `P2-1`, `P2-4` |
| 14 | **Reports & Tools** (`/reports/**`) | Deep deterministic analytics, but GBP/EUR shows `$`, 16-item `Edge` list crowds nav & mobile lacks selector/Export, Overview duplicates `Average trade` & `Expectancy` and shows disabled `Net` select in R mode, 5 `Low sample` pills on Grades, dotted underlines on hero numerals, Tools missing validation | `P0-3`, `P0-6`, `P1-6`, `P2-3`, `P2-5` |
| 15 | **Backtest** (`/backtest/**`) | Genuine differentiator (cohorts, drift waterfall, replay row), but broken `ring-control-border`, `tabIndex={-1}` traps keyboard users on `Long`, `min-[2200px]` overridden by `lg:`, `Archive` promoted over `Edit session`, double model label, naked `>` next-day button, Compare gives brass to Backtest over Live | `P0-5`, `P1-1`, `P2-1`, `P2-3`, `P2-5` |
| 16 | **Settings** (`/settings/**`) | Clear per-user architecture & Risk money rail, but `TimeInput` clips AM/PM, Instruments & News overflow mobile/tablet, template-locked switches block commercial users, `"Content"` misnames Tags & lacks brass active edge, dead `$ / % / R / pips` units, `Trading accounts` sidebar jump | `P0-5`, `P0-6`, `P1-2`, `P1-7`, `P1-11`, `P2-1`, `P2-2` |

---

## 4. Suggested Execution Plan & Decisions Needed from Ikram

If approved, execute in small, isolated `gemini/…` PRs with tests, `pnpm screens`, and scoped reviewer runs:

1. **PR 1 — P0 Bug Sweep (`P0-1`, `P0-2`, `P0-5`, `P0-7`):** Add/Edit trade string-draft inputs, `DailyRBars` label fix, `ring-control-border`, `TimeInput` 24h `HH:MM`, Grade `formatPrice`, Weekly Review `⚠`, Getting Started Undo, Trades filter persistence, Today Close draft safety, Trade resize tab preservation.
2. **PR 2 — Multi-Currency & Live Placeholders (`P0-3`, `P0-4`, `P1-11`):** `CurrencyProvider` across Dashboard & Reports, live `/models/[slug]/missed` + hide `/notes`, `/progress/edit` Q143 copy fix, standalone `PrivacyToggle` on Settings/Progress/Today Close.
3. **PR 3 — Responsive & Accessibility Floor (`P0-6`, `P1-9`):** Fix all 375px & 1024px overflows (Filters, Instruments, News, RulesEditor, Notebook master-detail, Grade rail/footer, Week/Review grids, sticky offsets, mobile `PageHeader`), plus `InfoTip` 24px/tap/a11y, mobile touch heights, and `AppShell` drawer `inert`.
4. **PR 4 — Navigation, Dashboard & Trade Review Redesign (`P1-2`, `P1-3`, `P1-4`, `P1-5`):** Add `Today` to sidebar, restore Dashboard operational signals + 7-card alignment + Expectancy KPI, Screenshots-first Trade Detail, unified single-card Grade + above-the-fold Notebook editor.
5. **PR 5 — Live Trades Table, Reports IA & Commercial Readiness (`P1-5` table, `P1-6`, `P1-7`, `P1-8`, `P1-1`):** Server-paginated/sortable `/trades` table, single `Tags` entry in Reports nav, template-independent Trading Settings toggles + market-agnostic onboarding, Grade queue details + roving `tabIndex`, `⌘K`/`?` shortcut hints + full route list.
6. **PR 6 — Visual & Secondary Polish (`P1-10`, `P2-1` to `P2-5`):** Import drag-drop + Entry column + Grade CTA, Today Prepare auto-grow inputs + thumbnail grid, `chip-on` pill consistency, Backtest header & Compare colour swap, ultrawide `3xl:` fixes, chart/Weekly Review/Notebook polish.

### Decisions to Confirm Before Building

| # | Decision | Recommendation |
|---|---|---|
| **D1** | **Add `Today` to the main sidebar** (reversing 18 Nov Q10)? | **Yes.** Daily workflow shouldn't be unreachable from Trades, Reports, Models, or Notebook. |
| **D2** | **Replace `Day win %` with `Expectancy` in Dashboard Row 1?** | **Yes.** `Trade win %` and `Day win %` are often identical; Expectancy is the core R metric. |
| **D3** | **Default `/trades/[id]` right pane to Screenshots + Notes instead of 2-dot `Running P&L`?** | **Yes** (auto-show `Running P&L` first only when `fills.length > 2`). |
| **D4** | **Restore shortcut labels inside `⌘K` / `?` and remove `tabIndex={-1}` on Backtest `Side` / `Next day`?** | **Yes.** Keeps the main canvas clean while making shortcuts discoverable and Tab navigation unbroken. |
| **D5** | **Collapse all Tag categories into one `Tags` item in Reports left nav?** | **Yes.** Scales cleanly for commercial users with custom tag categories. |
| **D6** | **Swap Backtest Compare line colours so Live = brass and Backtest = muted/moonlight dashed?** | **Yes.** Brass should represent the trader's real live edge. |
