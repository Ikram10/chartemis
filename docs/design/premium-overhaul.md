# Premium overhaul and the moved-stop R fix: plan

> **Workflow update, 20 Dec 2026.** Follow [AGENTS.md §1](../../AGENTS.md#1-who-does-what) for current owners, reviewers, branches and ports. Earlier assignments below are historical. Product decisions and approval gates are unchanged.

> The [decisions record](premium-overhaul-decisions.md) takes precedence throughout this plan. Marble uses ink for primary actions and moonlight for focus. The brass alternative in section A is for Variant C comparison only.

## Benchmark revision · 17 December 2026

**Proposal for Ikram.** This section controls visual implementation wherever the original plan below differs, including §§3–7 and old PR ownership. The original text from Claude’s 464d9fc1 is retained for decision history. Keep §7’s corrected Wave 1 sequence. D1 uses selective edges, D2 and D8 use the scale below, D6 keeps the queue, D10 keeps the 300ms delay. D3 explicit Save remains a separate behaviour decision. Keep existing autosave until approved. D4, D5, D7 and D9 remain proposals. Preserve grey figures under ten trades with counts pending a rule change.

FTMO informs field boundaries, objective status and tabs. Alpha Capital informs account identity and dark navigation. TradeZella informs journal density, writing and analytics. These are Chartemis CSS targets derived from desktop comparisons, independent of screenshot zoom. TradeZella’s dark dashboard was mostly empty. Validate both themes with populated fixtures. Use original assets only.

### A. Theme contract

Mirror approved values in `docs/design/tokens.json`, `docs/master-plan.md` §3 and `apps/web/src/app/globals.css`. Components consume semantic tokens only. Ratios below use sRGB relative luminance against background / surface / raised respectively, except primary ink against primary fill.

| Token | Midnight | Marble | Midnight contrast | Marble contrast |
|---|---|---|---|---|
| `--ct-background` | #0A0F1A | #F2F4F7 | decorative / base | — |
| `--ct-surface` | #131B2A | #FFFFFF | decorative / base | — |
| `--ct-raised` | #1B2537 | #F8FAFC | decorative / base | — |
| `--ct-hairline` | #253044 | #E1E6ED | decorative / base | — |
| `--ct-border` | #334158 | #CCD4DF | decorative / base | — |
| `--ct-control-border` | #75849B | #818B9B | 5.05 / 4.54 / 4.05 | 3.12 / 3.44 / 3.29 |
| `--ct-foreground` | #F1F5FA | #142033 | 17.50 / 15.75 / 14.04 | 14.84 / 16.35 / 15.63 |
| `--ct-muted` | #A4B0C3 | #59677B | 8.74 / 7.86 / 7.01 | 5.22 / 5.75 / 5.50 |
| `--ct-primary` | #DDBB76 | #89631F | 10.44 / 9.40 / 8.38 | 4.93 / 5.43 / 5.19 |
| `--ct-primary-foreground` | #0A0F1A | #FFFFFF | 10.44 | 5.43 |
| `--ct-brass` | #DDBB76 | #89631F | 10.44 / 9.40 / 8.38 | 4.93 / 5.43 / 5.19 |
| `--ct-ring` | #DDBB76 | #89631F | 10.44 / 9.40 / 8.38 | 4.93 / 5.43 / 5.19 |
| `--ct-laurel` | #47C99A | #087653 | 9.20 / 8.28 / 7.38 | 5.11 / 5.64 / 5.39 |
| `--ct-terracotta` | #F17F75 | #B33E37 | 7.33 / 6.60 / 5.88 | 5.21 / 5.74 / 5.48 |
| `--ct-crimson` | #F28AB3 | #A52050 | 8.27 / 7.44 / 6.63 | 6.52 / 7.19 / 6.87 |
| `--ct-ochre` | #E9A23B | #945700 | 8.85 / 7.96 / 7.10 | 5.26 / 5.80 / 5.54 |
| `--ct-moonlight` | #97B8FF | #365EB5 | 9.68 / 8.72 / 7.77 | 5.56 / 6.13 / 5.86 |

Match gradient end to background. Reserve brass for cumulative R and active edge, primary for actions, active states and achievements. Use foreground warning text beside an ochre icon. Use laurel and terracotta for signed results, crimson for rule breaks, moonlight for execution stars and discipline. Retain colour-blind overrides and A+ artwork. Require signs or labels alongside colour. Check rendered composites at 4.5 for regular text and 3 for essential graphics and focus.

| Treatment | Midnight | Marble |
|---|---|---|
| Card shadow | 0 2px 6px black 18%, inset top 1px white 4% | 0 2px 6px foreground 6% |
| Popover and dialog shadow | 0 12px 32px black 45% | 0 12px 32px foreground 16% |
| Active navigation | primary 12% over surface | primary 9% over surface |
| Row hover / selected | moonlight 6% / 12% over surface | moonlight 5% / 9% over surface |
| Calendar gain or loss | signed colour 14% over surface | signed colour 8% over surface |
| Input / menu | background / raised | surface / surface |

Use 12px card corners, 20px padding, 16px nested spacing. Apply a 1px hairline to adjacent analytical panels where depth alone loses the edge. Avoid nested frames. Use border for separators, control-border for necessary input outlines. Use foreground ink on tinted states, 3px leading edge on active navigation, checkmark on selected options. Focus-visible uses 2px ring with 2px surface gap. Hover transitions 150ms, pressed fill 8% foreground mix, disabled controls 55% opacity with reason available. Remove motion under reduced motion. Preserve layout with shaped skeletons and reserve loader for full navigation.

### B. Sizing for both themes

Inter with tabular numeric data, Cinzel only in the wordmark. Values are size/line-height in CSS px and weight. Allow wrapping and height growth at zoom.

| Role | Size and weight |
|---|---|
| Page and document title | 26/34 600 |
| Hero / KPI / supporting figure | 40/48 600 · 30/36 600 · 20/28 600 |
| Card and week heading | 16/24 600 |
| Navigation, buttons, tabs and field labels | 14/20 500 |
| Body, field values and table data | 14/20 400 |
| Metadata and table headings | 13/18 400 and 500 respectively |
| Chart ticks | 12/16 400 |
| Notebook body / sections | 16/26 400 · 20/28 600 |

| Control | Height × radius | Horizontal inset |
|---|---|---|
| Text, numeric, search and select | 38 × 8 | 12 |
| Primary / secondary action | 40 / 36 × 8 | 16 / 12 |
| Toolbar / segmented switch | 34 / 36 × 8 | 10, 13px toolbar text, 14px switch |
| Grade option | 32 × 7 | 10, 13px text |
| Content tab | 44 × 0 | 12, active 2px primary underline |
| Touch inputs | 44 × 10 | 12, 16px text |

Give local switches a raised selected segment. Reserve 28px for noninteractive badges. On coarse pointers use 44px targets. Put labels 6px above fields, 16px between fields and 24px between sections. Give textareas a 112px minimum.

### C. Shared shell and responsive layout

- Replace the 240/60 sidebar with 248 expanded or 68 collapsed. Rows grow from 36 to 44, icons from 16 to 18, Add trade from 28 to 40. Use 12px side insets. Group Dashboard, Today, Trades, Grade with pending count, Notebook, then Reports, Models, Progress, Weekly review, then Backtesting and Trading accounts. Use dividers and anchor Settings and profile at the foot. One navigation rail.
- Increase header from 56 to 64. Put the live account picker with account name, size, stage and selected check alongside search, market session, streak and theme. Profile opens the same menu from the sidebar footer. Keep account scope visible when browsing Backtesting through a separate session label and hide live controls there. Global search requires a separate feature ticket. Avoid empty controls.
- Page row 64 minimum with title left and date, filters, views and unit switch right. Remove duplicate account pickers. Centre analytical content at max 2000 with 24 gutters and 20 gaps. Settings max 1040, simple forms 760. Use available content width for grids.
- Below 1280 viewport default to rail. Below 960 use drawer and 16 gutters. At 375×812 use a 56 header, 320 drawer with focus return, 343 content, stacked cards, 12 gaps, wrap filters into a sheet and replace wide tables with labelled records. Keep account, range and selected units discoverable. No horizontal page or table scrolling.

### D. Screen specifications in Midnight and Marble

1. **Dashboard** (`/lab/app-shell/with-trades`). Combine daily risk remaining in R and cash, next event and Grade count in one 64px Today strip. Move secondary context to expanded Today. Never infer safe headroom from a green check. Show unavailable limits explicitly. Keep account stage in the picker and challenge details in the account card. No additional persistent strip. Use five equal KPI cards at content width ≥1080, 144px minimum height at 1440 instead of ~190, 18 padding and 16 gaps. Show Net R with cash, percent and count, win rate with W/BE/L split, profit factor with gross win/loss bars replacing scales, expectancy with count and average win/loss split. Below 1080 use two columns with Net R spanning both, one column below 560. Keep the signed result dominant.
2. **Dashboard grid**. At 1080–1599 content width use cumulative R and Scores 2:1, then Daily R, Progress and Recent trades in thirds, then Calendar and Drawdown 2:1. At ≥1600 use four tracks, cumulative spanning two, Scores and Calendar one each. Follow with Daily R, Progress, Recent trades and Drawdown. Keep Balance and account details below. Stack below 760, two tracks between 760 and 1079 with major charts spanning both. Keep the brass 2px arrow curve, 8% area tint, explicit zero, 5–7 ticks even at 160R and signed daily bars. Preserve Progress and actionable discipline breakdowns.
3. **Trades** (`/lab/app-shell/trades/{day,week,table}`). Retain weekly chart, discipline, expandable records and 280px calendar rail. Use 36px Day/Week/Table switch, 92px day tiles with 14px values and 2px selected date outline. Use 36px raised table header with hairline base, 44px rows and right-aligned two-decimal R. Separate Rules kept fractions and Execution stars with matching sort keys. Preserve missing R as a dash. At 375 use stacked day summaries and records with expandable details. Keep trade detail’s 40px result band and distinct planned risk, money and grade. Grade queue uses sidebar row sizing and a single visible save action.
4. **Notebook** (`/lab/app-shell/notebook/trade`). Merge folders and notes into one collapsible 312px searchable tree with counts, date and signed result. Give the editor remaining width and a focus mode hiding both navigation areas. Use an 80px expandable trade summary with model, direction, R, cash, grade and trade link. Show rule details on expansion and toolbar during editing. Limit prose to 74ch, allow tables and screenshots full editor width with wrapped cells. Below 960 open the tree as a sheet. Preserve drafts, selection and scroll when switching modes. Preview optional reusable sections for context, setup, execution, mistakes, screenshots and reflection. Ticket captions, callouts and table editing separately where unsupported.
5. **Reports** (`/lab/app-shell/reports/overview`). Give Performance, Overview, Edge, Discipline, Compare and Calendar 44px tabs. Keep every specialist report, recap, saved link and export reachable via grouped menus. Retain the statistical Overview. Prototype Performance separately with two equal 340px-high panels above Summary, Trades, Trading days, Discipline and Rules vs results. Start with cumulative R and average R by session. Allow metric selection and Day/Week/Month for time series only. Offer discipline over the same dates with explicit units and sample counts. Use 16px headings, 12px axes and raised tooltip with date, value and count. Stack panels below 1000 content width and use a section picker on phones.
6. **Progress** (`/lab/progress`). Above 1080 content width use 20/30/50 proportions after gaps, equal-height 320px minimum panels for streak, period score and decided checks stacked together, today’s checklist, then historical heat map. Below this breakpoint put history full width after summary and checklist. Stack on phones. Distinguish completed, partial, missed, inapplicable and future with solid moonlight, half fill, cross, hollow and blank cells plus accessible labels. Keep open checks distinct. Follow with Rule, Condition, Streak, Compliance and Trend, preserving sample counts.
7. **Settings** (`/lab/settings/risk`, Sessions, News, Instruments). Align labels left and 128px numeric fields with unit suffix and adjacent switches right in 60px minimum rows. Retain 320px In money panel alongside Risk, below form under 960. Keep existing rules and scope. Pair session start/end fields, stack at 375. Place persistence feedback consistently above form with Saving, Saved and Save failed plus Retry. If D3 approved, add dirty state, 40px Save and leave guard in a dedicated change.
8. **Other routes**. Apply B and C to Today events, Add trade, Import, Accounts, Models, Weekly review and Backtesting. Use 44px event and import rows, 38px form fields and 44px local content tabs. Show remaining account limits with units and status. Keep backtest Stats and Compare session-scoped. Empty states get a 16px heading, one relevant action when available and no fabricated gauges. Keep warnings readable in both themes.

### E. Joint implementation and acceptance

Claude Code Opus 5.5 coordinates architecture, correctness PRs 1/2/2b/2c and subsequent live wiring. Codex independently reviews Claude changes and owns approved fixture UI tickets. Claude reviews Codex changes, with Neon for visual review per AGENTS.md. Record one owner per shared file and use separate branches and ports 3003/3002. Ikram decides preview approval, merges and deployments.

1. Reconcile §7 with current main and open work. Track correctness separately. Never silently change stop provenance, grade snapshots, R coverage, ±0.1R breakeven or live/backtest boundaries.
2. Split original PRs 3–5 into token/surface, typography/control, shell and chart changes. Use lab-scoped previews before global rollout. Compare current, original compact proposal and revised Dashboard at 1440 before choosing density.
3. Deliver five fixture previews in order, Dashboard, Trades Week, Notebook, Risk and Reports Performance. Use separate reviews for each. Then Progress, Today, remaining Settings, Grade, trade detail and remaining routes. Split feature additions from visual changes. Keep original PR 11 copy and PR 12 parity checks, applying them incrementally.
4. Capture each changed route at 1440×900, 1920×1080, 2560×1440 and 375×812 in both themes. Compare populated, empty, low sample, negative, outlier and missing R where applicable. Check keyboard order, Enter on Undo and Discard, hover, selected, disabled, loading, retry, account menu, dialog, select, popover, mobile drawer, 200% zoom and reduced motion. Verify scrollWidth ≤ clientWidth, no clipped controls, accessible chart values and visible focus. Use fixtures only in review artifacts.
5. Each implementation PR lists owner, files, screenshots, tests, unresolved behaviour and live dependencies. Run repository checks per AGENTS.md. After Ikram approves preview, Claude wires live separately and Codex checks parity. Keep production data private.

---

## Original proposal and audit history



16 Dec 2026 · Claude Code (principal architect) · **Status: proposal, awaiting Ikram's approval. No code has changed.**

Ikram's brief (16 Dec 2026): bring Chartemis up to the polish, clarity and authority of FTMO, Alpha Capital and the flagship journals, and fix R when an imported trade's stop was moved. FTMO, Alpha Capital and TradeZella are benchmarks for density and hierarchy only: no logos, icons, illustrations, copy or brand colours are copied (CLAUDE.md non-negotiable 5).

How this was checked: `main` at `e74ae3f`, `next dev` on port 3003, every screen below opened in Midnight and Marble at 1440×900 (fixture month, `/lab/app-shell/*` twins, which render the same components as the signed-in pages), plus computed-style probes for control heights and hover colours. Then a **live click-through on production** (`chartemis-xi.vercel.app`, Ikram's signed-in Chrome, Marble, 16 Dec 12:22): Dashboard, Trades, a trade page, Today and Settings → Sessions, on his real 47 trades (100k Alpha Pro 10%).

---

## 1. What the click-through found

### 1.0 Live production: what real data exposes (most urgent)

| # | Finding | Evidence |
|---|---|---|
| L1 | **The headline R contradicts the money.** Net R **+135.23R** while net is **−$5,166.15 (−5.17%)**; trade win 11% yet profit factor 4.46 and expectancy +3.76R; avg win 43.57R. | Dashboard KPI row |
| L2 | **One moved stop makes +157R.** 11 Dec USD/CAD long: entry 1.43465, file stop **1.43463** (0.2 pip under entry), trade risk **$4.50**, net +$707.22 → **+157.06R**, planned +440.50R. The stop was moved up to just under breakeven before the export, still on the loss side, so the parser took it as the initial stop (gap G1). It reads "Unconfirmed · from a closing row" on the trade page only. | `/trades/4e9b73e7…`, `ctrader.ts:350` |
| L3 | **Moved-stop winners drop out of R, losers stay in.** 9 of 47 trades won money, but only 4 have R: the other 5 winners (27 Nov ×2, 17 Nov, 11 Nov, 5 Nov; +$11,000 together) had their stop moved to or past entry, so they imported with **No stop**. Losers stopped at their original stop keep R. Every R figure is biased toward losses (11% win rate "of 36 with R"). | Trades table |
| L4 | **R axes break on a wide range.** `rAxis` steps by 1R or 2R only, so a 0–160R range draws about 80 tick labels: the Cumulative net R and Daily net R axes are a solid smear of text. | `components/charts/chart-theme.ts:35` |
| L5 | **The account card hides the danger.** Balance $94,833.85 against a **$90,000 max loss floor** ($4,834 of room) and a daily floor of $88,610.94 that is lower than the max floor, so the daily line never binds. The card lists both floors at equal weight and never says which binds or how much room is left. | Dashboard "Your account today" |
| L6 | KPI cards clip their text at 1463px: "of 36 with R" under the profit-factor beam and "−1.22R" in Avg win/loss run into the card edge. | Dashboard KPI row |
| L7 | Discipline shows 0 / 100 bars and a score of 40 from **1 graded trade**, with no low-sample greying. | Dashboard Scores |
| L8 | Today: the plan and the right column leave a 470px empty band at 1463px; yesterday's releases sit above Today in the calendar; date headings are smaller than event names. Loading states are blank white cards for 2–4 s on each page. | `/today`, `/settings/sessions` |
| L9 | Trades table: money on No-stop trades is uncoloured (+$2,084.08 in ink) while R rows are coloured; "Rules kept" header over execution stars. | `/trades?view=table` |

### 1.1 Across the app (why it reads as an engineering v1)

| # | Finding | Where |
|---|---|---|
| A1 | **Cards don't separate from the page.** Midnight surface `#111726` sits on `#0A0E19`, a step of under 4 L\*; the card shadow (`0 1px 2px` at 35%) is invisible on a dark ground. Marble cards are white on `#EDEFF3` with an 8% shadow. No card has an edge, so neighbouring cards and the page run together, worst on the Dashboard and Reports. | `app/globals.css` `--ct-surface`, `--ct-shadow-card`, `@utility card-surface` |
| A2 | **Three control heights and three text sizes side by side.** Buttons are 28px with 13px text, inputs 32px with 14px (16px below `md`), selects 36px with 14px. 200 hand-set `h-9`/`h-10` remain in components. The Settings and Today plan forms look oversized next to the 28px buttons. | `components/ui/input.tsx` (`h-8 text-base md:text-sm`), `ui/select.tsx` (`h-8`, but call sites pass `h-9`/`h-10`), `ui/button.tsx` |
| A3 | **Type hierarchy is flat inside cards.** Labels 12, body 14, card titles 15, figures 20 and 28: the steps between label, value and title are small, and many secondary lines are body-size muted text, so cards read as paragraphs. Ad-hoc sizes remain (`text-[11px]` ×8, `text-[15px]` ×2, `text-base` ×14, `text-lg` ×4). | `app/globals.css` type utilities; grep `text-\[` |
| A4 | **Hover is nearly invisible.** Table rows use `hover:bg-muted/30`, which is `--ct-raised` at 30% over the surface (a 2–3% change). Cards, pills and the Reports nav have text-colour hover only; some clickable rows have none. | `components/ui/table.tsx:63`, 187 ad-hoc `hover:` classes |
| A5 | **Verbose, auditor-style copy.** Spec sentences sit in the UI: "Discretionary trades are left out of a model's figures. Kept and missed counts use trades with R when graded. Execution is graded separately from outcome." (Reports → Models), "The first time you save a plan is kept for Journal by; later edits never move it." (Today), "% limits are of the base balance." (challenge card), "A trade's execution window and session tags come from its entry time and these windows, so you never tag them by hand. A window's name is its tag." (Settings → Sessions). | see §1.9 |
| A6 | **Low-sample figures lose their sign colour.** A greyed R (under 10 trades) turns muted grey, so −0.76R and +0.52R read the same at a glance. | `components/reports/stat-parts.tsx`, `tag-report.tsx`, `recap-view.tsx` |
| A7 | **Lab twins lag the live header.** Trades and Today twins show the title without the 44px icon tile that #202 added live, so captures under-sell the real screens. | `lab/app-shell/*` routes |

### 1.2 Dashboard (`/`, lab `/lab/app-shell/with-trades`)

- **"Your account today"** (the challenge card, `components/accounts/challenge-card.tsx`): Balance now, Profit target, Daily loss floor, Max loss floor and Trading days are five equal 20px figures in one row, each with a muted line under it. Nothing groups them, so balance, target and two floors blend. It shows **floors** ($103,604.45) where a trader reads **room** ("$6,950 left today"); the room only appears in the Today strip. The target bar is a 4px line under one figure. "12 days · minimum 4" packs two values into one figure.
- The band labels "Your edge" and "Your account today" (`components/dashboard/app-dashboard.tsx:172–181`) are 12px muted and barely visible, so the account band reads as an afterthought at the bottom.
- The **Today strip** (`components/today/today-banner.tsx`) packs step, room, next session, next news, rule to watch and last import into two lines of 12–13px text with `·` separators; the figure that matters (3.7R left) is the same size as the rest.
- KPI cards are 170px tall with one figure each; Expectancy and Avg win/loss leave half the card empty.
- Progress tracker card: the heat map is mostly empty outlines before the journal start, and "Today's checks" floats bottom-right.

### 1.3 Today (`/today`, lab `/lab/app-shell/day`)

- **Event calendar** (`components/calendar/event-calendar.tsx:96–121`): the day heading is a 12px muted label (`type-label`), the same size and colour as each event's detail line, so dates don't anchor their groups. Events of one day are split by hairlines but days aren't split from each other beyond a 20px gap. Time sits far right in muted 12px. The sample-week sentence and "2 other releases this week…" are paragraph text.
- The **Today card** (`components/dashboard/today-card.tsx`): hero room, Risk per trade, Trades left and Rule to watch sit in one block with no sub-grouping; on the Dashboard twin there are 500px of empty space between the hero and the right-hand figures.
- The fill-in plan: 32px inputs with 14px placeholder text, labels inline at body size; long placeholder text wraps inside inputs ("Session status: clear | no entries X–Y | session blocked").

### 1.4 Settings → Sessions & windows (`/settings/sessions`, lab `/lab/settings/sessions`)

- Sessions and their windows are **one long list** split only by hairlines (`components/trading-settings/sessions-page.tsx`). A window row looks like a session row with a "Window" label; Asia, Frankfurt and London Lull (no windows) look the same as London.
- **No Save button.** Risk, Sessions and News autosave 600ms after a field is left (`components/trading-settings/store.tsx:226`), with a status line "All changes saved" / "Editing… saves when you leave the field." in 12px muted text (`parts.tsx` `SaveBar`). It's easy to miss whether a change went in, and the three pages share one document, so an error on Risk blocks Sessions.
- Inputs 32px/14px, the timezone selects 36px/14px; time fields are mono 15px. Larger than the 28px buttons beside them.

### 1.5 Trades (`/trades`, lab `/lab/app-shell/trades/{day,week,table}`)

- **Net value:** in Table view the net is a 20px inline figure in a summary line (`Net +10.57R · 5 W · 3 BE · 4 L · 11 of 12 graded`, `components/trades/trades-table-bar.tsx`). Day view has a proper Net result card on the right (40px), Week view a different summary. Three views, three treatments.
- **"Rules kept" column shows execution stars** (`live-trade-table.tsx:153`, `trade-table.tsx:30`): since #150 the cell renders stars plus the laurel or ✕, but the header still says "Rules kept". A clear mislabel.
- Search placeholder is cut off ("Search pair, model, or").
- Trade queue (read as the **Grade queue**, the "to grade" list a trader reaches from Trades, `components/grading/grade-frame.tsx`): a 12px "2 to grade" label, two small chips with only the selected one outlined, and a full-width outline "Practice on the month" button. It doesn't share the table's row style, so it looks bolted on beside the grading panel.

### 1.6 Grade (`/grade`, lab `/lab/grade`)

- Rule rows: Met / Missed / N/A segmented controls are 28px with 12px text; "Auto-checked · editable" chips are moonlight outlines that compete with the rule text.
- The left rail's Trade summary card (R, Net, Entry, Stop…) is clipped at the window bottom in a full-page capture; the rail scrolls on its own (by design) but gives no sign there's more.

### 1.7 Reports (`/reports/*`, lab `/lab/app-shell/reports/*`)

- **Left nav** (`components/reports/reports-nav.tsx:147–200`): group titles ("Summary", "Edge", "Review", "Tools") are 11px `type-micro` with a chevron, while their items are 15px: the headings are smaller than what they head. Titles indent 10px with a chevron, items 10px without, so the text edges don't line up. The active item is a filled pill wider than the hover area of the others. Counts sit at the far right of the group title only. **Export PDF** floats under the list as an outline button.
- Models: the "Low sample" chip plus a sentence leads the page; model headers carry a 28px greyed R.

### 1.8 Trade page (`/trades/[id]`, lab `/lab/app-shell/trade/17-nov`)

- Good: the result band (40px net R, net money, planned, grade) is the strongest screen.
- The **Stop loss** row: with the "Unconfirmed · from a closing row" line and Confirm / Correct, the label drops to the block's bottom edge (`live-trade-page.tsx:368–389`), misaligned from its value.
- An imported trade with **no usable stop** shows "Not set" with no action (`StopSourceLine` renders only when `stopSource` is set, and it is null when the stop is null). The only way to give it a stop is the grading panel.

### 1.9 Copy that should go (sample, full table in PR 11)

| Screen | Now | Proposed |
|---|---|---|
| Reports → Models | "Discretionary trades are left out of a model's figures. Kept and missed counts use trades with R when graded. Execution is graded separately from outcome." | Move to the (i) tip; no line |
| Reports → Models | "Rule costs are greyed if either group has fewer than 10 trades with R." | "Low sample" chip only; definition in its tip |
| Today → Prepare | "The first time you save a plan is kept for Journal by; later edits never move it." | "Plan time locks on first save." |
| Challenge card | "% limits are of the base balance." / "Firm's trading day began Thu 19 Nov, 00:00 Europe/Prague" | (i) tip / "Resets 00:00 Prague" |
| Settings → Sessions | "A trade's execution window and session tags come from its entry time and these windows, so you never tag them by hand. A window's name is its tag." | "Trades are tagged by entry time." |
| Event calendar | "Sample week built from real schedules fetched 28 Nov, shown as if today were Wed 9 Dec." | Lab only; "Sample week" chip |
| Settings save line | "Editing… saves when you leave the field." | Replaced by the Save button (PR 8) |

---

## 2. Moved stops after import: root cause

Traced through `packages/core/src/trade/{r,stop,excursion}.ts`, `packages/core/src/import/ctrader.ts`, `apps/web/src/lib/imports/actions.ts`, `components/entry/app-import.tsx`, `lib/trades/stop-actions.ts`, migration 0037 and the grading engine.

**What already works.** cTrader's "Stop loss" column is the stop at each close. `groupTrades` (`ctrader.ts:346–351`) marks a stop **moved** when a file stop sits at or past entry (breakeven or trailed into profit), when the closes disagree, or when only some closes carry one. Those trades ask for the initial stop in the preview; left blank they import with **No stop** and wait first in Grade. R is `net ÷ (stop distance × lots × pip value)` after commission and swap (`r.ts`), and a no-stop trade has no R. 0037 records each stop's source; an inferred stop reads "Unconfirmed · from a closing row" with Confirm and Correct on the trade page. A correction never touches a saved grade (non-negotiable 3).

**Where R still goes wrong.**

| Gap | What happens | Effect |
|---|---|---|
| G1 | A stop **trailed but still on the loss side**, the same on every close (one close, or all closes after the move). The file can't show it moved, so it is taken as the initial stop (`kind: "given"`). | 1R is too small and R too large, silently, in every figure. Only the trade page's "Unconfirmed" line hints at it. Example: planned 20 pips, trailed to 8, stopped out: −2.5R instead of −1.0R. |
| G2 | An imported trade left with **no usable stop** can't be given one on the trade page; only grading can. Once graded, there's no route at all short of re-grading. | The trade stays out of every R figure. |
| G3 | **Unconfirmed stops aren't visible in aggregate.** No count, filter or bulk confirm, so a month of imports can carry inferred stops into expectancy unnoticed. | Trust in the headline R. |
| G4 | After a stop is corrected on a **graded** trade, the page says "changed since graded" but offers no one-click re-grade. | Two R values (live and as-graded) diverge with no prompt. |
| G5 | Undo of an import restores the stop but not its source (handoff "Left (minor)"). | A restored stop can read "Confirmed by you". |
| G6 | **Survivorship in R.** A winner whose stop was moved to or past entry asks for the initial stop; left blank, it imports with No stop and leaves every R figure, while a loser stopped at its original stop keeps its R. | Live: 5 of 9 winners have no R, so R stats lean to losses (L3). |

**R formatting.** `lib/format.ts` `formatR` is right (sign, U+2212 minus, 2 dp, half away from zero). But three other formatters exist: `signedR` in `components/reports/stat-parts.tsx:117` (duplicate), `fmtR` in `lib/review/week.ts:340` (no rounding: −0.004 prints "−0.00R", 0 prints "+0.00R"), and four hand-built `toFixed(2)}R` (planned R unsigned in Overview, bucket report and model page, but signed "+5.00R" on the trade page). Colour is applied per call site, and greyed figures drop it (A6).

---

## 3. Design-system refinements (proposed values)

### 3.1 Surfaces and edges

| Token | Midnight now → proposed | Marble now → proposed | Why |
|---|---|---|---|
| `background` | #0A0E19 → **#090D17** | #EDEFF3 → **#F0F2F5** | a touch more room under cards |
| `surface` | #111726 → **#121A2B** | #FFFFFF (kept) | the step from the ground grows from under 4 to about 5.6 L* |
| `raised` | #182032 → **#1A2338** | #EEF0F3 → **#F3F5F8** | inner wells, inputs, chips |
| new `hairline` | **rgba(231,233,238,0.07)** | **rgba(15,22,38,0.08)** | 1px card and divider edge |
| new `hairline-strong` | **rgba(231,233,238,0.12)** | **rgba(15,22,38,0.14)** | hover and selected edges |
| new `hover` | **color-mix(foreground 4%)** | **color-mix(foreground 3%)** | one row/card hover tint |
| `shadow-card` | 0 1px 2px .35 → **0 1px 0 rgba(255,255,255,.03) inset, 0 1px 2px rgba(0,0,0,.4)** | **0 1px 2px rgba(15,22,38,.05), 0 1px 3px rgba(15,22,38,.04)** | lift without blur |

`card-surface` gains `border: 1px solid var(--ct-hairline)`. **This reverses design-direction §1 ("cards sit on surface elevation, not borders"): decision D1.** Data colours, brass, gold rules and the Midnight Brass palette are unchanged; every value is a token (no raw hex in components). Contrast is re-checked for every text token on the new surfaces before merge.

### 3.2 Type and density

- Body **13px** (from 14) in app chrome, labels 12, micro 11; card titles **14/600** with labels above values; figures keep the four sizes (40 / 28 / 20 / 13).
- One **control height scale**: `sm` 28px (default on desktop for inputs, selects, buttons, segmented controls), `xs` 24px (table actions), `lg` 32px (page primary only). Text 13px. Phones keep 40px and 16px (no iOS zoom). Mono inputs (prices, times) 13px. Focus ring stays 2px offset, brass on Midnight, moonlight on Marble. Numeric inputs get `tabular-nums`. **Decision D2.**
- Spacing rhythm on a 4px grid: card padding 20, inner groups 16, label-to-value 4, divider-separated sub-groups inside a card.

### 3.3 Hover and interaction

Three utilities replace the 187 ad-hoc hovers: `interactive-row` (hover tint, pointer, 150ms), `interactive-card` (hairline-strong edge and the pop shadow at 40%, 150ms, no movement) and `interactive-pill` (raised fill, foreground text). Applied to table rows, Recent trades, day and week cards, queue items, the Reports nav, chips, calendar days and toolbar buttons. Reduced motion keeps the colour change and drops the transition.

### 3.4 R as one component

`<RValue r digits=2 tone="auto" />` from `lib/format.ts`: sign always (+ / U+2212), 2 decimals (1 only where already compact: calendar cells, chart ticks), `tabular-nums`, laurel above the breakeven band, terracotta below, foreground inside it. Low sample keeps the sign colour at 60% opacity with the "Low sample" chip (**decision D7**). States: "No R" (no stop), "No R · stop at entry", and an ochre ⚠ after the figure when the stop is unconfirmed. Planned R is always unsigned ("2.00R planned").

---

## 4. Phased plan: small, reviewable PRs

Each PR branches from fresh `origin/main` as `claude/…`, runs on port 3003, and carries its lab twin. Checks per PR follow CLAUDE.md: always typecheck, lint, test; UI PRs `pnpm build`, the affected e2e, `pnpm screens` and ui-reviewer (ux-reviewer when a flow, form or keyboard path changes); core or stats changes the full `pnpm test` and rules-auditor; server actions server-code-reviewer. Codex (or review-only Opus) gives the independent review. Only Ikram merges.

### Wave 1: correctness first (no visual change)

| PR | Branch | Scope | Migration | Reviews |
|---|---|---|---|---|
| **1. R formatting and axes** | `claude/r-format` | Fix `rAxis` (L4): nice 1, 2, 5, 10, 20, 50R steps, at most about six ticks. `RValue` and `formatR` everywhere; remove `signedR` and `fmtR` (fixes "−0.00R" / "+0.00R"); planned R unsigned everywhere; greyed figures keep sign colour; the unconfirmed-stop ⚠ marker. Unit tests for every state. | none | rules-auditor, ui-reviewer |
| **2. Moved stops** | `claude/moved-stop-r` | **G1:** the import preview flags a given stop as **likely moved** when its risk is under a share of your Risk per trade at entry (D4; the live +157R trade risked $4.50 against about $950), and asks for the initial stop as it does for a moved one, prefilled with the file's stop and "Keep file stop". The same test runs on read for trades already in: a **Check stops** list on Trades ("N stops look moved") with Correct or Keep per trade, so the 11 Dec trade is fixed without a re-import. **G6:** Import's summary and the Trades header say how many winners have no R and why, with "Type initial stops" leading to them (Grade already asks; this makes the bias visible). **G2:** "Set initial stop" on the trade page for an imported trade with no usable stop (the existing `set_trade_stop`, which needs no prior stop). **G3:** "N stops unconfirmed" on the Trades summary, a `stop=unconfirmed` filter and **Confirm all shown** (existing `confirm_trade_stops`, rev-checked). **G4:** after a correction on a graded trade, "Stop changed since graded · Re-grade" opens grading on that trade; the old snapshot stays until a new grade is saved. Core tests for the heuristic and the R before and after. | none (G5 deferred: an `undo_import` revision would be 0041, only on Ikram's go-ahead) | rules-auditor, server-code-reviewer, ux-reviewer |

### Wave 2: the design system

| PR | Branch | Scope | Reviews |
|---|---|---|---|
| **3. Surfaces and tokens** | `claude/premium-tokens` | §3.1 values in `tokens.json` and `globals.css`, hairline on `card-surface`, design-direction §1 and §5.1 updated, contrast test extended (`tokens.test.ts`). | ui-reviewer, both themes |
| **4. Control density** | `claude/premium-controls` | §3.2: Input, Select, Button, Toggle, Tabs on one scale; codemod the 200 `h-9`/`h-10` and the `text-[…px]` stragglers; numeric inputs tabular. | ui-reviewer, ux-reviewer (forms) |
| **5. Hover states** | `claude/premium-hover` | §3.3 utilities applied app-wide; an e2e that hovers a table row, card and nav item and checks the background changes. | ui-reviewer |

### Wave 3: screens

| PR | Branch | Scope | Reviews |
|---|---|---|---|
| **6. Your account today** | `claude/account-today` | Lead with the **binding limit's room** (live: $4,834 to the $90,000 max loss floor, L5), and mark a floor that can't bind. Challenge card in three divided groups: **Target** (a profit-target ring, D5: progress in laurel, the balance and "$X to go" inside, "Reached" with the laurel mark), **Room** (daily and max loss as room left in money and R with a bar to each floor; the floor itself small beneath), **Days** (n of minimum). Stronger band headings. The Today strip: room as its one figure, the rest in quiet groups. | ui, ux, rules-auditor (room maths unchanged, shown differently) |
| **7. Today** | `claude/today-calendar` | Event calendar: each day a dated block (weekday and date anchored left, today marked), events as rows with a fixed time column, restriction chips aligned; quieter footnotes. Today card sub-grouped (room · risk and trades left · rule to watch). Plan inputs on the new scale. | ui, ux |
| **8. Sessions and Save** | `claude/settings-save` | Each session a card with its windows nested inside; sessions without windows read as "No entries" rows. **Explicit Save** (D3) for Risk, Sessions and News: edits stay local, the sticky bar shows **Unsaved changes · Discard · Save**, then Saving… and Saved ✓ with the time; a leave guard; Undo kept. Validation runs on Save and focuses the first problem. | ux, server-code-reviewer (store and actions) |
| **9. Trades** | `claude/trades-net-queue` | One header across Day, Week and Table: **Net** as a 40px hero card (net R with net money, W / BE / L split, graded count, unconfirmed stops). "Rules kept" column renamed **Execution** (stars plus laurel or ✕). Queue (D6): the Grade rail restyled as list rows in the table's style (pair, side, date, net, a ⚠ for "Stop needed"), and a **To grade** view beside Day · Week · Table. | ui, ux |
| **10. Reports nav** | `claude/reports-nav` | Group titles 12/600 at the items' left edge, items 13px, one 32px row height, the active item with the sidebar's active edge and tint, counts in one column, Export PDF in the page toolbar. | ui, ux (keyboard) |

### Wave 4: words and wrap-up

| PR | Branch | Scope | Reviews |
|---|---|---|---|
| **11. Copy pass** | `claude/copy-pass` | Every sentence in §1.9's class across the app: definitions into (i) tips, labels to 1–3 words, empty states to one line and one action. A copy table in this doc, before and after. | ux-reviewer, docs-sync-auditor |
| **12. Lab twins and docs** | `claude/premium-docs` | Twins brought level with the live header (A7), `pnpm screens` refreshed, design-direction and the handoff updated. | docs-sync-auditor |

Wave 1 can start now, and should: on live data the R figures are currently wrong (L1–L3). Waves 2–3 depend on D1–D2; PR 6 on D5, PR 8 on D3, PR 9 on D6. `design/screens/` is a high-collision path (AGENTS.md §1): only PR 12 rewrites it in bulk; other PRs capture their own routes.

---

## 5. Decisions for Ikram

| # | Question | Recommended |
|---|---|---|
| D1 | Give every card a 1px hairline edge (reverses design-direction §1 "elevation, not borders")? | **Yes**: the clearest single step to the FTMO / TradeZella crispness |
| D2 | Desktop controls 28px with 13px text (inputs now 32, selects 36)? | **Yes**; phones stay 40px |
| D3 | Risk, Sessions and News: replace autosave with an explicit Save (dirty, saving, saved, leave guard)? Models keep autosave. | **Yes** |
| D4 | Flag a stop as "likely moved" when its risk is under **60%** of your Risk per trade at entry (a data check on your own setting, not a trading rule), at import and on trades already in? Or ask for every imported stop? | **60%, asked once per trade** (catches the live $4.50-risk trade) |
| D5 | A profit-target ring on the challenge card (laurel progress, no brass)? | **Yes** |
| D6 | "Trade queue": restyle the Grade rail and add a To grade view on Trades? | **Yes, both** |
| D7 | Low-sample figures keep their sign colour at 60% (now grey)? | **Yes** |
| D8 | Body text 13px (from 14) in app chrome? | **Yes** |

## 6. Kept as decided

No change to: R after costs and the ±0.1R breakeven band; saved grades and snapshots (a corrected stop never rewrites one; re-grading is the trader's choice); brass only for the hunt line and the active nav edge; gold only for action, active, focus and achievement; Inter for titles and figures, Cinzel for the wordmark; no visible keyboard hints; the Progress card on the Dashboard; quiet UI with no coaching sentences; no remote database writes by any agent.

---

## 7. Neon's delta audit (16 Dec 2026): response

Antigravity Neon reviewed this plan read-only on the lab twins at 375 and 1440px (`premium-overhaul-delta-audit.md`, N1–N14). Claude checked the main claims against `main` (`e74ae3f`) before accepting them.

### Verified and accepted

| Item | Checked | Goes into |
|---|---|---|
| **D4 flaw** | True: Ikram's template has `discretionRiskPct 0.5` and a −5% drawdown cut to `0.5` (`core/templates/trading.ts:32–38`), both 50% of `maxRiskPct 1`. A 60% threshold would flag every half-risk trade, and he is below −5% now. | PR 2, revised D4 below |
| **N2** Enter saves from any button | True: `grade-panel.tsx:1203–1212` exempts only links and the conflict buttons, so Enter on Discard draft, Undo, Reveal or a `<summary>` saves the grade. | new PR 2b (bugs) |
| **N3** Today Reload keeps a stale rev | True: `LiveToday` holds `rev` in state with no key or sync (`live-today.tsx:100`, `today-page.tsx:61`). | PR 2b |
| **N1** Grade queue overflow at 375px | Plausible from the markup (`grade-frame.tsx:61–64`, no `min-w-0`); to reproduce in PR 2b. | PR 2b |
| **L8 cause** duplicate journal reads | True: `loadJournal` is cached by pathname, and the shell streak calls `loadJournal("/progress")` while Today calls `loadJournal("/today")`, so the 91-day read runs twice per visit. | new PR 2c (loading) |
| **D2 premise** | Right: phones don't have 40px controls today; PR 4 raises them. | PR 4 (with N4, N9) |
| **D1 guards** | Agreed: a `card-well` for nested panels (no card in a card), hairline edges on dialogs, popovers, selects and menus, a darker Midnight dialog overlay (N6), and selection rings that replace the edge. | PR 3 |
| **D3 gaps** | Agreed: Instruments joins explicit Save; Discard resets only the page you're on and marks other unsaved pages in the Settings menu; an in-app leave guard, since `beforeunload` doesn't fire on client navigation. | PR 8 |
| **D7 contrast** | Agreed: colour at 60% fails 4.5:1. Revised: full-contrast sign colour plus the Low sample pill. | PR 1 |
| **D8 scope** | Agreed: 13px for chrome, tables and cards; notes and long prose stay 14px; phone fields 16px. | PR 4 |
| Live gate on bulk confirm | Agreed: `confirm_trade_stops` doesn't exclude session trades itself, so the Trades action checks every id is in the live selection and the new readers join `live-gate.test.ts`. | PR 2 |
| L6, L7 left out of the PRs | Agreed: L7 (Discipline greying) to PR 1, L6 (KPI clipping) to PR 4. | PR 1, PR 4 |
| N5, N7, N9, N11–N14 | Accepted as polish, each to the PR that touches the file (N13 tab focus ring to PR 4; N7, N11 phone sheets to PR 4; N12 timeline lanes to PR 8; N9 plan fields to PR 7). N5 to be reproduced first: the widths look like a 15px Windows scrollbar at 1440. | various |

### Changed from Neon's proposal

- **N8** (drawer backdrop under the top bar): raise the backdrop above the top bar instead of lowering the top bar to `z-30`, which would put it under the sticky page header (`z-30`).
- **N10** is lab only (`/lab/grade/[day]/[state]`): fixed in PR 12, not a blocker.
- **Loader:** the arrow loader only for full-route navigation, shown after a 300 ms delay; shaped skeletons stay for every card grid, with Marble's skeleton fill raised to 3:1 against white.

### Revised decisions

| # | Revised question | Recommended |
|---|---|---|
| D4 | Flag a stop as "likely moved" when its risk is under **half of the smallest risk your rules allow at entry** (the drawdown cut and the discretionary cap included: 0.25% of balance for you today), and, when Risk per trade is off, when the stop is under 1 pip from entry. | **Yes.** The $4.50 trade is 0.005% of balance. |
| D7 | Low-sample figures keep full sign colour, marked with the Low sample pill (no dimming). | **Yes** |
| D9 (new) | Q78 says a trade with no R keeps a neutral net. Keep it on Trades (L9), now that fewer winners will lack R after PR 2? | **Keep Q78** |
| D10 (new) | Wire the arrow loader for full-route loads (300 ms delay), with shaped skeletons elsewhere, after the duplicate reads are removed. | **Yes** |

### Revised Wave 1

1. **PR 1** R format, axes, D7, L7.
2. **PR 2** moved stops with the revised D4 and the live gate.
3. **PR 2b** grading and Today bugs: N2, N3, N1.
4. **PR 2c** loading: one cached read per request for settings and the journal, a light Today loader (no 91-day sweep), the arrow loader and visible skeletons (D10).

Waves 2–4 as in §4, with the items above folded in.
