# Chartemis · S3 Premium Notebook Design Proposal (S3A & S3B)

**Author:** Antigravity (Gemini 4 Neon) · **Date:** 20 December 2026 · **Base:** `origin/main` at `87fb0601`  
**Status:** Draft documentation-only proposal for Codex technical review and Ikram's approval. No application code, tokens, fixtures, screenshots or database schemas are modified by this PR.  
**Authorisation:** Ikram approved in chat on 20 Dec 2026: *"Approved, including all five recommendations. Please prepare the prompt for Antigravity to proceed with the S3A and S3B design proposal, keeping S3C and S3D separately scoped."*

---

## 1. Executive recommendation

Redesign the Chartemis Notebook in **two staged, fixture-first previews**—**S3A (Premium Document & Trade Summary)** followed by **S3B (Unified Notebook Navigation)**—before promoting both together in a separate signed-in PR led by Codex.

1. **Make the document the dominant surface (S3A).** Replace the `176px` raised statistics strip and separate `39px` grade bar with **one coherent, expandable trade summary** targeting an `80px` minimum height on wide desktops (`~140px` vertical height reclaimed above the fold). Reveal formatting controls contextually during editing without shifting layout, constrain prose to `74ch` at `16/26` Inter (`20/28` section headings), and allow screenshots and supported tabular blocks to use the available document width.
2. **Consolidate navigation into one collapsible `312px` pane (S3B, scoped under P6).** Replace the separate `230px` folder column and `300px` note list with one collapsible, searchable navigation pane at `≥ 960px` (`~234px` horizontal width reclaimed at `1440px`, expanding the document column from `567px` to `~800px` with navigation open and `~1129px` when collapsed). Below `960px`, open Notes in a single modal sheet so phones land straight on the document.
3. **Protect draft state as a release requirement.** Keep a **single mounted TipTap editor** across layout, breakpoint, summary-expansion and sheet transitions so unsaved text, selection, undo/redo history, scroll positions and pending/in-flight autosaves (`800ms` debounce) are never lost.
4. **Keep S3C (Focus mode) and S3D (Reusable journal sections) separately scoped.** Neither is a dependency of S3A, S3B or combined live promotion, and neither delays S4 (Settings → Risk).

---

## 2. Current-state audit with specific evidence

Audited against `origin/main` (`87fb0601`) across all nine `/lab/app-shell/notebook/[view]` routes in **Midnight** and **Marble** (`?design=premium` and default), plus source inspection of `live-notebook.tsx`, `note-panes.tsx`, `note-editor.tsx`, `rich-editor.tsx`, `use-note-save.ts`, `templates-manager.tsx`, `grade-summary.tsx`, `attachment-gallery.tsx`, `notebook-page.tsx`, `lib/notebook/data.ts`, and `globals.css`.

### 2.1 Measured geometry on `/lab/app-shell/notebook/trade?design=premium`

| Viewport | Navigation footprint | Document column width | TipTap editor start (`y`) | Key observation |
| --- | --- | --- | --- | --- |
| `1440×900` (Premium) | Sidebar `248px` + FolderTree `230px` + NoteList `300px` + `32px` gaps = `810px` | `566.67px` (`526.67px` inner after `p-5`) | **`609.33px`** collapsed (`1308px` expanded) | Navigation takes 50% of the main area; only `~290px` of writing space remains above the fold. |
| `1440×900` (Default) | Sidebar `240px` + FolderTree `230px` + NoteList `300px` + `32px` gaps = `802px` | `574.67px` | `593.33px` | Same internal vertical stack (`50px` header + `176px` strip + `39px` grade bar + `28px` template row + `40px` toolbar). |
| `1024×768` (Tablet) | Rail `70px` + horizontal 2-row folder bar `84px` tall + NoteList `260px` | `616.6px` | **`709.33px`** | Editor barely peeks (`~59px`) above the `768px` fold; `Add folder` is hidden in the `lg:max-xl` bar (`live-notebook.tsx:498`). |
| `375×812` (Mobile) | FolderTree & NoteList hidden; `Back to Trade Notes` link (`40px`) at top | `328px` | **`917.33px`** | Editor starts **below the `812px` fold** (`284px` strip + `39px` grade bar + `152px` wrapped 44px toolbar). Sub-pixel horizontal overflow (`0.67px`). |

### 2.2 Specific defects and friction found

| Category | Evidence | Impact |
| --- | --- | --- |
| **Wasted horizontal space** | `live-notebook.tsx:496` uses `xl:grid-cols-[230px_300px_minmax(0,1fr)]` and `2xl:grid-cols-[250px_340px_minmax(0,1fr)]`. | At `1440px`, two static navigation columns consume `562px` inside `<main>`, squeezing the document to `567px`. |
| **Wasted vertical space** | `note-panes.tsx:357–383` stacks Note Header (`50px`) + `Strip` (`176px`) + `GradeSummaryBar` (`39px`) + Template row (`28px`) + persistent `Toolbar` (`40px`) + `gap-5` (`20px` × 4). | `433px` of chrome sits inside `<article>` before the first line of prose (`y = 609px` on desktop, `y = 917px` on mobile). |
| **Duplicated information** | `Strip` (`note-panes.tsx:318–376`) displays `Model: SLQ` and `Rating: ✕`; `GradeSummaryBar` (`grade-summary.tsx:325–340`) immediately repeats `✕ 4/5 Rule break · SLQ`. | Redundant scan targets and vertical bloat. |
| **Nested surfaces** | `<article className="card-surface">` wraps `<section className="bg-raised">` (`Strip`), `<details className="bg-raised/50 border">` (`GradeSummaryBar`), `<div className="bg-raised">` (`Toolbar`), and `<div className="bg-surface">` (`RichEditor`). | Four stacked containers create visual noise and break the quiet-UI card-well rule. |
| **Width constraint bug** | `note-editor.tsx:90` wraps the entire editor in `max-w-[80ch]` and `note-panes.tsx:295,384,567` clamps `AttachmentGallery` to `max-w-[80ch]`. | Prose is slightly wider than the approved `74ch` measure, while screenshots are artificially capped instead of using full document width. |
| **Typography bug** | `globals.css:620–643` sets `.note-prose` to `16/26` and `h1`/`h2` to `20/28`, but sets `.note-prose h3` to `14/22` — **smaller than body text**. | Inverted heading hierarchy for `h3` subheadings. |
| **Navigation & search friction** | Switching folders (`live-notebook.tsx:163`) immediately navigates away via `router.push("/notebook/folder/...")`, closing the open document. Search is scoped to the current folder only, and `FolderTree` uses `div[role="treeitem"]` with click handlers rather than links/disclosure buttons. | Cannot browse another folder to check a past note without losing the current writing context. |
| **Mobile & tablet limitations** | Below `1024px` (`max-lg`), opening a note hides the folder tree and note list; returning requires navigating back to the folder route, unmounting the editor. Between `1024–1279px`, the horizontal folder strip omits `Add folder`. | Mobile users suffer full route transitions and cannot peek at another note without losing draft/scroll state. |
| **Accessibility issues** | (1) `GradeSummaryBar` collapsed preview truncates mid-sentence (`"· ."`). (2) `NoteEditor` (`note`, `session`) uses `label="Note"`, while `DayPane` plain `<Textarea>` uses `aria-label="Plan"` and `article` uses `aria-labelledby="note-title"` which on `day`/`recap` can read awkwardly if truncated. (3) `live-notebook.tsx:431` renders every entry in `shown` without cap or virtualization (`trades` loader allows `20,000`). (4) Mobile `Toolbar` wraps to `152px` of `44×44px` buttons even when the user is only reading. | Cluttered tab order on mobile, potential DOM bloat on large trade folders, and noisy reading mode. |
| **Fixture vs signed-in drift** | (1) `live-notebook.tsx` hardcodes `/notebook/...` hrefs and `note-panes.tsx` hardcodes `/trades/...` and `/trades/day#...`, so clicking fixture items exits `/lab/*` into signed-in routes. (2) `lab-notebook.tsx:92` keeps `ViewModeSwitch` on non-financial views (`note`, `session`, `weekly`). (3) `notebook-page.tsx:82` still cites *"older than your newest 500 trades"* while `loadTrades` permits `20,000`. (4) `lab-notebook.tsx` triggers a Next.js 16 console warning where `params` is read outside `<Suspense>`. | Broken lab click-throughs and stale live empty-state copy. |

---

## 3. Proposed information architecture

```
AppShell (64px desktop / 56px mobile TopBar + 248px/68px Sidebar or <960px App Drawer)
└── Notebook Workspace (max-w-none within shell main, 2000px cap on analytical chrome if needed; fluid editor width)
    ├── PageHeader (64px min; title "Notebook" + NotebookPen tile | right: Unit/Privacy switch on trade/day/recap; collapse/open Notes toggle)
    ├── [S3B ≥960px] Unified Notebook Navigation Pane (312px expanded, collapsible to 0px with header/rail trigger)
    │   ├── Header row: "Notes" + New note button (context-aware target) + Collapse pane button
    │   ├── Folder Accordion List (one folder expanded at a time; disclosure buttons + counts)
    │   │   ├── All notes (N)
    │   │   ├── Favorites (N)
    │   │   ├── Trade Notes (N)          ← live accounts matching header selector
    │   │   ├── Daily Journal (N)        ← all active live accounts (Q152)
    │   │   ├── Sessions Recap (N)       ← closed days (read-only)
    │   │   ├── Weekly reviews (N)       ← links to weekly review page
    │   │   ├── My notes (N)             ← freeform notes
    │   │   ├── Backtesting (N)          ← one note per backtest session
    │   │   ├── [Custom folders] (N)     ← rename / delete menu
    │   │   ├── ─── divider ───
    │   │   └── Trash (N)                ← Empty trash action when expanded & non-empty
    │   │   [Expanded folder slot]:
    │   │   ├── Scoped Search input ("Search in <Folder>") + live result count + cap notice
    │   │   └── Scrollable Note List (real <Link> rows: title, date/signed R, rating/sub, 1-line preview)
    │   └── Footer row: Add folder (inline form) + Templates link
    │
    ├── [S3B <960px] Notes Sheet (modal drawer from left/bottom, mutually exclusive with AppShell drawer)
    │   └── Same Unified Navigation content (folders, scoped search, note links, Add folder, Templates)
    │
    └── Document Canvas (remaining available width; single persistent <article> container)
        ├── Document Header Bar (title / editable title input, subtle folder/context meta, Favorite + More menu, mobile "Notes" sheet trigger)
        ├── [Trade / Day / Recap] Unified Expandable Summary Band (~80px min desktop height; replaces Strip + GradeSummaryBar)
        ├── [Editable Notes] Contextual Formatting Toolbar (reserved/sticky slot or zero-jump reveal while editing)
        ├── Prose Region (max-w-[74ch], 16/26 body, 20/28 H2, 17/24 H3)
        └── Full-Width Media & Attachments Region (full document inner width; AttachmentGallery + future supported tables)
```

**Scope preservation rules (unchanged from live loaders):**
- **Trade Notes** follows the header's selected live accounts (`data.trades`). Backtest trades never appear here.
- **All notes** includes written trade notes (including written backtest trade notes, V1.2 P0-1 decision 3), own notes, day plans, recaps and weekly reviews.
- **Daily Journal** and **Sessions Recap** read `daily_entries` and compute day figures over all active live accounts (Q152).
- **Backtesting** holds one note per backtest session and links to its session page.
- **Templates** remains its own route (`/notebook/templates`, lab `/lab/app-shell/notebook/templates`) with a clear `← Notebook` return link.

---

## 4. S3A — Premium Document & Trade Summary specification

S3A upgrades the **document canvas, trade summary and contextual editor** while keeping the existing `NotebookFrame` folder/list columns intact.

### 4.1 Prioritising writing space (Approved Recommendation 1)

- **Single calm document surface:** `<article>` uses `card-surface` (`12px` radius, `1px --ct-hairline`, `24px` horizontal / `20px` vertical padding on desktop; `16px` padding on mobile). Remove the extra `bg-surface` box shadow/frame around the TipTap editor so the prose writes directly onto the document canvas with subtle focus affordance (no card-inside-a-card).
- **Prose measure:** Constrain text blocks (`p`, `h1–h3`, `ul`, `ol`, `blockquote`, `pre`) inside `.note-prose` to `max-w-[74ch]` (`~640–680px` at `16px` Inter), left-aligned within the document canvas (not centred into floating islands, matching calm editorial tools and keeping the left edge aligned with the title and summary).
- **Full-width media & tables:** Remove `max-w-[80ch]` from `NoteEditor` and `AttachmentGallery`. Allow `AttachmentGallery` and any supported tabular content to span `100%` of the document's inner width (`max-w-full`). Wrap long table cell text cleanly (`overflow-wrap: anywhere`) so nothing causes horizontal overflow.
- **Vertical budget before writing (Desktop `1440×900`):**
  - Target TipTap editor start at **`y ≈ 360–400px`** (down from `609px`, reclaiming **`~210–250px`** above the fold).
  - Achieved by: compacting Note Header (`40px`), replacing `176px` Strip + `39px` GradeSummaryBar with one `~80px` expandable Trade Summary, merging Template + Save status into a single quiet `32px` utility line (or inline with the contextual toolbar), and collapsing the formatting toolbar when idle/reading.

### 4.2 Unified expandable Trade Summary (Approved Recommendation 3)

Replaces both `Strip` (`note-panes.tsx`) and `GradeSummaryBar` (`grade-summary.tsx`) with one coherent `card-well` (`bg-raised`, `12px` radius, `1px --ct-hairline`, no nested card border) band inside the document header region.

#### Collapsed state (target `~80px` min-height on wide desktop; grows naturally on wrap/zoom)

- **Top/Left primary group (always visible):**
  - **Line 1 (Identity):** Instrument + date (in Document Header directly above, e.g., `EUR/USD · Mon, 16 Nov 2026`), or compact context line inside summary when reused: **Direction** (`Long` / `Short`) · **Model** (`SLQ`, `SLQ · Discretionary`, or `Not set`) · missed/sample tag if applicable.
  - **Line 2 (Headline result):** **Signed R** (`+1.76R` / `−1.06R` / `+0.02R` / `No R` — `20/28 600` `type-figure` `tabular-nums`, laurel/terracotta/muted) paired inline with **Monetary result** (`+$1,040.00` / `−$1,015.00`, `14/20 500`, masked as `•••` in Privacy mode). If `mode === "currency"`, monetary result leads and signed R sits beside it; if `rStatus !== "ok"`, monetary result stays neutral ink (`Q78`) alongside `No R` (never `0R`).
- **Center/Right execution group (always visible on live trades):**
  - **Rules kept:** `4/5` (or `9/10`) in `14/20 600 tabular-nums` + **A+ laurel** (when textbook & no data flag) or **crimson ✕ + `Rule break`** (when failed) or **`Discretionary`** or **`Not graded` + `Grade` link**. Never letter grades.
  - **Execution stars:** Optional 1–5 **moonlight** filled stars / muted outlines (`ExecutionStarsDisplay`), strictly separated from Rules kept (never gold/bronze). Omitted or muted `Not rated` only when expanded if unset, keeping the collapsed bar quiet.
- **Far-right action cluster (independently actionable — never nested inside the disclosure `<button>`):**
  - **`View trade details ↗`** (`<Link>`, `36px` secondary/outline button, `44px` on coarse pointers).
  - **`Details` / `Hide details`** disclosure `<button type="button" aria-expanded={open} aria-controls={panelId}>` with rotating `ChevronDown` (`16px`).

> **Critical a11y rule:** Do **not** wrap `View trade details` or `Grade` inside a `<summary>` element. Use a flex header container where the disclosure `<button>` covers the toggle trigger (or summary metadata) and `View trade details` / `Grade` are sibling `<Link>` elements in the same header row.

#### Expanded state (inline drawer inside the same `card-well`, separated by `1px --ct-hairline`)

1. **Secondary trade figures (`<dl>` grid, `gap-x-6 gap-y-2`):**
   - Instrument-specific **Size** (`Lots` / `Contracts` / `Shares`, `JetBrains Mono`, masked as `•••` in Privacy mode — including `aria-label` and tooltips).
   - **Gross steps** (`Gross pips` / `Gross ticks` / `Gross points`, `JetBrains Mono`).
   - **Data / changed-since warning** (when `grade.changedSince` is true): `chip-warn` with ochre `⚠` and foreground text (*"This trade changed after it was graded…"*).
2. **Saved grade snapshot (reusing `RuleSections` from `grade-summary.tsx`):**
   - Collapsible rule sections (failed sections open by default, passed sections folded), inline `Hard` / `AutoFailFlag` badges, rule reasons.
   - Saved **Tags** (`TagChip`) and **Emotion**.
   - Footer links: `Grade again` (or `Account archived`), `View model`, and `Graded <date>`.
   - **Graceful degradation:** If `grade` is `null` (ungraded) or `loadLiveTrade` fails, the summary still renders trade figures + `Not graded yet` + `Grade` link (if active), and the TipTap editor remains fully usable.

#### Mobile behaviour (`< 640px`)

- Stacks into two clean rows inside the `card-well`:
  - Row 1: Signed R + Money (left) · Rules kept + laurel/✕ + Moonlight stars (right, wraps cleanly).
  - Row 2: Direction · Model (muted `13px`) + `View trade details` (`44px` touch target) + `Details` toggle (`44px` touch target).
- Expanded details stack in a 2-column `<dl>` above the collapsible rule sections.

### 4.3 Contextual Editor & Formatting Toolbar

- **Contextual reveal without layout jump:**
  - Reserve a compact **`40px` utility/toolbar strip** directly above the TipTap prose area (desktop).
  - **Idle / Reading state:** The strip shows **Template** (`Use a template` primary when empty, `Template` secondary when populated) on the left and **Save status** (`Saved`, `Unsaved changes`, `Saving…`, or `text-warn` error + `Reload`) on the right. No formatting icon clutter while reading.
  - **Editing state** (active whenever focus is inside the TipTap editor, the formatting toolbar, a toolbar popover/dropdown, or the inline link form): The formatting controls fade/swap in smoothly inside the same `40px` toolbar strip (`opacity` / `150ms ease-out`, disabled under `prefers-reduced-motion`), with Template and Save status anchored at the right edge (or Save status right-aligned on a `13px` quiet indicator). Because the strip height is fixed at `40px` on desktop, **zero vertical layout jump** occurs when focusing or blurring the editor.
  - **Focus retention rule:** Track editing focus via `onFocus` / `onBlur` on the editor+toolbar container (`!e.currentTarget.contains(e.relatedTarget)`), plus an explicit `toolbarInteracting` guard when the link form or heading menu is open, so tabbing into toolbar buttons, clicking a button, opening the link input, or pressing Escape in the link input **never collapses the toolbar prematurely**.
- **Toolbar controls & hierarchy:**
  - **Text style:** Heading toggle (`H2` `20/28` and `H3` `17/24` via compact segmented/menu or H2/H3 buttons; paragraph default `16/26`).
  - **Inline marks:** Bold, Italic, Underline, Strikethrough, Link (opens inline `38px` link bar below the toolbar with `Apply link` / `Remove link` and `Escape` returning focus to editor).
  - **Blocks:** Bulleted list, Numbered list, Blockquote.
  - **History:** Undo, Redo (disabled when `!canUndo` / `!canRedo`).
  - **Utility (always reachable):** `Template` button and `role="status" aria-live="polite"` Save status.
- **Long documents:** The toolbar strip uses `position: sticky; top: 64px` (below the `64px` TopBar, or `56px` on mobile) inside the document scroll flow so formatting and Save status stay reachable while writing long reviews.
- **Mobile (`< 640px`):** When editing, the toolbar renders as a single horizontally scrollable row (`overflow-x-auto`, `44×44px` touch targets, `scrollbar-none`, subtle edge fade, never wrapping into a `152px` 4-row wall) sticky at the top of the editor. Template and Save status sit cleanly in the `44px` utility row above.
- **Empty editor state:** Displays the approved placeholder (*"Execute with conviction. Journal with clarity."* for trade notes; *"Write your note…"* for own notes) and highlights `Use a template` as the primary action until the first character is typed.
- **Read-only & trashed notes:**
  - **Trashed notes:** No formatting toolbar, no Template button, no Attachment upload zone. Shows the `bg-raised` banner (`This note is in the trash.` + `Restore` + `Delete for good`) above the read-only `RichEditor` (`74ch` measure).
  - **Sessions Recap & closed Daily Journal:** Read-only `TemplateText` at `16/26` within `74ch`, no formatting toolbar.
  - **Open Daily Journal:** Plain-text `<Textarea>` (preserving `daily_entries` plain-text contract from 4E-i) styled cleanly at `16/26` within `74ch`, with `Template` and autosave status above.
- **Screenshot gallery & upload affordances:**
  - `AttachmentGallery` sits directly below the prose area, spanning `100%` of the document inner width (removing `max-w-[80ch]`).
  - Preserves drop, paste (when focused on the drop zone), Choose files, lightbox viewer, and Delete confirmation. Empty zone stays a compact 1-line drop/upload bar (`44px` min-height) so it never competes with prose.

---

## 5. S3B — Unified Notebook Navigation specification

S3B is scoped separately under **P6** and builds on top of S3A's document canvas.

### 5.1 Desktop consolidated navigation pane (`≥ 960px`, Approved Recommendation 2)

- **Dimensions:** `312px` fixed width when open (`gap-4` = `16px` gutter to document); collapses to `0px` (hidden, with a compact `Notes` toggle button in the `PageHeader` or document header left edge showing the active folder/count) so the document can claim the full workspace width.
- **Width impact at `1440×900` (with `248px` sidebar open):**
  - Current 3-pane: `230 + 300 + 32 = 562px` nav → **`567px`** document.
  - S3B nav open: `312 + 16 = 328px` nav → **`801px`** document (**`+234px`**, +41% wider).
  - S3B nav collapsed: `0px` nav → **`1129px`** document (**`+562px`**, +99% wider).
- **Sticky & independent scroll:** The `312px` pane is `sticky top-[80px]` with `max-h-[calc(100dvh-6rem)]` and internal scroll for the expanded folder's note list, so scrolling a long note never scrolls navigation out of reach.
- **Single-expanded-folder accordion:**
  - Every folder row is a native `<button type="button" aria-expanded={isExpanded} aria-controls={panelId}>` (height `36px` desktop, `44px` mobile/coarse) showing: `16px` Lucide icon, folder label (`13px/18px 500`, `truncate`), tabular count (`13px` muted), and subtle chevron.
  - Active/current folder (containing the open document) carries a subtle `3px` brass leading indicator (matching sidebar active nav convention) or `bg-raised` tint when collapsed, so the trader always knows where the open note lives even while browsing another folder.
  - **Only one folder is expanded at a time.** Clicking another folder expands it and collapses the previous one **without navigating away from or closing the open document** (pure client state `expandedFolderKey`, initialized from `folderKeyOf(view, data)`).
  - **Custom folder actions:** When a custom folder row is hovered, focused, or expanded, show its `Folder actions` (`⋯`) menu (`Rename`, `Delete folder`) as a sibling button outside the disclosure button (never nested buttons).
  - **Trash action:** When `Trash` is expanded and has items, show `Empty trash` inline in the expanded panel header.
- **Scoped search within expanded folder:**
  - Directly inside the expanded folder panel, render a `38px` (`44px` mobile) search input (`type="search"`, placeholder `Search in <Folder>`), with an `aria-live="polite"` status line: e.g., `12 notes`, `4 notes match "usd/cad"`, plus cap notices (`· newest 20,000 trades` / `· newest 500 notes`) when applicable.
  - Clearing the query restores the expanded folder's full list and previous scroll position.
  - Switching to another folder clears or isolates the search query per-folder (recommended: clear on folder switch so stale queries never hide notes in the newly opened folder).
- **Note rows inside the expanded folder:**
  - Real `<Link href={...} aria-current={isCurrent ? "page" : undefined}>` elements (standard right-click, middle-click, Cmd/Ctrl-click, browser history).
  - Compact 2–3 line layout:
    - Row 1: Title (`14/20`, `font-medium` when active, `truncate`) + right-aligned **Signed R** (`13/18 tabular-nums`, laurel/terracotta/muted; never money, preserving Privacy Q49).
    - Row 2 (when applicable): Compact `RatingCell` (Rules kept / laurel / ✕ / moonlight stars, `linkUngraded={false}`) or muted sub-label (`Missed trade`, `Plan · day closed`, `Day closed`, week range).
    - Row 3 (when present): 1-line `line-clamp-1` muted preview (`13/18`).
- **Pane header & footer actions:**
  - **Header:** `New note` button (`36px` secondary; creates in the expanded `free`/`custom` folder, or `My notes` when expanded on `All notes`/`Favorites`/`Trade Notes`/`Daily Journal`/etc.) + `Collapse navigation` icon button (`PanelLeftClose`, `aria-label="Hide notes navigation"`).
  - **Footer (pinned below folder list):** `Add folder` (expands inline form with `Escape` cancel) and `Templates` `<Link>` (preserves `?design=premium` in lab).

### 5.2 Mobile & Tablet Notes Sheet (`< 960px`)

- **Default landing:** Below `960px`, opening any note route shows **only the Document Canvas** at full content width (`343px` at `375px` viewport with `16px` gutters). No vertical folder list or note list blocks the document.
- **Trigger:** A prominent, accessible **`Notes` button** (`44×44px` touch target, showing the current folder name + chevron/list icon, e.g., `Trade Notes`) sits in the Document Header bar (replacing the old `Back to Trade Notes` route link). On folder-only routes with no note open (`/notebook`, `/notebook/folder/[id]`), the Notes list renders inline so the screen is never blank.
- **Sheet presentation:** Opens as a modal sheet (`role="dialog" aria-modal="true" aria-label="Notebook navigation"`, `320px` wide from the left edge on tablet `640–959px`, full-width `max-w-[360px]` or bottom/left drawer on `375px` phone) with backdrop scrim (`bg-background/70` in Midnight, `bg-foreground/30` in Marble).
- **Mutual exclusion with AppShell drawer:**
  - Opening the Notes sheet closes the AppShell mobile drawer if open; opening the AppShell drawer closes the Notes sheet. Never render two overlapping navigation drawers.
  - Because `AppShell` manages its own mobile drawer state, S3B coordinates via a shared lightweight shell/window event or `data-drawer-open` check (and closes the Notes sheet automatically if the viewport widens past `960px`).
- **Focus & dismiss behaviour:**
  - Opening moves focus to the expanded folder's search input or the active note link (or Close button if empty).
  - Background document becomes `inert` and body scroll locks while the sheet is open.
  - `Escape`, backdrop click, or the `Close` (`44×44px`) button dismisses the sheet and **returns focus to the `Notes` trigger button**.
  - Activating any note `<Link>` dismisses the sheet and moves focus to `#note-title` (or main document heading) on the newly opened document.
  - Tapping a different folder inside the sheet expands it **in place inside the sheet** without closing the sheet or unmounting the background document.

### 5.3 Performance & large folders (`20,000` trades / `500` notes)

- **Mount only the expanded folder's entries.** Collapsed folders render only their `<button>` header + precomputed count; zero list rows are mounted for collapsed folders.
- **Windowed/progressive rendering for large folders:** If an expanded folder exceeds `200` entries (e.g., a trader with thousands of trades in `Trade Notes`), render an initial slice (e.g., `100` rows, or ensuring the active `aria-current="page"` item is included) with a lightweight `Show more` / intersection sentinel or benchmarked list virtualization in S3B. Benchmark search filtering (`useDeferredValue` on `query`) and folder switching at `20,000` fixture rows before introducing a third-party virtualization dependency.
- **No backend changes:** Search remains client-side over the expanded folder's loaded titles and previews; `NOTES_READ = 500` and `20,000` trade cap remain unchanged.

---

## 6. Annotated layout diagrams

### 6.1 Desktop with navigation open (`1440×900`, sidebar `248px` + Notebook pane `312px`)

```text
+------------------------------------------------------------------------------------------------------+
| TopBar (64px)  [Logo] [Account Selector v]                       [Session] [Streak] [Theme] [Avatar] |
+----------------+-------------------------------------------------------------------------------------+
| Sidebar (248px)| PageHeader (64px)  [Icon] Notebook                                [$ % R pips] [Eye]|
|                +--------------------------+----------------------------------------------------------+
| [Add trade]    | Notes Pane (312px sticky)| Document Canvas (~801px fluid, card-surface)             |
|                | [Notes] [+New] [|<Hide]  |                                                          |
| Dashboard      |--------------------------| EUR/USD · Mon, 16 Nov 2026                 [★] [⋯]       |
| Today          | ▸ All notes          18  | Trade note                                               |
| Trades         | ▸ Favorites           1  |                                                          |
| Grade      [2] | ▾ Trade Notes        12  | +-- Unified Trade Summary (~80px, bg-raised) ----------+ |
|▌Notebook       | | [Q Search Trade Notes] | | Long · SLQ                        4/5 ✕ Rule break   | |
| ────────────── | | 12 notes               | | -1.06R  -$1,015.00              ★★★☆☆  [Details ▾]   | |
| Reports        | | +--------------------+ | |                                 [View trade details ↗] | |
| Models         | | |▌EUR/USD 16 Nov     | | +------------------------------------------------------+ |
| Progress       | | | -1.06R  ✕ 4/5      | |                                                          |
| Weekly review  | | | Sample note...     | | [Template]                                       Saved   |
| ────────────── | | +--------------------+ |  (Contextual 40px strip; reveals B/I/U/H/List when active)|
| Backtesting    | | | USD/CAD 19 Nov     | |                                                          |
| Accounts       | | | +1.95R  Not graded | | Sample note (20/28 H2, max-w 74ch)                       |
|                | | | ...                | | Lab sample text: your own words about the trade go here, |
|                | ▸ Daily Journal      12  | beside its figures and grade. (16/26 Inter, max-w 74ch)  |
|                | ▸ Sessions Recap     11  | • What went to plan                                      |
|                | ▸ Weekly reviews      2  | • What to change next time                               |
|                | ▸ My notes            0  |                                                          |
|                | ▸ Backtesting         1  | ── Trade screenshots (100% document width) ────────────  |
|                | ▸ Ideas               1  | [  Screenshot 1  ] [  Screenshot 2  ] [+ Add / Drop]     |
| ────────────── | ──────────────────────── |                                                          |
| Settings       | ▸ Trash               1  |                                                          |
| Profile        | [+ Add folder] [Templates]|                                                         |
+----------------+--------------------------+----------------------------------------------------------+
```

### 6.2 Desktop with navigation collapsed (`1440×900`, sidebar `248px` + Notebook pane `0px`)

```text
+------------------------------------------------------------------------------------------------------+
| TopBar (64px)  [Logo] [Account Selector v]                       [Session] [Streak] [Theme] [Avatar] |
+----------------+-------------------------------------------------------------------------------------+
| Sidebar (248px)| PageHeader (64px)  [Icon] Notebook                                [$ % R pips] [Eye]|
|                +-------------------------------------------------------------------------------------+
| ...            | Document Canvas (~1129px fluid, card-surface, px-8 py-6)                            |
|                |                                                                                     |
|                | [>| Notes · Trade Notes]   EUR/USD · Mon, 16 Nov 2026                     [★] [⋯]   |
|                |                            Trade note                                               |
|                |                                                                                     |
|                | +-- Unified Trade Summary (~80px, full document inner width) ---------------------+ |
|                | | Long · SLQ    -1.06R  -$1,015.00      4/5 ✕ Rule break  ★★★☆☆  [Details ▾]     | |
|                | |                                                        [View trade details ↗]   | |
|                | +---------------------------------------------------------------------------------+ |
|                |                                                                                     |
|                | [Template]                                                                  Saved   |
|                |                                                                                     |
|                | Sample note                                                <- Prose capped at 74ch  |
|                | Lab sample text: your own words about the trade go here,      for comfortable       |
|                | beside its figures and grade.                                 reading (~660px)      |
|                |                                                                                     |
|                | ── Trade screenshots (spans full ~1065px inner width) ────────────────────────────  |
|                | [  Screenshot 1  ]  [  Screenshot 2  ]  [  Screenshot 3  ]  [+ Drop or paste]       |
+----------------+-------------------------------------------------------------------------------------+
```

### 6.3 Expanded Trade Summary (inline inside `card-well`)

```text
+-- Unified Trade Summary (bg-raised, 12px radius, 1px hairline) --------------------------------------+
| Long · SLQ                                  4/5 ✕ Rule break · ★★★☆☆     [View trade details ↗]     |
| -1.06R   -$1,015.00                                                       [Hide details ▴]           |
|------------------------------------------------------------------------------------------------------|
| Lots: 2.50        Gross pips: -3.9        Account: FTMO 100k        Session: London                  |
| [⚠ This trade changed after it was graded. The grade keeps the R it was graded on...] (if changed)   |
|                                                                                                      |
| ▾ Section II · Entry Criteria                                         Auto-fail · 2/3 · Failed   ▴   |
|     Waited for liquidity sweep                                                                 Met   |
|     Entered inside execution window                                                            Met   |
|     No FOMO chase after displacement   [Auto-fail]                                          Missed   |
|       Reason: Entered 2 minutes late after candle close.                                             |
| ▸ Section I · Bias & Context                                                       3/3 · Passed  ▾   |
| ▸ Section III · Risk & Management                                                  2/2 · Passed  ▾   |
|------------------------------------------------------------------------------------------------------|
| [Setup: Pro trend]  [Mistake: Market chased]   Emotion: Impatient                                    |
| Grade again   ·   View model                                                   Graded 16 Nov 2026    |
+------------------------------------------------------------------------------------------------------+
```

### 6.4 Active editing and contextual formatting state

```text
+------------------------------------------------------------------------------------------------------+
| [B] [I] [U] [S] [🔗] | [H2] [H3] [•] [1.] [“”] | [↶] [↷]             [Template]       Saving…        |
| (40px sticky toolbar strip — replaces idle [Template] / Saved row with zero height jump)             |
+------------------------------------------------------------------------------------------------------+
| [Link bar — only when 🔗 is active: [ https://tradingview.com/...          ] [Apply link] ]          |
+------------------------------------------------------------------------------------------------------+
|                                                                                                      |
| Sample note                                                                                          |
| Lab sample text: your own words about the trade go here,|                                            |
|                                                         ^ active caret (74ch prose measure)          |
| • What went to plan                                                                                  |
| • What to change next time                                                                           |
+------------------------------------------------------------------------------------------------------+
```

### 6.5 Tablet layout (`1024×768`, collapsed `68px` AppShell rail + `312px` collapsible Notes pane)

```text
+------------------------------------------------------------------------------------+
| TopBar (64px)  [Logo] [Account Selector v]              [Session] [Streak] [T] [A] |
+----+-------------------------------------------------------------------------------+
|Rail| PageHeader (64px)  [Icon] Notebook                            [$ % R pips][E] |
|68px+------------------------+------------------------------------------------------+
| +  | Notes Pane (312px)     | Document Canvas (~600px, collapsible to ~928px)      |
| ⌂  | [Notes] [+New] [|<]    | EUR/USD · Mon, 16 Nov 2026                 [★] [⋯]   |
| ◷  | ▾ Trade Notes (12)     | +--- Unified Trade Summary (~92px) ----------------+ |
| ≡  |  [Q Search...]         | | Long · SLQ                      4/5 ✕ · ★★★☆☆    | |
| ✓  |  ▌EUR/USD 16 Nov -1.06R| | -1.06R  -$1,015.00   [Details ▾] [Trade ↗]       | |
|▌✎  |   USD/CAD 19 Nov +1.95R| +--------------------------------------------------+ |
|    | ▸ Daily Journal (12)   | [Template]                                    Saved  |
|    | ▸ Sessions Recap (11)  |                                                      |
|    | ...                    | Sample note                                          |
| ⚙  | [+Folder] [Templates]  | Editor starts at y ≈ 360px (400px+ visible!)         |
+----+------------------------+------------------------------------------------------+
```

### 6.6 Mobile document (`375×812`, `< 960px`)

```text
+-----------------------------------+
| TopBar (56px) [☰] [Logo] [Acct v] |
+-----------------------------------+
| [≡ Trade Notes (12)]    [★] [⋯]   |  <- 44px Notes sheet trigger + actions
| EUR/USD · Mon, 16 Nov 2026        |
| Trade note                        |
+-----------------------------------+
| +--- Trade Summary (bg-raised) -+ |
| | -1.06R  -$1,015   4/5 ✕ ★★★☆☆ | |
| | Long · SLQ                    | |
| | [Details ▾]    [Trade details]| |  <- 44px touch targets
| +-------------------------------+ |
| [Template]                Saved   |  <- 44px utility row
| [B][I][U][H2][•][1.][🔗][↶][↷] →  |  <- 44px horizontal scroll strip (only while editing)
|                                   |
| Sample note                       |  <- Editor starts ~y = 330px (above 812px fold!)
| Lab sample text: your own words   |
| about the trade go here...        |
|                                   |
| ── Trade screenshots ───────────  |
| [ Screenshot 1 ] [ Screenshot 2 ] |
+-----------------------------------+
```

### 6.7 Mobile navigation sheet (`375×812`, opened via `Trade Notes (12)` trigger)

```text
+-----------------------------------+
| TopBar (inert behind scrim)       |
+------------------------------+----+
| Notes                    [✕] |////|  <- 44px Close button; Escape / scrim dismisses
| [+ New note]                 |////|
|------------------------------|////|
| ▸ All notes               18 |////|  <- 44px folder rows
| ▸ Favorites                1 |////|
| ▾ Trade Notes             12 |////|
|  [Q Search Trade Notes     ] |////|  <- 44px input (16px text, no iOS zoom)
|  12 notes                    |////|
|  +-------------------------+ |////|
|  |▌EUR/USD · 16 Nov  -1.06R| |////|  <- Active note highlighted
|  | 4/5 ✕ · Sample note...  | |////|
|  +-------------------------+ |////|
|  | USD/CAD · 19 Nov  +1.95R| |////|
|  | Not graded              | |////|
|  +-------------------------+ |////|
| ▸ Daily Journal           12 |////|
| ▸ Sessions Recap          11 |////|
| ▸ Weekly reviews           2 |////|
| ▸ My notes                 0 |////|
| ▸ Backtesting              1 |////|
| ▸ Ideas                    1 |////|
| ──────────────────────────── |////|
| ▸ Trash                    1 |////|
| [+ Add folder]  [Templates]  |////|
+------------------------------+----+
```

---

## 7. Midnight and Marble treatment

All styling uses existing Variant C semantic tokens (`docs/design/tokens.json`, `globals.css`). **No raw hex values in components.**

| Element | Midnight (`data-theme="midnight"`) | Marble (`data-theme="marble"`) |
| --- | --- | --- |
| **Workspace ground** | `--ct-background` (flat navy) | `--ct-background` (flat cool stone) |
| **Navigation pane & Document canvas** | `card-surface` (`--ct-surface` + `1px --ct-hairline` + `--ct-shadow-card`) | `card-surface` (`--ct-surface` white + `1px --ct-hairline` + `--ct-shadow-card`) |
| **Unified Trade Summary & active toolbar** | `card-well` (`--ct-raised`, `1px --ct-hairline`, no nested card shadow) | `card-well` (`--ct-raised`, `1px --ct-hairline`, no nested card shadow) |
| **Primary action (`Use a template` when empty)** | `--ct-primary` (brass) with `--ct-primary-foreground` | `--ct-primary` (ink) with `--ct-primary-foreground` (white) |
| **Focus ring (`focus-visible`)** | `2px --ct-ring` (brass) with `2px` offset | `2px --ct-ring` (moonlight) with `2px` offset |
| **Active folder / active note row** | `3px --ct-brass` leading edge + `--ct-nav-active` tint + `--ct-foreground` text | `3px --ct-brass` leading edge + `--ct-nav-active` tint + `--ct-foreground` text |
| **Row hover** | `--ct-state-hover` (moonlight 6% over surface) | `--ct-state-hover` (moonlight 5% over surface) |
| **Signed R & result** | `--ct-laurel` (win) / `--ct-terracotta` (loss) / `--ct-muted` (BE); colour-blind overrides via `[data-pnl="cb"]` | Same semantic tokens (≥ 4.5:1 verified on surface & raised) |
| **Rule break & A+ laurel** | `--ct-crimson` ✕ + label; gold/bronze A+ laurel only for textbook grade | `--ct-crimson` ✕ + label; bronze A+ laurel only for textbook grade |
| **Execution stars** | `--ct-moonlight` filled, muted outline empty (never gold/bronze) | `--ct-moonlight` filled, muted outline empty (never gold/bronze) |
| **Warnings / save errors** | Foreground text with `--ct-ochre` ⚠ (`text-warn` / `chip-warn`) | Foreground text with `--ct-ochre` ⚠ (`text-warn` / `chip-warn`) |
| **Mobile sheet scrim** | Dark translucent scrim (`bg-background/75`) | Soft ink scrim (`bg-foreground/30`) |

---

## 8. Typography, spacing and component-sizing table

| Role / Component | Font & Size / Line-height | Weight / Tracking | Dimensions & Spacing |
| --- | --- | --- | --- |
| **Page title (`Notebook`)** | Inter `26/34` (`type-page-title`) | `600`, `-0.01em` | `PageHeader` `64px` min-height |
| **Document title (`#note-title`)** | Inter `20/28` (`type-section-title`) | `600`, `0` | Editable `<input>` on own notes; `<h2>` on trade/day/recap |
| **Prose body (`.note-prose p, li`)** | Inter `16/26` | `400` | `max-w-[74ch]`, `margin-top: 10px` between blocks |
| **Prose H2 (`.note-prose h1, h2`)** | Inter `20/28` | `600` | `max-w-[74ch]`, `margin-top: 20px` above |
| **Prose H3 (`.note-prose h3`)** | Inter **`17/24`** *(fixes current `14/22` inversion)* | `600` | `max-w-[74ch]`, `margin-top: 16px` above |
| **Prose inline code / blocks** | JetBrains Mono `13/20` | `400` | `--ct-raised` pill / `12px` padded `<pre>` |
| **Summary headline R / Money** | Inter `20/28` (`type-figure tabular-nums`) | `600` | Paired with `14/20 500` secondary figure |
| **Summary secondary units** | JetBrains Mono `14/20` (`tabular-nums`) | `500` | Lots/contracts/shares, pips/ticks/points |
| **Summary band height** | — | — | `≥ 80px` min-height desktop (`p-4`, `gap-3`), grows naturally |
| **Contextual toolbar strip** | Inter `13/18` labels, `16px` icons | `500` | `40px` desktop height (`32×32px` buttons), `44×44px` on `<640px` / coarse pointer |
| **Navigation pane (S3B)** | Inter `13/18` folders, `14/20` note titles | `500` active, `400` idle | `312px` width at `≥ 960px`; `36px` folder rows (`44px` coarse); `16px` gap to canvas |
| **Search input (S3B)** | Inter `14/20` (`16px` on `<640px`) | `400` | `38px × 8px` desktop (`44px × 10px` mobile) |
| **Document canvas padding** | — | — | `24px` horizontal / `20px` vertical desktop (`16px` mobile) |

---

## 9. Interaction and keyboard behaviour

| Context | Keyboard & Pointer Behaviour |
| --- | --- |
| **Folder accordion (S3B)** | Native `<button aria-expanded>` per folder. `Tab` / `Shift+Tab` moves sequentially through folder headers (and into the expanded folder's search input and note links). `Enter` or `Space` toggles the folder open/closed without closing the active document. No broken roving-tabindex ARIA tree trapping custom folder action buttons. |
| **Note list (S3B)** | Real `<Link>` rows. `Enter` opens the note (and closes the mobile sheet, moving focus to `#note-title`). Standard browser open-in-new-tab (`Ctrl/Cmd+Click`) and Back/Forward history work natively. |
| **Scoped search (S3B)** | Typing filters the expanded folder's entries immediately (`useDeferredValue` for large folders). `Escape` clears a non-empty search query (or dismisses the mobile sheet when the input is already empty). `role="status" aria-live="polite"` announces the match count. |
| **Collapse / Expand Notes pane** | `Enter`/`Space` on the `Hide notes navigation` / `Show notes navigation` button toggles the `312px` pane without remounting the editor. Focus remains on the toggle button (or moves cleanly to the counterpart button). |
| **Unified Trade Summary** | `Details` / `Hide details` is an independent `<button aria-expanded>`. `View trade details` and `Grade` are independent `<Link>` elements. Expanding/collapsing never steals focus from or remounts the editor. |
| **Contextual toolbar** | Focusing the TipTap editor reveals the formatting controls in the `40px` strip. `Shift+Tab` from the editor reaches the toolbar controls (including Undo/Redo, Link, Heading, Lists, Quote, Template). Activating Link focuses the URL input; `Escape` closes the link bar and returns focus to the TipTap caret. |
| **Global shortcuts** | Existing command palette (`Ctrl/Cmd+K`, `?`) and `G` navigation shortcuts pause automatically while focus is inside TipTap (`contenteditable`), `<input>`, or `<textarea>`. Keyboard shortcuts are never printed in the UI (`aria-keyshortcuts` only, listed under `?`). |
| **Mobile Notes sheet (`< 960px`)** | `Notes` button opens modal sheet and focuses search/active item. `Tab` wraps inside the sheet; background document is `inert`. `Escape`, backdrop tap, or `Close` button dismisses and returns focus to the `Notes` trigger. |

---

## 10. Draft, selection and scroll preservation (Approved Recommendation 4)

Draft preservation is a **release requirement**. The current TipTap editor uses `useNoteSave` with an `800ms` debounce, sequential in-flight loop, revision (`rev`) concurrency check, and `beforeunload` warning.

### Architectural rule: One mounted editor instance

- `NotebookFrame` (S3B) must render **one** `{children}` document slot in a stable React tree position across all viewport widths (`375px` to `2560px`), pane collapse/expand states, and mobile sheet open/close states.
- **Never** mount a second `RichEditor` or `NoteEditor` for mobile vs desktop, nor conditionally wrap `{children}` in different parent elements across the `960px` breakpoint.
- Preserve `key={tradeId}` on `TradeNoteBody`'s `NoteEditor` (`note-editor.tsx` / `note-panes.tsx:414`) so the first save of an unwritten trade note (which assigns a UUID and increments `rev` from `0` to `1`) **never remounts TipTap**.

### Explicit scenario matrix

| # | Scenario | Required behaviour | Engineering note |
| --- | --- | --- | --- |
| **1** | **Typing and immediately opening navigation (or expanding another folder)** | Opening/collapsing the `312px` pane or expanding another folder in the accordion does **not** navigate or unmount `NoteEditor`. Unsaved text, caret position, selection, undo stack, and the `800ms` timer continue uninterrupted. | S3B decouples `expandedFolderKey` (local state) from the active route `view`. |
| **2** | **Expanding trade or rule details while editing** | Clicking `Details` toggles local state inside `TradeSummary` without unmounting `TradeNoteBody`. `onBlur` on `NoteEditor` flushes the pending `800ms` draft safely (or defers cleanly), and clicking back into TipTap preserves undo history and document text. | Avoid `router.refresh()` on summary toggle; keep summary state strictly local. |
| **3** | **Resizing through the `960px` breakpoint** | CSS/layout switches the navigation pane to a closed modal sheet, while `<article>` and `NoteEditor` stay mounted at the exact same React tree path. Text, selection, undo stack, and document scroll position survive intact. | Use CSS grid/visibility or portal-mounted sheet rather than branching the `<article>` parent. |
| **4** | **Opening and dismissing the mobile Notes sheet** | Opening the sheet renders it as an overlay above the mounted `<article>`. Dismissing via `Escape`, backdrop, or `Close` preserves the document's scroll offset, unsaved text, selection, and undo history, and returns focus to the `Notes` trigger. | Lock body scroll without resetting `<main>` scroll top. |
| **5** | **Saving an unwritten trade note for the first time** | First keystroke schedules a save with `idRef.current ??= crypto.randomUUID()` and `rev = 0`. Server creates the row and returns `rev = 1`. Editor stays mounted (`key={tradeId}`), cursor does not jump, and `NoteMenu` (Favorite/Trash) appears using the shared `revRef` without stale rev. | Verify `NoteMenu` only enables after first save returns `id` + `rev` (or passes `idRef` callback) — **flag for live promotion**. |
| **6** | **Slow save, failed save, or revision conflict** | *Slow save:* `Saving…` stays visible; further edits queue in `pending.current` and send automatically on completion. *Network failure:* `stopped = false`, draft stays in `pending.current`, `text-warn` message shown, next edit retries. *Revision conflict (`res.ok === false`):* `stopped = true`, autosave halts to prevent overwriting newer data, `text-warn` error + `Reload` action shown; text remains selectable/copyable in the editor. | Preserves existing `useNoteSave` state machine unchanged. |
| **7** | **Navigating between notes with unsaved changes** | Clicking another note `<Link>` triggers `NoteEditor`'s unmount cleanup (`useNoteSave.ts:118`), which flushes `pending.current` if `!stopped.current`. If a save is in a `stopped` conflict/refusal state, or if a user closes the tab (`beforeunload`), warn before discarding. | **Separate engineering item (live PR):** Consider an in-app confirmation only when `status.kind === "error"` (stopped/failed) so silent navigation doesn't drop an unrecoverable draft. Do not add friction to normal healthy autosaves. |

---

## 11. State matrix covering all nine Notebook fixture views

| # | Fixture route (`/lab/app-shell/notebook/<view>`) | S3A Document changes | S3B Navigation behaviour | Special rules preserved |
| --- | --- | --- | --- | --- |
| **1** | `trade` (`16 Nov`, graded Rule break, 2 screenshots) | Unified `~80px` Trade Summary (replaces `Strip` + `GradeSummaryBar`), contextual toolbar, `74ch` prose, full-width screenshots. | `Trade Notes` expanded (`12`), `16 Nov` active with signed R (`−1.06R`) & `✕ 4/5`. | A+ laurel / crimson ✕, moonlight stars, immutable grade snapshot, `View trade details` lab link. |
| **2** | `trade-empty` (`19 Nov`, ungraded, unwritten) | Unified Trade Summary shows `Not graded` + `Grade` link (lab href), no `Favorite`/`More` until written, `Use a template` primary, placeholder copy. | `Trade Notes` expanded, `19 Nov` active (`+1.95R`, `Not graded`). | First-save `key={tradeId}` preservation, default template prefill behaviour. |
| **3** | `note` (`Sample: ideas to test` in `Ideas`) | Editable `#note-title` input, folder meta (`Ideas`), Favorite + More (Move / Trash), contextual toolbar, `74ch` prose, full-width screenshots. | Custom folder `Ideas` expanded (`1`), custom folder `⋯` menu (`Rename`/`Delete`). | Hide `$ % R pips` unit switch in `PageHeader` (no financial figures on own notes — or keep consistent; see §18). |
| **4** | `session` (`SLQ London · Mar 2026` in `Backtesting`) | Editable title, `Backtesting · SLQ · 2–20 Mar 2026` meta, `Open the session` link (`/lab/app-shell/backtest/mar`), no Move action, contextual toolbar. | `Backtesting` expanded (`1`). | Backtest data strictly separated from live `Trade Notes`. |
| **5** | `trash` (`Sample: an old draft`) | Read-only trash banner (`Restore`, `Delete for good`), read-only `RichEditor` at `74ch`, no formatting toolbar, no upload zone. | `Trash` expanded (`1`) with `Empty trash` button. | Delete confirmation dialog preserved. |
| **6** | `day` (`Thu, 19 Nov 2026` in `Daily Journal`) | Compact `~80px` Day Summary (`+1.95R`, `1` trade, `1 / 0 / 0`, `View in Trades`), plain-text `Plan` textarea at `16/26` within `74ch`, `Template` + autosave status, full-width screenshots. | `Daily Journal` expanded (`12`), signed day R per row. | Plain-text `daily_entries` contract, `plan first saved 07:12`, all active live accounts scope (Q152). |
| **7** | `recap` (`Wed, 18 Nov 2026` in `Sessions Recap`) | Compact `~80px` Day Summary (`−1.06R`), read-only `Session review` at `16/26` within `74ch`, `Open the day journal` link, `One thing for tomorrow`, `Mood / Sleep / Confidence` rows. | `Sessions Recap` expanded (`11`), `Day closed` sub-label. | Read-only Close review; links stay in `/lab/*` in preview. |
| **8** | `weekly` (`Weekly reviews` folder) | Quiet folder-selected empty state (`Pick a weekly review to open it`) or summary cue explaining weekly reviews open on their review page. | `Weekly reviews` expanded (`2`), items link to `/lab/review/<week>` (live `/review/<week>`). | No notes copied; reads `weekly_reviews` directly. |
| **9** | `templates` (`Templates` manager) | Regression coverage only (keep existing 3-section layout), add clear `← Notebook` return link preserving `?design=premium` in lab. | Single-column page (no 312px Notes pane). | London/NY FX offers, custom templates, folder defaults unchanged. |

---

## 12. Accessibility requirements

- **Contrast:** ≥ 4.5:1 for all text (including muted previews, save status, placeholders/labels where required, signed R in both standard and colour-blind modes) and ≥ 3:1 for icons, focus rings, input borders (`--ct-control-border`), and active indicators in **both Midnight and Marble**.
- **Landmarks & headings:** One `<h1>` (`Notebook` in `PageHeader`), `<nav aria-label="Notebook folders">` for the unified pane, `<article aria-labelledby="note-title">` for the document canvas, and explicit `aria-label` on every TipTap textbox (`"Trade note"`, `"Note"`, `"Note (in the trash, read only)"`) and `DayPane` `<Textarea aria-label="Plan">`.
- **No nested interactive controls:** Disclosure buttons (`Details`, folder headers) never wrap links (`View trade details`, `Grade`) or action buttons (`Folder actions`).
- **Live announcements:** `role="status" aria-live="polite"` on scoped search count and save status; `role="alert"` on folder/note mutation errors.
- **Touch targets:** Minimum `44×44px` interactive hit targets on `< 640px` and `@media (pointer: coarse)` for all toolbar buttons, `Notes` trigger, sheet `Close`, folder rows, `Details` toggle, `View trade details`, `Favorite`, and `More`.
- **Zoom & reflow:** Clean reflow at **200% browser zoom** and `375×812` with `scrollWidth <= clientWidth` across all nine routes (eliminating the current `0.67px` mobile overflow).
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` disables toolbar fade, chevron rotation, and sheet slide transitions.
- **Privacy mode accessibility:** When Privacy is active, masked currency/size values (`•••`) must also mask any `aria-label`, `title`, or tooltip text so screen readers never leak hidden cash or position size.

---

## 13. Empty, loading, error and privacy states

- **Empty states:**
  - *Empty folder:* Calm 1-line message (`No notes in <Folder>`, `The trash is empty.`, `No weekly reviews yet. A week can be reviewed from its Friday.`) with one action (`New note`) where applicable. No fabricated charts or coaching copy.
  - *Search with 0 matches:* `No notes match “<query>”.` + `Clear search` button.
  - *Unwritten trade note:* Placeholder copy + primary `Use a template` button.
  - *Unlisted trade (live `notebook-page.tsx:82`):* Record fix for live promotion to replace stale *"older than your newest 500 trades"* with the current `20,000` limit (or omit the number).
- **Loading states (D10):**
  - Align `NotebookSkeleton` in `notebook-page.tsx` at live promotion to match the S3B **2-column geometry** (`312px` pane skeleton + fluid document skeleton with `80px` summary skeleton and prose lines) at `≥ 960px`, and **single-column document skeleton** below `960px`.
  - Use `--ct-skeleton` (≥ 3:1 on Marble white) with reduced-motion support.
- **Error states:**
  - Inline `role="alert" className="type-label text-warn"` for folder create/rename/delete, favorite/trash, and attachment errors.
  - Save failures keep the draft in memory; stopped conflicts display `Reload`.
  - Missing `loadLiveTrade` grade data degrades gracefully (trade summary + editor remain usable).
- **Privacy mode:**
  - Masks money (`Net`) and position size (`Lots`/`Contracts`/`Shares`) with `•••` in the Trade Summary and expanded details (and accessible labels).
  - **Signed R** (`+1.76R`, `−1.06R`), **pips/ticks/points**, **Rules kept**, **Execution stars**, and **note text** remain visible (Q49).

---

## 14. Technical dependencies and shared-component risks

Addressing all six findings from Codex's S3 implementation plan:

1. **Fixture links escaping to signed-in routes:** Currently `live-notebook.tsx` hardcodes `/notebook/...` and `note-panes.tsx` hardcodes `/trades/...` and `/trades/day#...`.
   - *Design contract:* Separate entry identity from URL mapping via an optional `hrefFor` / link-resolver prop (defaulting to live `/notebook/...` and `/trades/...`). In `/lab/app-shell/notebook/*`, resolve all folder, note, trade-detail, grade, day, recap, weekly, session and templates links to `/lab/*` destinations while preserving `?design=premium`.
2. **`usePremiumDesign()` vs `useLabPremiumPreview()`:** `usePremiumDesign()` returns `true` for signed-in users (`live || preview`).
   - *Design contract:* Gate S3A and S3B preview styling strictly at the fixture boundary with **`useLabPremiumPreview()`** (`apps/web/src/components/shell/use-premium-design.ts`), passing explicit **default-off** options (e.g., `premiumDocument?: boolean`, `unifiedNavigation?: boolean`) into `NotebookFrame`, `TradeNotePane`, `NoteEditor`, and `RichEditor`. Signed-in Notebook remains 100% untouched until Codex's live promotion PR.
3. **Shared `TradeNoteBody` on the Trade detail page:** Used by `apps/web/src/app/(app)/trades/[id]/page.tsx` and `apps/web/src/app/lab/app-shell/trade/[day]/lab-live-trade.tsx`.
   - *Design contract:* Keep `TradeNoteBody` default props unchanged so the Trade detail Notes tab preserves its exact current appearance and behaviour during S3A/S3B previews.
4. **Stale `500 trades` empty-state copy:** `apps/web/src/app/(app)/notebook/notebook-page.tsx:82` cites *"older than your newest 500 trades"* while `apps/web/src/lib/trades/data.ts:116` permits `20,000`.
   - *Action:* Logged for Codex to update during the combined S3 live promotion PR (no change in S3A/S3B fixture PRs).
5. **Dedicated Playwright coverage:** Existing `apps/web/e2e/lab-notebook.spec.ts` targets the legacy `/lab/notebook/*` prototype.
   - *Action:* Add a dedicated **`apps/web/e2e/lab-premium-notebook.spec.ts`** covering `/lab/app-shell/notebook/*?design=premium` (and switch-off isolation) while keeping `lab-notebook.spec.ts` green.
6. **Simulated lab saves vs authenticated verification:** `lab-notebook.tsx` mocks `saveNote` / `saveDay` in memory.
   - *Action:* Lab previews simulate slow save, recoverable network error, and revision conflict states via fixture/harness controls to test UI & draft retention; **authenticated persistence across reload, real Supabase Storage attachment upload/delete, RLS isolation, and multi-account switching** must be verified locally by Codex with a signed-in test user during the S3 live promotion stage.

---

## 15. Proposed implementation files by stage

| Stage | Owner | Permitted files (under `apps/web/src/` and `apps/web/e2e/`) | Explicitly untouched |
| --- | --- | --- | --- |
| **S3A** (Document & Trade Summary preview) | Antigravity | `app/lab/app-shell/notebook/[view]/lab-notebook.tsx`, `lab/app-shell-notebook.ts`, `lab/routes.ts`, `components/notebook/{note-panes,note-editor,rich-editor}.tsx` (default-off options), new `components/notebook/trade-summary.tsx` (reusing `RuleSections` / helpers from `components/trade/grade-summary.tsx`), `e2e/lab-premium-notebook.spec.ts`, scoped `design/screens/` captures | `notebook-page.tsx`, `lib/notebook/*`, `use-note-save.ts`, `globals.css` defaults, `trades/[id]`, SQL, `00-handoff.md` |
| **S3B** (Unified Navigation preview) | Antigravity | `app/lab/app-shell/notebook/[view]/lab-notebook.tsx`, `lab/app-shell-notebook.ts`, `lab/routes.ts`, `components/notebook/live-notebook.tsx` (default-off unified nav + `hrefFor` resolver), new `components/notebook/notebook-nav.tsx` (312px pane + `<960px` sheet), `e2e/lab-premium-notebook.spec.ts`, scoped `design/screens/` captures | Same live/backend/SQL exclusions as S3A |
| **S3 Live** (Combined promotion) | Codex | `app/(app)/notebook/notebook-page.tsx` (opt-in flags, aligned `NotebookSkeleton`, fix stale `500 trades` copy), `app/globals.css` (promote `.note-prose h3` `17/24` if not scoped in S3A), `docs/00-handoff.md`, signed-in e2e & local authenticated QA | No DB migration expected; `packages/core/**` and `supabase/**` untouched |

---

## 16. Acceptance criteria and verification matrix

### Viewport, theme & accessibility matrix (for S3A, S3B, and S3 Live)

| Dimension | Required coverage |
| --- | --- |
| **Viewports** | `375×812` (phone), `959px` & `960px` (sheet/pane boundary), `1024×768` (tablet), `1440×900` (laptop), `1920×1080` (desktop), `2560×1440` (ultrawide) |
| **Themes & modes** | Midnight + Marble; `?design=premium` ON vs OFF isolation; Colour-blind P&L mode; Privacy mode; `prefers-reduced-motion: reduce`; `200%` browser zoom |
| **Accessibility** | Zero `axe` WCAG 2.1 AA violations; `scrollWidth <= clientWidth` (no page or nested overflow); visible focus rings; `44×44px` coarse-pointer targets; keyboard navigation & `Escape` focus return |

### Functional & data verification checklist

- [ ] **All 9 fixture views:** `trade`, `trade-empty`, `note`, `session`, `trash`, `day`, `recap`, `weekly`, `templates` render cleanly with zero console errors.
- [ ] **Trade result edge cases:** Positive R, negative R, breakeven (`±0.1R`), outlier R, missing R (`No R`, never `0R`), missed trade, ungraded trade, discretionary trade, A+ laurel, crimson rule break, optional moonlight execution stars, instrument-specific units (`lots/pips`, `contracts/ticks`, `shares/points`).
- [ ] **Content stress:** Very long trade/note titles, long multi-heading documents (sticky toolbar), long unspaced URLs/words (`overflow-wrap: anywhere`), large folder (`1,000+` / `20,000` trade benchmark in S3B).
- [ ] **Draft preservation:** Type + select + expand summary / toggle nav / resize across `960px` / open & dismiss mobile sheet within `800ms` delay → text, selection, undo stack, scroll and save state preserved.
- [ ] **Save failure & first-save states:** Unwritten trade first save keeps editor mounted; simulated slow save, recoverable network error, and stopped revision conflict (`Reload`) behave per §10.
- [ ] **Actions & scope:** Favorite, Move, Trash, Restore, Delete for good, Empty trash, Add/Rename/Delete folder, Template apply, Screenshot view/add/delete, Back/Forward history, account scope separation (live Trade Notes vs all-active Day vs Backtesting).
- [ ] **Regression protection:** Switch-off Notebook, Trade detail Notes tab (`/lab/app-shell/trade/*`), existing `lab-notebook.spec.ts`, `mobile.spec.ts`, and shell/header specs pass unchanged.

---

## 17. Deferred S3C and S3D scope (not part of S3A, S3B, or S3 Live)

Per **Approved Recommendation 5** and **P6**, the following remain **separately scoped future proposals** and must **not** delay S3 live promotion or **S4 (Settings → Risk)**:

- **S3C — Focus mode:** A dedicated toggle that temporarily hides both the AppShell sidebar and the `312px` Notebook navigation pane while preserving the mounted document, selection, and scroll, and restoring prior layout preferences on exit without overwriting saved sidebar state (`chartemis.sidebar.collapsed`). *Future dependency:* clean coordination hook with `AppShell` collapse state.
- **S3D — Reusable journal sections:** Optional, user-controlled template-based sections (`Context`, `Setup`, `Execution`, `Mistakes`, `Screenshots`, `Reflection`) built on existing plain-text templates and `H2` headings—never mandatory and never hard-coding trading rules. *Future dependency:* S3A prose heading hierarchy (`20/28` H2).
- **Also explicitly deferred to separate tickets:** Editable TipTap tables, screenshot captions, callout blocks, inline image storage inside `notes.body`, cross-folder search, new persistence formats, and any new database migrations or RLS changes.

---

## 18. Remaining decisions for Ikram

Approved decisions (S3A/S3B split, `74ch` `16/26` prose, `~80px` expandable summary, `312px` collapsible pane, `<960px` Notes sheet, draft preservation, S3C/S3D deferral) are **not** reopened. Only three minor design trade-offs remain for confirmation:

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| **N-1** | **Contextual toolbar visibility on desktop** | **A.** Fixed `40px` strip that shows `[Template]` + `Saved` when idle and reveals formatting icons on editor focus (zero layout jump). **B.** Always-visible quiet muted formatting bar that gains contrast on focus. | **Option A (Recommended):** Keeps reading mode calm and uncluttered while guaranteeing zero vertical jump when typing begins. |
| **N-2** | **Unit/Privacy controls in `PageHeader` on non-financial Notebook views (`note`, `session`, `weekly`, `trash`)** | **A.** Keep `ViewModeSwitch` visible on all Notebook views so the header never shifts as you switch folders. **B.** Show `ViewModeSwitch` only on `trade`, `day`, and `recap` views where figures appear. | **Option A (Recommended):** Prevents header jumping when switching between Trade Notes and My notes, and Privacy still protects trade previews in `All notes` / `Favorites`. |
| **N-3** | **Large-folder rendering strategy in S3B (`Trade Notes` up to `20,000` trades)** | **A.** Progressive windowing (`100` rows initially + auto-load on scroll / always include active note) with zero new dependencies. **B.** Add a lightweight list virtualizer if `20,000`-row benchmark exceeds `16ms` frame budget. | **Option A first, benchmarked in S3B:** Keeps native link/Ctrl+F/accessibility semantics simple; escalate to **B** only if benchmark shows jank. |

---

## 19. Recommended implementation order

No database migration is expected for S3A, S3B, or S3 Live.

1. **S3A fixture-only preview PR** — Antigravity (`gemini/premium-notebook-doc`)
2. **Independent technical review** — Codex
3. **Visual approval** — Ikram
4. **S3B fixture-only preview PR** — Antigravity (`gemini/premium-notebook-nav`)
5. **Independent technical review** — Codex
6. **Visual approval** — Ikram
7. **Combined S3A + S3B live promotion PR** — Codex (`codex/premium-notebook-live`, including `NotebookSkeleton` alignment, stale `500 trades` copy fix, and authenticated persistence verification)
8. **Independent browser QA & visual review** — Antigravity
9. **Merge decision** — Ikram

---

## 20. Handoff note

*(For Codex to reconcile into `docs/00-handoff.md` after this proposal PR merges; `docs/00-handoff.md` was not edited here.)*

- **Proposed:** `docs/design/premium-notebook-proposal.md` defines the S3A (Document & Trade Summary) and S3B (Unified `312px` Navigation + `<960px` Notes Sheet) Premium Notebook redesign, grounded in a live browser and source audit of all nine `/lab/app-shell/notebook/*` routes (`origin/main` `87fb0601`).
- **Confirmed boundaries:** Fixture previews gate behind `useLabPremiumPreview()` with default-off options, keep all lab links inside `/lab/*` (preserving `?design=premium`), leave `TradeNoteBody` unchanged on the Trade detail page, and keep S3C (Focus mode) and S3D (Reusable sections) separately scoped so S4 (Settings → Risk) is not delayed.
- **Open for Ikram:** Three minor trade-offs (`N-1` contextual toolbar idle state, `N-2` header unit switch on non-financial notes, `N-3` large-folder windowing vs virtualization) plus approval to start S3A.
- **Next:** Codex independent technical review of this proposal → Ikram approval → Antigravity starts S3A fixture preview.
