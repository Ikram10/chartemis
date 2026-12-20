# Chartemis · S3 Premium Notebook Design Proposal (S3A & S3B)

- **Author:** Antigravity (Gemini 4 Neon) · **Date:** 20 December 2026 · **Base:** `origin/main` at `87fb0601`
- **Status:** Draft documentation-only proposal revised after Codex's independent technical review (PR #235). No application code, tokens, fixtures, screenshots or database schemas are modified by this PR.
- **Authorisation:** Ikram approved in chat on 20 Dec 2026: *"Approved, including all five recommendations. Please prepare the prompt for Antigravity to proceed with the S3A and S3B design proposal, keeping S3C and S3D separately scoped."* On 20 Dec 2026 Ikram also approved recommendations **N-1**, **N-2** and **N-3** and requested this revision addressing Codex's eight findings (`F1`–`F8`) and the first-save clarification.

---

## 1. Executive recommendation

Redesign the Chartemis Notebook in **two staged, fixture-first previews**—**S3A (Premium Document & Trade Summary)** followed by **S3B (Unified Notebook Navigation)**—before promoting both together in a separate signed-in PR led by Codex.

1. **Make the document the dominant surface (S3A).** Replace the `176px` raised statistics strip and separate `39px` grade bar with **one coherent, expandable trade summary** targeting an `80px` minimum height on wide desktops (`~140px` vertical height reclaimed above the fold). Strictly distinguish loaded/graded, confirmed-ungraded, grade-load-failure, missed, archived and discretionary states (`F1`, `F3`). Reveal formatting controls contextually during editing in a stable toolbar region with width-aware `More` grouping (zero horizontal overflow, `F4`, `F5`, `N-1`), constrain prose to `74ch` at `16/26` Inter (`20/28` H2, `17/24` H3), and allow screenshots and supported tabular blocks to use the available document width.
2. **Consolidate navigation into one collapsible `312px` pane (S3B, scoped under P6).** Replace the separate `230px` folder column and `300px` note list with one collapsible, searchable navigation pane at `≥ 960px` (`~234px` horizontal width reclaimed at `1440px`, expanding the document column from `567px` to `~801px` with navigation open and `~1129px` when collapsed). Below `960px`, open Notes in a single modal sheet so phones land straight on the document. Use progressive rendering (`~100` rows initially) for large folders, benchmarked at `1,000` and `20,000` trades (`N-3`).
3. **Protect draft state as a release requirement (`F2`, `F8`, First-Save).** Keep a **single mounted TipTap editor** across layout, breakpoint, summary-expansion and sheet transitions. Treat prevention of silent draft loss during navigation and clean first-save identity propagation as **mandatory S3 Live engineering requirements owned by Codex** (the current unmount cleanup in `use-note-save.ts` does not yet guarantee zero silent draft loss).
4. **Keep S3C (Focus mode) and S3D (Reusable journal sections) separately scoped.** Neither is a dependency of S3A, S3B or combined live promotion, and neither delays S4 (Settings → Risk).

---

## 2. Current-state audit with specific evidence

Audited against `origin/main` (`87fb0601`) across all nine `/lab/app-shell/notebook/[view]` routes in **Midnight** and **Marble** (`?design=premium` and default), plus source inspection of `live-notebook.tsx`, `note-panes.tsx`, `note-editor.tsx`, `rich-editor.tsx`, `use-note-save.ts`, `templates-manager.tsx`, `grade-summary.tsx`, `attachment-gallery.tsx`, `app-shell.tsx`, `top-bar.tsx`, `page-header.tsx`, `notebook-page.tsx`, `lib/notebook/data.ts`, `lib/notebook/actions.ts`, and `globals.css`.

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
| **Sticky header reality (`F4`)** | `top-bar.tsx:62` is `sticky top-0 z-50 h-14 md:static` (sticky **only** `< 768px`, static `≥ 768px`). `page-header.tsx:129` is `md:sticky md:top-0 md:z-30` (static `< 768px`, sticky at `top: 0` `≥ 768px`, height `~80px` and grows when wrapped/zoomed). | Any fixed `top: 64px` sticky offset would overlap `PageHeader` at `≥ 768px` and leave a dead gap below `TopBar` at `< 768px`. |
| **Navigation & search friction** | Switching folders (`live-notebook.tsx:163`) immediately navigates away via `router.push("/notebook/folder/...")`, closing the open document. `FolderTree` uses `div[role="treeitem"]` with click handlers rather than disclosure buttons and links. | Cannot browse another folder to check a past note without losing the current writing context. |
| **Silent draft loss on unmount (`F2`)** | `use-note-save.ts:114–119` runs `if (pending.current && !stopped.current) void run()` during unmount cleanup without awaiting completion or preserving a failed draft. | A delayed network failure or revision conflict after navigation begins can silently discard unsaved edits. |
| **First-save identity gap** | `lib/notebook/actions.ts:48–68` (`saveNote`) returns `{ ok: true, rev }` (not `id`). `use-note-save.ts:50,72` keeps `idRef.current` internal and only invokes `onSaved?.(res.rev)`. `note-panes.tsx:358` gates `NoteMenu` on the initial `note` prop. | After an unwritten trade note's first save succeeds, client-side `Favorite`/`More` controls cannot reliably activate with the created `id` and `rev` until a refresh or explicit client callback bridges them. |
| **Mobile & tablet limitations** | Below `1024px` (`max-lg`), opening a note hides lists behind a route link, unmounting the editor on return. Between `1024–1279px`, the horizontal folder bar omits `Add folder`. | Mobile users suffer full route transitions and cannot peek at another note without losing draft/scroll state. |
| **Accessibility issues** | `GradeSummaryBar` collapsed preview truncates mid-sentence (`"· ."`). `live-notebook.tsx:431` renders every entry in `shown` without cap (`trades` loader allows `20,000`). Mobile `Toolbar` wraps to `152px` of `44×44px` buttons even while reading. | Cluttered tab order on mobile, potential DOM bloat on large trade folders, and noisy reading mode. |
| **Fixture vs signed-in drift (`F7`)** | `live-notebook.tsx` and `note-panes.tsx` hardcode `/notebook/...`, `/trades/...`, and `/trades/day#...` in both `<Link>` and `router.push()` calls. `notebook-page.tsx:82` still cites *"older than your newest 500 trades"* while `loadTrades` permits `20,000`. `lab-notebook.tsx` triggers a Next.js 16 `<Suspense>` params warning. | Clicking or creating/deleting items in lab exits `/lab/*` into signed-in routes; stale live empty-state copy. |

---

## 3. Proposed information architecture

```text
AppShell (TopBar: sticky 56px <768px, static 64px ≥768px | Sidebar: 248px/68px ≥960px, Drawer <960px)
└── Notebook Workspace (fluid editor width within shell main)
    ├── PageHeader (static <768px, sticky top-0 z-30 ≥768px; title "Notebook" + NotebookPen tile | right: consistent ViewModeSwitch across all Notebook workspace views [N-2])
    ├── [S3B ≥960px] Unified Notebook Navigation Pane (312px expanded, collapsible to 0px; sticky below live PageHeader height)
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
    │   │   ├── [Custom folders] (N)     ← sibling rename / delete menu
    │   │   ├── ─── divider ───
    │   │   └── Trash (N)                ← Empty trash action when expanded & non-empty
    │   │   [Expanded folder slot]:
    │   │   ├── Scoped Search input ("Search in <Folder>") across full loaded folder + live result count + cap notice
    │   │   └── Progressively rendered Note List (~100 rows initial [N-3], active item always accessible, real <Link> rows)
    │   └── Footer row: Add folder (inline form) + Templates link
    │
    ├── [S3B <960px] Notes Sheet (modal drawer, mutually exclusive with AppShell drawer)
    │   └── Same Unified Navigation content (folders, scoped search, note links, Add folder, Templates)
    │
    └── Document Canvas (remaining available width; single persistent <article> container)
        ├── Document Header Bar (title / editable title input, subtle folder/context meta, Favorite + More menu when persisted, mobile "Notes" sheet trigger)
        ├── [Trade / Day / Recap] Unified Expandable Summary Band (~80px min desktop height; replaces Strip + GradeSummaryBar)
        ├── [Editable Notes] Contextual Formatting Toolbar (stable 40px desktop strip [N-1], sticky below active shell header [F4], width-aware More menu [F5])
        ├── Prose Region (max-w-[74ch], 16/26 body, 20/28 H2, 17/24 H3)
        └── Full-Width Media & Attachments Region (100% document inner width; AttachmentGallery + future supported tables)
```

**Scope preservation rules (unchanged from live loaders):**
- **Trade Notes** follows the header's selected live accounts (`data.trades`). Backtest trades never appear here.
- **All notes** includes written trade notes (including written backtest trade notes, V1.2 P0-1 decision 3), own notes, day plans, recaps and weekly reviews.
- **Daily Journal** and **Sessions Recap** read `daily_entries` and compute day figures over all active live accounts (Q152).
- **Backtesting** holds one note per backtest session and links to its session page.
- **Templates** remains its own route (`/notebook/templates`, lab `/lab/app-shell/notebook/templates`) with its existing separate layout (no `ViewModeSwitch`, `N-2`) and a clear `← Notebook` return link.

---

## 4. S3A — Premium Document & Trade Summary specification

S3A upgrades the **document canvas, trade summary and contextual editor** while keeping the existing `NotebookFrame` folder/list columns intact.

### 4.1 Prioritising writing space (Approved Recommendation 1)

- **Single calm document surface:** `<article>` uses `card-surface` (`12px` radius, `1px --ct-hairline`, `24px` horizontal / `20px` vertical padding on desktop; `16px` padding on mobile). Remove the extra nested `bg-surface` frame around TipTap so prose writes directly onto the document canvas with subtle focus affordance.
- **Prose measure:** Constrain text blocks (`p`, `h1–h3`, `ul`, `ol`, `blockquote`, `pre`) inside `.note-prose` to `max-w-[74ch]` (`~640–680px` at `16px` Inter), left-aligned with the document title and summary.
- **Full-width media & tables:** Remove `max-w-[80ch]` from `NoteEditor` and `AttachmentGallery`. Allow `AttachmentGallery` and any supported tabular content to span `100%` of the document's inner width (`max-w-full`). Wrap long cell text (`overflow-wrap: anywhere`) so nothing causes horizontal overflow.
- **Vertical budget before writing (Desktop `1440×900`):**
  - Target TipTap editor start at **`y ≈ 360–400px`** (down from `609px`, reclaiming **`~210–250px`** above the fold).

### 4.2 Unified expandable Trade Summary (Approved Recommendation 3; F1, F3, F6)

Replaces both `Strip` (`note-panes.tsx`) and `GradeSummaryBar` (`grade-summary.tsx`) with one coherent `card-well` (`bg-raised`, `12px` radius, `1px --ct-hairline`, no nested card border) band inside the document header region.

#### Trade result state matrix (`F3` — existing financial & unit rules preserved)

| Trade state | Headline figure | Secondary figure | Tone / rules |
| --- | --- | --- | --- |
| **Executed, valid R** (`rStatus === "ok"`, `r !== null`, not breakeven) | Signed R (`+1.76R` / `−1.06R`) in `type-figure` (`20/28 600`) | Net money (`+$1,040.00` / `−$1,015.00`, masked `•••` in Privacy). When `mode === "currency"`, money leads and signed R sits beside it. | `--ct-laurel` (win) / `--ct-terracotta` (loss), colour-blind overrides supported. |
| **Executed, breakeven** (`±0.1R` account band) | Signed R (e.g., `+0.02R` / `−0.04R`) | Net money (masked in Privacy) | Muted foreground (`--ct-muted`), preserving existing `±0.1R` treatment. |
| **Executed, missing R** (`rStatus !== "ok"` or `r === null`) | **`No R`** (never `0R`) | Net money in neutral foreground ink (`Q78`, masked in Privacy) | Never fabricated as `0R`; preserves `No stop` / `invalid-stop` / `no-pip-value` honesty. |
| **Missed trade** (`tradeType === "missed"`) | **`Not taken`** | None (no fabricated monetary result or `No R`) | Neutral foreground; never rendered as missing R, `0R`, or executed P&L. |
| **Sample trade** (`tradeType === "sample"`) | **`Sample trade · net`** + Net money (masked in Privacy) | None | Neutral foreground; preserves existing separate treatment. |

#### Grade availability & eligibility matrix (`F1` — never infer ungraded from missing grade object)

| # | State | Collapsed summary display | Grading action | Expanded details & editor |
| --- | --- | --- | --- | --- |
| **1** | **Loaded & graded** | Rules kept (`4/5` or `9/10`, never letter grades) + **A+ laurel** (when textbook & no data flag) or **crimson ✕ + `Rule break`** + optional **moonlight execution stars** | `Grade again` inside expanded footer (only if `accountActive`) | Full saved snapshot (`RuleSections`), tags, emotion, `changedSince` warning, `View model`, `Graded <date>`. Editor usable. |
| **2** | **Loaded & confirmed ungraded** (`gradeState === "ungraded"`) | **`Not graded`** (muted) | **`Grade`** link shown **only** when trade is live & `accountActive` | Secondary trade units (`lots/contracts/shares`, `pips/ticks/points`) shown on expand; no fabricated rule list. Editor usable. |
| **3** | **Grade / trade-detail load failure** (`gradeState === "unavailable"`) | **`Grade unavailable`** (neutral muted label, never `"Not graded"`) | **Suppressed** (never offer `Grade` when eligibility or existing grade is unknown) | Secondary trade units from `TradeListRow` remain expandable; neutral note `"Saved grade details couldn't be loaded."` Editor remains **fully usable**. |
| **4** | **Missed trade** | **`Missed trade`** badge/meta; no Rules kept / stars slot | **Suppressed** (no grading action) | Secondary planned metadata only where present. Editor usable. |
| **5** | **Archived account** | If graded: full saved Rules kept + stars. If ungraded: `Not graded` + `Account archived`. | **Suppressed** (`Account archived · restore it to grade`) | Existing saved grade snapshot remains readable where currently permitted. Editor usable. |
| **6** | **Discretionary trade** | **`Discretionary`** (with model name if named, or `Discretionary · No model`) + saved Rules kept / stars if graded against a model | `Grade` / `Grade again` only when loaded & `accountActive` | Preserves existing discretionary classification and whatever saved snapshot applies. Editor usable. |

#### Collapsed layout (target `~80px` min-height on wide desktop; grows naturally on wrap/zoom)

- **Left group:** Direction (`Long`/`Short`) · Model (`SLQ`, `SLQ · Discretionary`, or `Not set`) above Headline Result + Secondary Figure (per `F3` table above).
- **Middle/Right execution group:** Grade state per `F1` table above (Rules kept distinct from optional moonlight execution stars).
- **Far-right action cluster (siblings — never nested inside the disclosure `<button>`):**
  - **`View trade details ↗`** (`<Link>`, `36px` outline/secondary desktop, `44px` coarse pointer).
  - **`Details` / `Hide details`** (`<button type="button" aria-expanded={open} aria-controls={panelId}>` with `ChevronDown`).

#### Expanded layout & shared component reuse (`F6`)

- Inline drawer inside the same `card-well`, separated by `1px --ct-hairline`:
  1. Secondary trade figures (`<dl>`): instrument-specific **Size** (`Lots`/`Contracts`/`Shares`, `JetBrains Mono`, masked in Privacy including accessible labels/tooltips) and **Gross steps** (`Gross pips`/`ticks`/`points`, `JetBrains Mono`).
  2. `grade.changedSince` warning (`chip-warn` with ochre `⚠`) when present.
  3. Saved rule sections reusing **`RuleSections`** (currently private inside `apps/web/src/components/trade/grade-summary.tsx`). S3A is permitted a **minimal, narrowly scoped export** of `RuleSections` (and required presentation helpers/types) from `grade-summary.tsx` without altering `GradeSummaryBar`, `GradeSummaryCard`, or `/trades/[id]` rendering, and without duplicating grading logic. If a broader refactor proves necessary, stop and flag for separate technical review first.
  4. Saved tags (`TagChip`), emotion, and footer links (`Grade again` / `Account archived`, `View model`, `Graded <date>`).

#### Mobile behaviour (`< 640px`)

- Stacks into two clean rows inside `card-well`:
  - Row 1: Headline result + secondary figure (left) · Grade state / moonlight stars (right, wraps cleanly).
  - Row 2: Direction · Model (`13px` muted) + `Details` toggle (`44px` target) + `View trade details` (`44px` target).
- Expanded details stack in a 2-column `<dl>` above the collapsible rule sections.

### 4.3 Contextual Editor & Formatting Toolbar (`N-1`, `F4`, `F5`)

#### Contextual reveal without vertical jump (`N-1` — Approved)

- **Desktop (`≥ 640px`):** Reserve a stable **`40px` toolbar strip** directly above TipTap prose.
  - **Idle / Reading state:** Displays **Template** (`Use a template` primary when empty, `Template` secondary when populated) on the left and **Save status** (`Saved`, `Unsaved changes`, `Saving…`, or `text-warn` error + `Reload`) on the right.
  - **Editing state** (active whenever focus is inside TipTap, the toolbar, a toolbar dropdown/More menu, or the inline link form): Formatting controls appear inside the same `40px` strip (`150ms ease-out`, disabled under `prefers-reduced-motion`), with Template and Save status anchored on the right. Height remains `40px`, preventing vertical layout jumps.
  - **Focus retention:** Track editing focus on the editor+toolbar wrapper (`!e.currentTarget.contains(e.relatedTarget)`) plus an explicit open-menu/link-form guard so clicking toolbar controls, opening the `More` menu, or editing a link URL **never collapses the toolbar prematurely**.

#### Sticky positioning relative to actual shell headers (`F4`)

Do **not** assume a fixed `top: 64px` offset. Match the real `TopBar` (`top-bar.tsx:62`) and `PageHeader` (`page-header.tsx:129`) sticky behaviour at every breakpoint:

| Viewport band | Actual sticky shell chrome | Toolbar & S3B pane sticky offset |
| --- | --- | --- |
| **`< 768px`** (incl. `375px` phone) | `TopBar` is **`sticky top-0 z-50 h-14` (`56px`)**. `PageHeader` is **`static`** (scrolls away). | Toolbar sticks at `top: var(--notebook-sticky-top, 56px)` (`z-20`, flush beneath `TopBar` with zero dead gap and zero overlap). |
| **`≥ 768px`** (incl. `959px`, `960px`, `1024px`, `1440px+` & `200%` zoom) | `TopBar` is **`md:static`** (scrolls away). `PageHeader` is **`md:sticky md:top-0 md:z-30`** (`~80px` normally; taller when controls wrap or at `200%` zoom). | Measure the rendered `PageHeader` height via `ResizeObserver` into `--notebook-sticky-top` on the Notebook workspace container (defaulting cleanly to `80px` before measurement). Both the sticky toolbar (`z-20`) and the S3B `312px` navigation pane (`z-10`) stick at `top: var(--notebook-sticky-top)` so they **never** overlap `PageHeader`, **never** leave unnecessary blank space above, and adapt automatically if `PageHeader` wraps or zooms. |

- When the user focuses inside a long document, ensure `scroll-margin-top` on `.note-prose` matches `calc(var(--notebook-sticky-top) + 48px)` so the active caret and focused heading are never obscured behind the sticky header or toolbar.

#### Width-aware grouped controls & `More` menu — zero horizontal overflow (`F5`)

Replace any horizontally scrolling toolbar with a **container-width-aware toolbar + accessible `More` (`⋯`) menu** (using `ResizeObserver` on the toolbar container, works identically in narrow S3A desktop columns, `1024px` tablet, `200%` zoom, and `375px` phones):

1. **Directly visible primary controls (priority order):**
   - `Bold`, `Italic`, `Heading` (`H2` / `H3`), `Bulleted list`, `Undo`, `Redo` (plus `More ⋯` trigger when any secondary control overflows).
   - On wide desktops (`≥ 640px` toolbar container width), all 11 formatting controls + `Template` + `Save status` sit directly on one `40px` row with no `More` button needed.
2. **Secondary controls moved into accessible `More` (`⋯`) menu when width is constrained:**
   - First to group (narrow desktop / S3A `~520px` inner width / `200%` zoom): `Strikethrough`, `Underline`, `Blockquote`, `Numbered list`, `Link`.
   - Narrowest floor (`375px` phone, `311px` inner width, `44×44px` touch targets): Single `44px` row shows **`Bold`, `Italic`, `Heading`, `Bulleted list`, `Undo`, `More ⋯`** (`6 × 44px + gaps ≈ 284px ≤ 311px`), with `Redo`, `Underline`, `Strikethrough`, `Link`, `Numbered list`, and `Blockquote` inside `More ⋯`. `Template` and `Save status` sit in a clean `44px` utility row directly above.
3. **Interaction guarantees:**
   - Every existing formatting capability remains available (`Bold`, `Italic`, `Underline`, `Strikethrough`, `Link`, `H2`/`H3`, `Bulleted list`, `Numbered list`, `Blockquote`, `Undo`, `Redo`).
   - Applying an action from `More ⋯` preserves the TipTap selection (`editor.chain().focus()...`) and closes the menu cleanly; dismissing `More ⋯` with `Escape` returns focus to the `More` trigger (or editor when applying a format).
   - Opening `Link` (directly or from `More ⋯`) opens the inline `38px` (`44px` mobile) URL form directly below the toolbar; `Escape` closes the form and restores focus to the TipTap caret.
   - **Zero horizontal scrolling** (`scrollWidth <= clientWidth`) and **no multi-row `152px` button walls**.

#### Read-only, trashed & plain-text notes

- **Trashed notes:** No formatting toolbar, no Template button, no Attachment upload zone. Shows `bg-raised` banner (`Restore` + `Delete for good`) above read-only `RichEditor` (`74ch`).
- **Sessions Recap & closed Daily Journal:** Read-only `TemplateText` at `16/26` within `74ch`, no formatting toolbar.
- **Open Daily Journal:** Plain-text `<Textarea>` (`daily_entries` contract) at `16/26` within `74ch`, with `Template` and autosave status above.
- **Screenshot gallery:** `AttachmentGallery` sits below prose at `100%` document inner width, preserving drop, paste, Choose files, lightbox viewer, and Delete confirmation.

---

## 5. S3B — Unified Notebook Navigation specification

S3B is scoped separately under **P6** and builds on top of S3A's document canvas.

### 5.1 Desktop consolidated navigation pane (`≥ 960px`, Approved Recommendation 2)

- **Dimensions:** `312px` fixed width when open (`16px` gutter to document); collapses to `0px` with a compact `Notes` toggle button in the document header so the document claims the full workspace width (`~801px` open / `~1129px` collapsed at `1440px`).
- **Sticky & independent scroll (`F4`):** Sticky at `top: var(--notebook-sticky-top)` with `max-h-[calc(100dvh - var(--notebook-sticky-top) - 1rem)]` and internal scroll for the expanded folder's list.
- **Single-expanded-folder accordion:**
  - Native `<button type="button" aria-expanded={isExpanded} aria-controls={panelId}>` per folder (`36px` desktop, `44px` coarse) with `16px` icon, label (`13/18 500`), tabular count, and chevron.
  - Active folder (containing the open document) keeps a subtle `3px --ct-brass` leading edge even when collapsed so the user always sees where the current note lives.
  - **One folder expanded at a time.** Expanding another folder collapses the previous one **without closing or navigating away from the open document** (local `expandedFolderKey` state initialized from `folderKeyOf(view, data)`).
  - Custom folder actions (`⋯` Rename / Delete) sit as a sibling `<button>` outside the disclosure button (never nested buttons). `Trash` shows `Empty trash` inline when expanded and non-empty.
- **Scoped search within expanded folder:**
  - `38px` (`44px` mobile, `16px` text) search input (`type="search"`, `Search in <Folder>`) searching **the complete loaded folder's titles and previews** (never limited to the initially rendered slice), paired with `role="status" aria-live="polite"` count and cap notices (`· newest 20,000 trades` / `· newest 500 notes`).
  - Clearing the query restores the folder's list and previous scroll position; switching folders clears the query so stale terms never hide notes.
- **Note rows:** Real `<Link href={...} aria-current={isCurrent ? "page" : undefined}>` rows showing Title (`14/20`), right-aligned **Signed R** (`13/18 tabular-nums`, never money — Q49), compact `RatingCell` (`linkUngraded={false}`) or sub-label (`Missed trade`, `Plan · day closed`, `Day closed`, week range), and 1-line preview.
- **Pane header & footer:** Header has `New note` (context-aware target) + `Hide notes navigation`. Footer pins `Add folder` (inline form) and `Templates` `<Link>`.

### 5.2 Mobile & Tablet Notes Sheet (`< 960px`)

- **Default landing:** Below `960px`, opening any note route shows **only the Document Canvas** at full content width (`343px` at `375px` with `16px` gutters). On folder-only routes with no note open, the Notes list renders inline so the screen is never blank.
- **Trigger:** `44×44px` **`Notes` button** (showing current folder name + count) in the Document Header bar.
- **Modal sheet:** `role="dialog" aria-modal="true" aria-label="Notebook navigation"` (`320px` left drawer on `640–959px` tablet; `max-w-[340px]` left drawer on `375px` phone) with backdrop scrim.
- **Mutual exclusion with AppShell drawer:** Opening the Notes sheet closes the AppShell drawer if open; opening the AppShell drawer closes the Notes sheet. Widening past `960px` closes the sheet automatically.
- **Focus & dismiss:** Opening focuses the expanded folder's search input or active note link; background document is `inert` and body scroll locks. `Escape`, backdrop tap, or `Close` (`44×44px`) dismisses and returns focus to the `Notes` trigger. Activating a note `<Link>` dismisses the sheet and moves focus to `#note-title`.

### 5.3 Progressive rendering & large-folder benchmarks (`N-3` — Approved)

- **Mount only the expanded folder's entries** (collapsed folders mount zero note rows).
- **Progressive rendering (`~100` rows initial):**
  - When an expanded folder has `> 100` loaded entries (up to `20,000` trades or `500` notes), render the first `100` entries initially and progressively reveal additional slices (e.g., `+100` via an intersection sentinel and an explicit keyboard-accessible **`Show more notes (X remaining)`** button).
  - **Active note guarantee:** If the currently open note (`aria-current="page"`) falls outside the initial `100`-row slice, automatically expand the initial window to include it (or pin/jump to its slice) so selection and scroll restoration work immediately.
  - **Complete-folder search:** Scoped search filters across **all loaded entries** in the expanded folder (`useDeferredValue` on query), then progressively renders matching rows starting from `100`. *Note: Native browser Find (`Ctrl+F`) only searches mounted DOM nodes; traders should use the scoped folder search input to search unmounted entries.*
- **Benchmarking gate in S3B:** Benchmark against `1,000`-trade and `20,000`-trade fixture folders before considering any virtualization library:
  - Target folder switch: `< 100ms` commit/paint.
  - Target search keystroke responsiveness: `< 50ms` input-to-paint (non-blocking via `useDeferredValue`).
  - Target list scroll: smooth `60fps` (`< 16.7ms` frame time) with zero jank.
  - Introduce virtualization **only** if measured S3B benchmarks exceed these thresholds.

---

## 6. Annotated layout diagrams

### 6.1 Desktop with navigation open (`1440×900`, sidebar `248px` + Notebook pane `312px`)

```text
+------------------------------------------------------------------------------------------------------+
| TopBar (64px, md:static — scrolls away)  [Logo] [Account Selector v] [Session][Streak][Theme][Avatar]|
+----------------+-------------------------------------------------------------------------------------+
| Sidebar (248px)| PageHeader (md:sticky top-0 z-30)  [Icon] Notebook                 [$ % R pips][Eye]|
|                +--------------------------+----------------------------------------------------------+
| [Add trade]    | Notes Pane (312px sticky | Document Canvas (~801px fluid, card-surface)             |
|                |  at --notebook-sticky-top|                                                          |
| Dashboard      | [Notes] [+New] [|<Hide]  | EUR/USD · Mon, 16 Nov 2026                 [★] [⋯]       |
| Today          |--------------------------| Trade note                                               |
| Trades         | ▸ All notes          18  |                                                          |
| Grade      [2] | ▸ Favorites           1  | +-- Unified Trade Summary (~80px, bg-raised) ----------+ |
|▌Notebook       | ▾ Trade Notes        12  | | Long · SLQ                        4/5 ✕ Rule break   | |
| ────────────── | | [Q Search Trade Notes] | | -1.06R  -$1,015.00              ★★★☆☆  [Details ▾]   | |
| Reports        | | 12 notes               | |                                 [View trade details ↗] | |
| Models         | | +--------------------+ | +------------------------------------------------------+ |
| Progress       | | |▌EUR/USD 16 Nov     | |                                                          |
| Weekly review  | | | -1.06R  ✕ 4/5      | | [Template]                                       Saved   |
| ────────────── | | | Sample note...     | |  (40px contextual strip, sticky at --notebook-sticky-top)|
| Backtesting    | | +--------------------+ |                                                          |
| Accounts       | | | USD/CAD 19 Nov     | | Sample note (20/28 H2, max-w 74ch)                       |
|                | | | +1.95R  Not graded | | Lab sample text: your own words about the trade go here, |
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
| TopBar (64px, md:static)  [Logo] [Account Selector v]                [Session][Streak][Theme][Avatar]|
+----------------+-------------------------------------------------------------------------------------+
| Sidebar (248px)| PageHeader (md:sticky top-0 z-30)  [Icon] Notebook                 [$ % R pips][Eye]|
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
| Lots: 2.50        Gross pips: -3.9                                                                   |
| [⚠ This trade changed after it was graded. The grade keeps the R it was graded on...] (if changed)   |
|                                                                                                      |
| (If gradeState === "loaded": RuleSections reused from grade-summary.tsx)                             |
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
| (If gradeState === "unavailable": "Grade unavailable — Saved grade details couldn't be loaded."      |
|  No Grade / Grade again action shown; editor remains usable.)                                        |
+------------------------------------------------------------------------------------------------------+
```

### 6.4 Active editing and contextual formatting state (wide vs narrow desktop)

```text
Wide desktop (≥ 640px toolbar width — all controls visible, zero overflow):
+------------------------------------------------------------------------------------------------------+
| [B][I][U][S][🔗] | [H2][H3][•][1.][“”] | [↶][↷]                      [Template]       Saving…        |
+------------------------------------------------------------------------------------------------------+
| [Link bar — only when 🔗 active: [ https://tradingview.com/...             ] [Apply link] ]           |
+------------------------------------------------------------------------------------------------------+

Narrow desktop / S3A (~520px width) or 200% zoom (secondary controls grouped in More ⋯):
+-------------------------------------------------------------------+
| [B][I][H][•][↶][↷][⋯ More ▾]                [Template]   Saved   |
+-------------------------------------------------------------------+
                                              +--------------------+
                                              | Underline          |
                                              | Strikethrough      |
                                              | Link               |
                                              | Numbered list      |
                                              | Blockquote         |
                                              +--------------------+
```

### 6.5 Tablet layout (`1024×768`, collapsed `68px` AppShell rail + `312px` collapsible Notes pane)

```text
+------------------------------------------------------------------------------------+
| TopBar (64px, md:static)  [Logo] [Account Selector v]      [Session][Streak][T][A] |
+----+-------------------------------------------------------------------------------+
|Rail| PageHeader (md:sticky top-0 z-30)  [Icon] Notebook           [$ % R pips][Eye]|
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

### 6.6 Mobile document (`375×812`, `< 960px` — zero horizontal overflow)

```text
+-----------------------------------+
| TopBar (sticky 56px) [☰][o][Acct] |
+-----------------------------------+
| PageHeader (static — scrolls away)|
| [Icon] Notebook         [View ▾]  |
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
| [B][I][H][•][↶][⋯]                |  <- 44px sticky bar (top: 56px, only while editing;
|                                   |     More ⋯ holds Redo/U/S/Link/1./Quote; NO scroll)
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
|  [Show more notes (if >100)] |////|  <- Keyboard-accessible progressive reveal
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
| **Page title (`Notebook`)** | Inter `26/34` (`type-page-title`) | `600`, `-0.01em` | `PageHeader` `64px` min-height (`md:sticky top-0`) |
| **Document title (`#note-title`)** | Inter `20/28` (`type-section-title`) | `600`, `0` | Editable `<input>` on own notes; `<h2>` on trade/day/recap |
| **Prose body (`.note-prose p, li`)** | Inter `16/26` | `400` | `max-w-[74ch]`, `margin-top: 10px` between blocks |
| **Prose H2 (`.note-prose h1, h2`)** | Inter `20/28` | `600` | `max-w-[74ch]`, `margin-top: 20px` above |
| **Prose H3 (`.note-prose h3`)** | Inter **`17/24`** *(fixes current `14/22` inversion)* | `600` | `max-w-[74ch]`, `margin-top: 16px` above |
| **Prose inline code / blocks** | JetBrains Mono `13/20` | `400` | `--ct-raised` pill / `12px` padded `<pre>` |
| **Summary headline R / Money** | Inter `20/28` (`type-figure tabular-nums`) | `600` | Paired with `14/20 500` secondary figure |
| **Summary secondary units** | JetBrains Mono `14/20` (`tabular-nums`) | `500` | Lots/contracts/shares, pips/ticks/points |
| **Summary band height** | — | — | `≥ 80px` min-height desktop (`p-4`, `gap-3`), grows naturally |
| **Contextual toolbar strip** | Inter `13/18` labels, `16px` icons | `500` | `40px` desktop height (`32×32px` buttons), `44×44px` on `<640px` / coarse pointer; width-aware `More ⋯` menu (no horizontal scroll) |
| **Navigation pane (S3B)** | Inter `13/18` folders, `14/20` note titles | `500` active, `400` idle | `312px` width at `≥ 960px`; `36px` folder rows (`44px` coarse); `16px` gap to canvas |
| **Search input (S3B)** | Inter `14/20` (`16px` on `<640px`) | `400` | `38px × 8px` desktop (`44px × 10px` mobile) |
| **Document canvas padding** | — | — | `24px` horizontal / `20px` vertical desktop (`16px` mobile) |

---

## 9. Interaction and keyboard behaviour

| Context | Keyboard & Pointer Behaviour |
| --- | --- |
| **Folder accordion (S3B)** | Native `<button aria-expanded>` per folder. `Tab`/`Shift+Tab` moves sequentially through folder headers and into the expanded folder's search input, note links, and progressive `Show more` button. `Enter` or `Space` toggles the folder without closing the open document. |
| **Note list (S3B)** | Real `<Link>` rows. `Enter` opens the note (closing the mobile sheet and focusing `#note-title`). Standard open-in-new-tab and Back/Forward history work natively. |
| **Scoped search (S3B)** | Typing filters the full loaded expanded folder (`useDeferredValue`). `Escape` clears a non-empty query (or dismisses the mobile sheet when empty). `role="status" aria-live="polite"` announces the match count. |
| **Collapse / Expand Notes pane** | `Enter`/`Space` toggles the `312px` pane without remounting the editor. Focus moves cleanly to the counterpart toggle button. |
| **Unified Trade Summary** | `Details` / `Hide details` is an independent `<button aria-expanded>`. `View trade details` and `Grade` are independent sibling `<Link>` elements. |
| **Contextual toolbar & `More ⋯` menu (`F5`)** | Focusing TipTap reveals formatting controls inside the `40px` strip. `Shift+Tab` reaches visible controls and the `More ⋯` menu. Arrow keys / `Tab` navigate inside `More ⋯`; activating a format preserves editor selection and returns focus to TipTap; `Escape` closes `More ⋯` and returns focus to the `More` button. `Escape` in the inline link form returns focus to the TipTap caret. |
| **Global shortcuts** | Command palette (`Ctrl/Cmd+K`, `?`) and `G` navigation shortcuts pause inside TipTap, `<input>`, and `<textarea>`. Shortcuts are never printed in the UI (`aria-keyshortcuts` only, listed under `?`). |
| **Mobile Notes sheet (`< 960px`)** | `Notes` button opens modal sheet and focuses search/active item. `Tab` wraps inside; background document is `inert`. `Escape`, backdrop tap, or `Close` returns focus to `Notes`. |

---

## 10. Draft, selection and scroll preservation (Approved Recommendation 4; F2, F8, First-Save)

Draft preservation is a **mandatory release requirement**.

### 10.1 Architectural rule: One mounted editor instance

- `NotebookFrame` (S3B) renders **one** `{children}` document slot in a stable React tree position across all viewport widths (`375px`–`2560px`), pane collapse/expand states, and mobile sheet transitions.
- Never mount a second `RichEditor` or `NoteEditor` for mobile vs desktop, nor branch the parent wrapping `{children}` across `960px`.
- Preserve `key={tradeId}` on `TradeNoteBody`'s `NoteEditor` (`note-panes.tsx:414`) so the first save of an unwritten trade note never remounts TipTap.

### 10.2 Layout interactions vs document navigation (`F8`)

Distinguish clearly between:
1. **Layout interactions that keep the same document mounted** (opening/collapsing the `312px` pane, expanding another folder in the accordion, expanding/collapsing the Trade Summary, resizing across `960px`, opening/dismissing the mobile Notes sheet).
   - **Outcome-based requirement:** Existing safe blur-triggered flushes (`NoteEditor` `onBlur` flushing a pending edit when focus leaves the editor) are **permitted**—do not require the `800ms` debounce timer to stay artificially uninterrupted. What is required: the latest edit is preserved, no edit is dropped, saves retain sequential `rev` ordering, no duplicate note is created, no stale response overwrites newer content, text/selection/undo history remain available when returning to the editor, and save status accurately reflects the current state.
2. **Document navigation that changes the active note** (selecting another note, clicking `View trade details` / `Templates` / sidebar links, browser Back/Forward, or switching header accounts so the current trade is no longer listed).
   - Governed by the mandatory silent-draft-loss prevention contract in §10.3 (`F2`).

### 10.3 Preventing silent draft loss during navigation (`F2` — Mandatory S3 Live dependency, owned by Codex)

**Current implementation gap (must not be described as solved):** In `apps/web/src/components/notebook/use-note-save.ts:114–119`, the unmount cleanup calls `if (pending.current && !stopped.current) void run()` without awaiting the save result or retaining the draft if the request fails after unmount. Similarly, if a save is already `inFlight` when navigation occurs, a subsequent network error or revision conflict is discarded when the component unmounts.

**Mandatory S3 Live acceptance contract (owned by Codex during live promotion; exact implementation mechanism left open to Codex's technical design — e.g., awaiting save completion, retaining pending drafts in an app-level store/coordinator, or guarded recovery — without mandating a new persistence format, DB migration, or specific browser storage):**
- Healthy autosaves remain low-friction (no confirmation modal on normal successful saves).
- Pending or in-flight saves must complete successfully or leave the latest draft recoverable.
- A delayed network failure after navigation begins must **never** silently discard text.
- Revision conflicts and refused saves must preserve the trader's latest text so it remains readable/recoverable.
- Reload or discard actions must not unexpectedly destroy unrecovered text.
- Coverage includes: navigation between notes, relevant in-app links, browser Back/Forward, and applicable account changes.
- Tab closure and page reload retain `beforeunload` protection (acknowledging standard browser limitations).

**Explicit S3 Live acceptance scenarios (`F2`):**
- **A.** Edit a note and select another note within the `800ms` delay → edit is persisted cleanly (or recoverable on failure), never dropped.
- **B.** Navigate to another note while a save is already in flight → in-flight save completes cleanly without losing state.
- **C.** Simulate a failed network save *after* navigation begins → latest unsaved text is never silently discarded; user is notified and draft remains recoverable.
- **D.** Simulate a revision conflict (`40001` / `P0002`) during navigation → latest text is preserved and does not overwrite newer server content.
- **E.** Edit again while a previous save is in flight, then navigate → both the in-flight save and the queued newer edit resolve in sequential `rev` order with zero data loss.
- **F.** Return to the original note after any of A–E → cannot silently lose or overwrite the latest unsaved content.

### 10.4 First-save clarification for unwritten trade notes (`First-Save`)

**Current implementation vs live engineering gap:**
- *Today:* `useNoteSave` generates `idRef.current ??= crypto.randomUUID()` on first save (`use-note-save.ts:68`) and calls `saveNote(id, 0, ...)` (`lib/notebook/actions.ts:48–68`), which returns `{ ok: true, rev: 1 }` (**only `rev`, not `id`**). `useNoteSave` invokes `onSaved?.(res.rev)` (`use-note-save.ts:72`), keeping `idRef.current` internal. Meanwhile `TradeNotePane` (`note-panes.tsx:358`) renders `NoteMenu` (`Favorite` / `More`) only when the initial `note` prop is non-null.
- *Required S3 Live behaviour (owned by Codex; client-side callback/state bridge across `use-note-save.ts`, `note-editor.tsx` and `note-panes.tsx` — **no server action or schema change required**):*
  1. Editor opens without a persisted note row (`id = null`, `rev = 0`).
  2. The first genuine edit schedules the initial save.
  3. The initial save uses **one stable note UUID** (`idRef.current`).
  4. Successful persistence makes both the stable `id` and latest `rev` available to dependent controls (e.g., `onSaved({ id, rev })` or `onCreated`).
  5. `Favorite` and `More`/`Trash` become available **only after successful creation**.
  6. The editor stays mounted using `key={tradeId}` (`TradeNoteBody`).
  7. Text, caret, selection, scroll and undo history survive creation.
  8. Subsequent edits and menu actions share `revRef` and use the latest `rev`.
  9. Failed creation retains the draft and does **not** expose `Favorite` or `More`/`Trash`.
  10. Retrying reuses the same `idRef.current` so **no duplicate note** is created and no stale identity is left behind.

### 10.5 Scenario summary table (layout & persistence)

| # | Scenario | Required outcome | Stage owner |
| --- | --- | --- | --- |
| **1** | Typing and immediately opening navigation or expanding another folder | Same document stays mounted; safe blur flush permitted (`F8`); no edit dropped; selection & undo survive; sequential `rev` preserved. | S3B (lab), S3 Live |
| **2** | Expanding trade or rule details while editing | Local state toggle inside summary; no remount; safe blur flush permitted; undo & text preserved. | S3A (lab), S3 Live |
| **3** | Resizing through `960px` breakpoint | Single mounted `<article>` & TipTap instance; text, selection, undo & document scroll survive. | S3B (lab), S3 Live |
| **4** | Opening and dismissing mobile Notes sheet | Sheet overlays mounted document; dismiss preserves scroll, draft, selection & undo, returning focus to `Notes`. | S3B (lab), S3 Live |
| **5** | Saving an unwritten trade note for the first time | Follows 10-point contract in §10.4; one persisted note per trade; `Favorite`/`More` activate only after success. | S3A (lab sim), **S3 Live (Codex)** |
| **6** | Slow save, failed save, or revision conflict | Queued edits send sequentially on slow save; network failure keeps draft & retries; conflict stops autosave (`stopped = true`) with `text-warn` + `Reload` while text stays selectable/copyable. | S3A (lab sim), **S3 Live (Codex)** |
| **7** | Navigating between notes with unsaved / in-flight / failed changes | Follows mandatory `F2` contract (scenarios A–F in §10.3); zero silent draft loss. | **S3 Live (Codex)** |

---

## 11. State matrix covering all nine Notebook fixture views

Per approved decision **N-2**, `ViewModeSwitch` remains consistently available in `PageHeader` across all Notebook workspace views (`1`–`8`), while `Templates` (`9`) retains its separate layout.

| # | Fixture route (`/lab/app-shell/notebook/<view>`) | S3A Document changes | S3B Navigation behaviour | Special rules preserved |
| --- | --- | --- | --- | --- |
| **1** | `trade` (`16 Nov`, graded Rule break, 2 screenshots) | Unified `~80px` Trade Summary (replaces `Strip` + `GradeSummaryBar`), contextual toolbar (`N-1`, `F4`, `F5`), `74ch` prose, full-width screenshots. | `Trade Notes` expanded (`12`), `16 Nov` active with signed R (`−1.06R`) & `✕ 4/5`. | A+ laurel / crimson ✕, moonlight stars, immutable grade snapshot, `View trade details` lab link. |
| **2** | `trade-empty` (`19 Nov`, ungraded, unwritten) | Unified Trade Summary shows `Not graded` + `Grade` link (lab href), no `Favorite`/`More` until created, `Use a template` primary, placeholder copy. | `Trade Notes` expanded, `19 Nov` active (`+1.95R`, `Not graded`). | First-save contract (§10.4), `key={tradeId}` preservation. |
| **3** | `note` (`Sample: ideas to test` in `Ideas`) | Editable `#note-title` input, folder meta (`Ideas`), Favorite + More (Move / Trash), contextual toolbar, `74ch` prose, full-width screenshots. `ViewModeSwitch` kept in `PageHeader` (`N-2`). | Custom folder `Ideas` expanded (`1`), sibling custom folder `⋯` menu (`Rename`/`Delete`). | Stable header across folder switches (`N-2`); Privacy protects trade previews in `All notes`/`Favorites`. |
| **4** | `session` (`SLQ London · Mar 2026` in `Backtesting`) | Editable title, `Backtesting · SLQ · 2–20 Mar 2026` meta, `Open the session` link (`/lab/app-shell/backtest/mar`), no Move action, contextual toolbar. `ViewModeSwitch` kept (`N-2`). | `Backtesting` expanded (`1`). | Backtest data strictly separated from live `Trade Notes`. |
| **5** | `trash` (`Sample: an old draft`) | Read-only trash banner (`Restore`, `Delete for good`), read-only `RichEditor` at `74ch`, no formatting toolbar, no upload zone. `ViewModeSwitch` kept (`N-2`). | `Trash` expanded (`1`) with `Empty trash` button. | Delete confirmation dialog preserved. |
| **6** | `day` (`Thu, 19 Nov 2026` in `Daily Journal`) | Compact `~80px` Day Summary (`+1.95R`, `1` trade, `1 / 0 / 0`, `View in Trades`), plain-text `Plan` textarea at `16/26` within `74ch`, `Template` + autosave status, full-width screenshots. | `Daily Journal` expanded (`12`), signed day R per row. | Plain-text `daily_entries` contract, `plan first saved 07:12`, all active live accounts scope (Q152). |
| **7** | `recap` (`Wed, 18 Nov 2026` in `Sessions Recap`) | Compact `~80px` Day Summary (`−1.06R`), read-only `Session review` at `16/26` within `74ch`, `Open the day journal` link, `One thing for tomorrow`, `Mood / Sleep / Confidence` rows. | `Sessions Recap` expanded (`11`), `Day closed` sub-label. | Read-only Close review; links stay in `/lab/*` in preview. |
| **8** | `weekly` (`Weekly reviews` folder) | Quiet folder-selected empty state explaining weekly reviews open on their review page. `ViewModeSwitch` kept (`N-2`). | `Weekly reviews` expanded (`2`), items link to `/lab/review/<week>` (live `/review/<week>`). | No notes copied; reads `weekly_reviews` directly. |
| **9** | `templates` (`Templates` manager) | Regression coverage only (existing 3-section layout, no `ViewModeSwitch` per `N-2`), add `← Notebook` return link preserving `?design=premium` in lab. | Single-column page (no 312px Notes pane). | London/NY FX offers, custom templates, folder defaults unchanged. |

---

## 12. Accessibility requirements

- **Contrast:** ≥ 4.5:1 for all text (including muted previews, save status, signed R in standard and colour-blind modes) and ≥ 3:1 for icons, focus rings, input borders (`--ct-control-border`), and active indicators in **both Midnight and Marble**.
- **Landmarks & headings:** One `<h1>` (`Notebook`), `<nav aria-label="Notebook folders">`, `<article aria-labelledby="note-title">`, and explicit `aria-label` on every TipTap textbox (`"Trade note"`, `"Note"`, `"Note (in the trash, read only)"`) and `DayPane` `<Textarea aria-label="Plan">`.
- **No nested interactive controls:** Disclosure buttons (`Details`, folder headers) never wrap links (`View trade details`, `Grade`) or action buttons (`Folder actions`).
- **Live announcements:** `role="status" aria-live="polite"` on scoped search count and save status; `role="alert"` on mutation errors.
- **Touch targets:** Minimum `44×44px` interactive hit targets on `< 640px` and `@media (pointer: coarse)` for all visible toolbar buttons, `More ⋯`, `Notes` trigger, sheet `Close`, folder rows, `Details`, `View trade details`, `Favorite`, and `More`.
- **Zoom & reflow:** Clean reflow at **200% zoom** and `375×812` with `scrollWidth <= clientWidth` across all nine routes and zero nested horizontal scrolling (`F5`), including dynamic sticky header clearance (`F4`).
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` disables toolbar fade, chevron rotation, and sheet transitions.
- **Privacy mode accessibility:** Masked currency/size values (`•••`) must also mask any `aria-label`, `title`, or tooltip text so screen readers never leak hidden cash or position size.

---

## 13. Empty, loading, error and privacy states

- **Empty states:**
  - *Empty folder:* Calm 1-line message (`No notes in <Folder>`, `The trash is empty.`, `No weekly reviews yet. A week can be reviewed from its Friday.`) with one action (`New note`) where applicable.
  - *Search with 0 matches:* `No notes match “<query>”.` + `Clear search` button.
  - *Unwritten trade note:* Placeholder copy + primary `Use a template` button.
  - *Unlisted trade (live `notebook-page.tsx:82`):* Logged for Codex to replace stale *"older than your newest 500 trades"* with the current `20,000` limit (or omit the number) during S3 Live.
- **Loading states (D10):**
  - Align `NotebookSkeleton` in `notebook-page.tsx` at live promotion to match the S3B **2-column geometry** (`312px` pane skeleton + fluid document skeleton with `80px` summary skeleton and prose lines) at `≥ 960px`, and **single-column document skeleton** below `960px`, using `--ct-skeleton` (≥ 3:1 on Marble white).
- **Error states:**
  - Inline `role="alert" className="type-label text-warn"` for folder create/rename/delete, favorite/trash, and attachment errors.
  - **Grade load failure (`F1`):** Displays neutral **`Grade unavailable`**, suppresses `Grade` / `Grade again` actions so a previously graded trade is never misrepresented as ungraded, and leaves the TipTap editor fully usable.
  - Save failures keep the draft in memory; stopped conflicts display `Reload` without destroying selectable text.
- **Privacy mode:**
  - Masks money (`Net`) and position size (`Lots`/`Contracts`/`Shares`) with `•••` in the Trade Summary, expanded details, and accessible labels.
  - **Signed R**, **pips/ticks/points**, **Rules kept**, **Execution stars**, and **note text** remain visible (Q49).

---

## 14. Technical dependencies and shared-component risks (`F6`, `F7`)

1. **Complete fixture navigation isolation (`F7` — declarative AND programmatic):**
   - Today, `live-notebook.tsx` and `note-panes.tsx` hardcode signed-in paths in both `<Link>` elements and programmatic `router.push()` / `router.refresh()` calls (`live-notebook.tsx:163,223,345,385`, `note-panes.tsx:142,226,261,365,410,449,453,532,595`).
   - *Design contract:* Introduce a typed `NotebookNavigation` / `hrefFor` + optional `onNavigate` resolver prop (defaulting to live `/notebook/...`, `/trades/...`, `/grade/...`, `/models/...`, `/review/...`, `/backtest/...`, `/today` routes so live URLs and deep links are 100% unchanged).
   - *Complete action coverage required in lab previews (preserving `?design=premium` and never routing fabricated fixture IDs to signed-in routes):*
     - **S3A scope (document-level links & actions):** `View trade details` → `/lab/app-shell/trade/<slug>?design=premium`; `Grade` / `Grade again` → `/lab/grade?design=premium`; `View model` → `/lab/models/<slug>?design=premium`; `View in Trades` → `/lab/app-shell/trades/day?design=premium`; `Open Today` → `/lab/app-shell/day?design=premium`; `Open the day journal` → `/lab/app-shell/notebook/day?design=premium`; `Open the session recap` → `/lab/app-shell/notebook/recap?design=premium`; `Open the session` → `/lab/app-shell/backtest/mar?design=premium`; `Move to trash`, `Restore`, and `Delete for good` → simulated in-lab feedback/state staying inside `/lab/app-shell/notebook/*?design=premium` (never calling `router.push("/notebook/folder/trash")`).
     - **S3B scope (navigation-level links & programmatic actions):** Folder selection, Note selection, `Templates` and `← Notebook` return → mapped `/lab/app-shell/notebook/<view>?design=premium` routes; Weekly reviews → `/lab/review/<week>?design=premium`; `New note`, `Add folder`, `Rename folder`, `Delete folder`, `Move note`, and `Empty trash` → safe, explicit simulated fixture behaviour (updating local fixture preview state or displaying an explicit lab simulation notice) without pushing fabricated UUIDs into signed-in `/notebook/...` routes or triggering real writes.
2. **Preview gating (`useLabPremiumPreview()`):**
   - `usePremiumDesign()` is also `true` on signed-in pages. Gate S3A and S3B strictly at the fixture boundary using **`useLabPremiumPreview()`** (`components/shell/use-premium-design.ts`) with explicit **default-off** options passed into Notebook components.
3. **Shared `TradeNoteBody` on `/trades/[id]`:**
   - Used by `app/(app)/trades/[id]/page.tsx` and `app/lab/app-shell/trade/[day]/lab-live-trade.tsx`. Keep default props unchanged so Trade detail Notes tab stays identical during S3A/S3B previews.
4. **Shared `RuleSections` in `grade-summary.tsx` (`F6`):**
   - `RuleSections` is currently module-private in `apps/web/src/components/trade/grade-summary.tsx`. S3A may make a minimal, narrowly scoped export of `RuleSections` (and required presentation helpers/types) while keeping `GradeSummaryBar` and `GradeSummaryCard` public interfaces and `/trades/[id]` rendering intact. Ownership: Antigravity during S3A (one writer at a time; check open PRs); Codex reviews. Any broader refactor requires separate technical review first.
5. **Stale `500 trades` empty-state copy:**
   - `apps/web/src/app/(app)/notebook/notebook-page.tsx:82` still cites *"500 trades"* while `loadTrades` (`lib/trades/data.ts:116`) permits `20,000`. Codex updates this during S3 Live.
6. **Dedicated Playwright coverage & authenticated verification:**
   - Add `apps/web/e2e/lab-premium-notebook.spec.ts` for `/lab/app-shell/notebook/*?design=premium` (keeping legacy `e2e/lab-notebook.spec.ts` green).
   - Lab previews simulate slow saves, network errors, revision conflicts, and `Grade unavailable` states; Codex verifies real persistence across reload, `F2` navigation draft safety, §10.4 first-save creation, Supabase Storage uploads, RLS isolation, and multi-account switching locally with an authenticated test user during S3 Live.

---

## 15. Proposed implementation files by stage

| Stage | Owner | Permitted files (under `apps/web/src/` and `apps/web/e2e/`) | Explicitly untouched |
| --- | --- | --- | --- |
| **S3A** (Document & Trade Summary preview) | Antigravity | `app/lab/app-shell/notebook/[view]/lab-notebook.tsx`, `lab/app-shell-notebook.ts`, `lab/routes.ts`, `components/notebook/{note-panes,note-editor,rich-editor}.tsx` (default-off options + S3A link/action isolation), new `components/notebook/trade-summary.tsx`, narrow presentation export in `components/trade/grade-summary.tsx` (`F6`, no public interface change), `e2e/lab-premium-notebook.spec.ts`, scoped `design/screens/` captures | `notebook-page.tsx`, `lib/notebook/*`, `use-note-save.ts`, `globals.css` defaults, `trades/[id]`, SQL, `00-handoff.md` |
| **S3B** (Unified Navigation preview) | Antigravity | `app/lab/app-shell/notebook/[view]/lab-notebook.tsx`, `lab/app-shell-notebook.ts`, `lab/routes.ts`, `components/notebook/live-notebook.tsx` (default-off unified nav + full `hrefFor` / programmatic navigation isolation), new `components/notebook/notebook-nav.tsx` (312px pane + `<960px` sheet + progressive rendering), `e2e/lab-premium-notebook.spec.ts`, scoped `design/screens/` captures | Same live/backend/SQL exclusions as S3A |
| **S3 Live** (Combined promotion) | Codex | `app/(app)/notebook/notebook-page.tsx` (opt-in flags, aligned `NotebookSkeleton`, explicit `gradeState` load-failure plumbing `F1`, fix stale `500 trades` copy), `components/notebook/{use-note-save,note-editor,note-panes}.tsx` (mandatory `F2` silent-draft-loss prevention + §10.4 first-save identity bridge), `app/globals.css` (promote `.note-prose h3` `17/24` if not scoped in S3A), `docs/00-handoff.md`, signed-in e2e & local authenticated QA | No DB migration or server-action schema change expected; `packages/core/**` and `supabase/**` untouched |

---

## 16. Acceptance criteria and verification matrix

### Viewport, theme & accessibility matrix (S3A, S3B, and S3 Live)

| Dimension | Required coverage |
| --- | --- |
| **Viewports** | `375×812` (phone), `959px` & `960px` (sheet/pane boundary), `1024×768` (tablet), `1440×900` (laptop), `1920×1080` (desktop), `2560×1440` (ultrawide) |
| **Themes & modes** | Midnight + Marble; `?design=premium` ON vs OFF isolation; Colour-blind P&L mode; Privacy mode; `prefers-reduced-motion: reduce`; `200%` browser zoom |
| **Accessibility & layout** | Zero `axe` WCAG 2.1 AA violations; `scrollWidth <= clientWidth` (no page or nested horizontal overflow, including mobile toolbar `F5`); visible focus rings; `44×44px` coarse-pointer targets; keyboard navigation & `Escape` focus return; zero sticky-header overlap (`F4`) |

### Functional, data & persistence verification checklist

- [ ] **All 9 fixture views:** `trade`, `trade-empty`, `note`, `session`, `trash`, `day`, `recap`, `weekly`, `templates` render cleanly with zero console errors and consistent `ViewModeSwitch` on views 1–8 (`N-2`).
- [ ] **Grade & result state coverage (`F1`, `F3`):** Loaded & graded (A+ laurel, crimson rule break, optional moonlight stars), loaded & confirmed ungraded (`Not graded` + `Grade`), **previously graded trade whose grade details fail to load** (`Grade unavailable`, no `Grade` action, editor usable), missed trade (`Not taken`, no `No R` / `0R` / cash / `Grade`), executed trade with missing R (`No R`, neutral cash), breakeven (`±0.1R`), sample trade, archived account (grade readable if saved, grading blocked), discretionary trade (with and without model), instrument-specific units (`lots/pips`, `contracts/ticks`, `shares/points`).
- [ ] **Toolbar & sticky header (`F4`, `F5`, `N-1`):** Idle `40px` strip swaps to editing controls with zero vertical jump; `More ⋯` menu groups secondary tools cleanly with zero horizontal scroll at `375px`, `959px`, `960px`, `1024px`, narrow S3A desktop, and `200%` zoom; sticky toolbar clears `TopBar` (`<768px`) and dynamic `PageHeader` (`≥768px`) without obscuring caret or headings.
- [ ] **Fixture navigation isolation (`F7`):** Every declarative `<Link>` and programmatic `router.push()` action stays within `/lab/*` and preserves `?design=premium`; zero fabricated fixture IDs hit signed-in routes.
- [ ] **Large-folder progressive rendering (`N-3`, S3B):** Benchmark at `1,000` and `20,000` trades (`<100ms` folder switch, `<50ms` search keystroke, `<16.7ms` scroll frame); active note outside initial `100` rows remains accessible; keyboard `Show more` works; search covers entire loaded folder.
- [ ] **Draft preservation & layout changes (`F8`):** Typing + selecting + expanding summary / toggling nav / resizing across `960px` / opening & dismissing mobile sheet preserves text, selection, undo history, and sequential `rev` ordering (safe blur flush permitted).
- [ ] **Mandatory S3 Live draft safety (`F2`, Codex):** Explicit verification of scenarios **A–F** (§10.3: navigate within `800ms`, navigate while in flight, network failure after navigation begins, revision conflict during navigation, edit during flight then navigate, return to original note without silent loss/overwrite).
- [ ] **Mandatory S3 Live first-save contract (§10.4, Codex):** First-save success, network failure + retry (no duplicate note), conflict/refusal, immediate `Favorite` after creation, additional edit while creation is in flight, navigation during first save, and exactly one persisted note per trade.
- [ ] **Regression protection:** Switch-off Notebook, `/trades/[id]` Notes tab (`TradeNoteBody`) & Strategy tab (`GradeSummaryCard` / `GradeSummaryBar`, `F6`), `e2e/lab-notebook.spec.ts`, `e2e/mobile.spec.ts`, and shell/header specs pass unchanged.

---

## 17. Deferred S3C and S3D scope (not part of S3A, S3B, or S3 Live)

Per **Approved Recommendation 5** and **P6**, the following remain **separately scoped future proposals** and must **not** delay S3 live promotion or **S4 (Settings → Risk)**:

- **S3C — Focus mode:** A dedicated toggle temporarily hiding both the AppShell sidebar and the `312px` Notebook navigation pane while preserving the mounted document, selection, and scroll, restoring prior layout preferences on exit without overwriting `chartemis.sidebar.collapsed`.
- **S3D — Reusable journal sections:** Optional, user-controlled template-based sections (`Context`, `Setup`, `Execution`, `Mistakes`, `Screenshots`, `Reflection`) built on existing plain-text templates and `H2` headings—never mandatory and never hard-coding trading rules.
- **Also explicitly deferred:** Editable TipTap tables, screenshot captions, callout blocks, inline image storage inside `notes.body`, cross-folder search, new persistence formats, and any database migrations or RLS changes.

---

## 18. Approved design decisions (Ikram, 20 Dec 2026)

All previously open design trade-offs are now **decided and approved**. No open design questions remain for S3A or S3B.

| # | Decision | Approved direction |
| --- | --- | --- |
| **N-1** | **Contextual toolbar** | **Approved — Option A (with F4 & F5 responsive adjustments):** Stable `40px` desktop strip showing `Template` + save status when idle and revealing formatting controls on focus (zero vertical jump), dynamic sticky header clearance (`F4`), and width-aware `More ⋯` grouping with `44×44px` coarse-pointer targets and zero horizontal overflow (`F5`). |
| **N-2** | **Unit & Privacy controls in `PageHeader`** | **Approved — Option A:** Keep `ViewModeSwitch` consistently available across all Notebook workspace views (`trade`, `trade-empty`, `note`, `session`, `trash`, `day`, `recap`, `weekly`) so the header never shifts when switching folders, while preserving the privacy contract. `Templates` retains its existing separate layout without `ViewModeSwitch`. |
| **N-3** | **Large-folder rendering** | **Approved — Option A (benchmarked in S3B):** Progressive rendering starting at `~100` rows for large folders, full-folder scoped search, active-note accessibility guarantee, keyboard-accessible `Show more`, and `1,000` / `20,000`-trade benchmarks before considering virtualization. |

---

## 19. Recommended implementation order

No database migration is expected for S3A, S3B, or S3 Live.

1. **S3A fixture-only preview PR** — Antigravity (`gemini/premium-notebook-doc`)
2. **Independent technical review** — Codex
3. **Visual approval** — Ikram
4. **S3B fixture-only preview PR** — Antigravity (`gemini/premium-notebook-nav`)
5. **Independent technical review** — Codex
6. **Visual approval** — Ikram
7. **Combined S3A + S3B live promotion PR** — Codex (`codex/premium-notebook-live`, including `F1` explicit `gradeState` plumbing, `F2` silent-draft-loss prevention, §10.4 first-save identity bridge, `NotebookSkeleton` alignment, stale `500 trades` copy fix, and authenticated persistence QA)
8. **Independent browser QA & visual review** — Antigravity
9. **Merge decision** — Ikram

---

## 20. Handoff note

*(For Codex to reconcile into `docs/00-handoff.md` after this proposal PR merges; `docs/00-handoff.md` was not edited here.)*

- **Proposed & revised:** `docs/design/premium-notebook-proposal.md` (PR #235) specifies S3A (Document & Trade Summary) and S3B (Unified `312px` Navigation + `<960px` Notes Sheet), revised after Codex's technical review to resolve `F1`–`F8` and the first-save contract.
- **Decisions recorded (Ikram, 20 Dec 2026):** `N-1` (Option A contextual toolbar with `F4`/`F5`), `N-2` (Option A consistent `ViewModeSwitch` across Notebook workspace views), and `N-3` (Option A progressive `~100`-row rendering benchmarked at `1,000` and `20,000` trades) are all approved. No open design questions remain.
- **Mandatory S3 Live dependencies (Codex):** Explicit `gradeState` failure plumbing (`F1`), zero silent draft loss across navigation (`F2`, scenarios A–F), first-save `id`/`rev` client bridge (§10.4), `NotebookSkeleton` alignment, stale `500 trades` copy fix, and authenticated persistence QA.
- **Deferred:** S3C (Focus mode) and S3D (Reusable sections) remain separately scoped and do not delay S3 Live or S4 (Settings → Risk).
- **Next:** Codex independent re-review of PR #235 → Ikram approval → Antigravity begins S3A fixture preview.
