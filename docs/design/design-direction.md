# Chartemis — Design Direction v3 (UI brief, TradeZella-verified)

15 Nov 2026 · Owner: Ikram · Supersedes v2 (14 Nov) and the Gate D mockups in `docs/design/mockups/` (kept as reference only).

What changed in v3: section 2 is rewritten from Ikram's own TradeZella screenshots (about 60 captures, 15 Nov). New section 3 (data-integrity rules found in those screenshots) and section 4 (where Chartemis deliberately differs). Visual system and mythos moments are unchanged from v2.

**25 Nov 2026 update** (Ikram, `docs/research/ux-review.md`):
- TradeZella is now the layout **benchmark, not a constraint**. Keep its strengths (Strategies, trade breakdowns), and pick whatever is faster and clearer. `/lab/dashboard` is the standard every screen must match.
- Mythos is dialled back slightly. Plain wording over ritual language ("Today", not "ritual"; "A+", not "laurel" in copy).
- **3R-iv (Ikram, 26 Nov 2026):**
  - the daily screen is **"Today"**, with three moments, **Prepare → Grade → Close** (§2.6);
  - the live app shows only built screens and controls, with no "Soon" (§2.1);
  - a **Getting started** card and a **Today** card sit on the Dashboard (§2.2);
  - parts with no data yet are hidden until real.
- **Q-E decided (Ikram, 25 Nov 2026): page titles are Inter 600 24/30**, after a lab trial against Cinzel 28 and Inter 28. Cinzel stays for the wordmark only (V1.1 P1-1, 5 Dec 2026; Q66 reversed, §5.2); the loader's slogan is Inter (page headers carry no slogan since V1.1 P0-5, 4 Dec 2026).
- **V1.1 P1-1 (Ikram, 5 Dec 2026; `docs/research/v1-trader-review.md` §2): mythos is cut to the logo and the A+ marker.** Cinzel is the logotype's only voice; the streak numeral, milestone numbers and the sign-in headline are Inter (reverses Q66). Sections go by name, never Roman numerals, in grades, the rules editor, Models and the Discipline radar (reverses Q28; Ikram's own star table template keeps its numerals, as it is his text). The bow, the moon phases, the owl, the column and the sign-in constellation are gone: Today shows its stepper, the top bar a clock and the session's name, insights a plain lightbulb, empty states a plain message and one action, sign-in one card. §5.2, §5.6 and §6 below are rewritten to match; older lines elsewhere that name these glyphs are history.
- **V1.1 P1-12 (Ikram, 5 Dec 2026): a "Colour-blind gains and losses" setting** in the account menu, kept in this browser: gains blue, losses orange (`laurel-cb`, `terracotta-cb` in tokens.json), 4.5:1 on every ground.
- Superseded by Phase 3R: §2.2 Discipline score line (graded-section pass rates, labelled by section name), §2.9, §2.11 Tags, the §2.4 Strategy tab (five-star rubric and SLQ-only tag hiding become the model's own rule groups and tag scopes), the §4 "Strategy tab … versioned" row (now per-trade snapshots), and §6 Discipline score (graded-section pass rates, labelled by section name; never numerals since V1.1 P1-1). Where they conflict with that update, the update wins.

## 0. The brief in four lines

1. **Layout = TradeZella as the benchmark.** Its information architecture, page structures and widget patterns are the starting point; change them where Chartemis can be faster or clearer (25 Nov 2026). Ikram's screenshots in `design/reference/tradezella/` are the reference.
2. **Skin = Chartemis.** Our own palette, type, icons, illustrations, wording and logo. Never copy TradeZella's logo, icon artwork, illustrations, marketing copy or brand colours.
3. **Mythos = signature moments only.** Working screens stay calm and professional; the Greek world appears only in the moments in section 6.
4. **Fix v1's two failures:** it looked generic, and the Greek theme was either absent or decorative.

## 1. Why v1 looked generic (and the rule that fixes each)

| Problem in v1 | Rule for v2+ |
| --- | --- |
| Every card had the same border, radius and weight, so nothing led the eye | One hero per screen. Cards combine elevation with a 1px `--ct-hairline` edge (D1); nested panels use `card-well` with no competing card frame |
| Navy + gold is the default "premium fintech" palette | Keep the tokens, change the proportions: deep background with a subtle vertical gradient, near-neutral surfaces, gold below ~5% of pixels (primary action, active nav, focus, achievements only) |
| Inter everywhere, flat type scale | Three-voice type system (section 5.2). Big confident KPI numerals, quiet labels |
| Default-looking charts | Custom chart style: 2px lines, gold cumulative line with fading area, 4px rounded bar ends, recessive grid, styled tooltips |
| Ornament was tiny icons that read as clip-art | Fewer motifs, drawn properly, used large in the few places they appear |
| Static | Purposeful motion (chart draw-in, laurel draw-on; no count-up on figures since V1.1 P0-4, 4 Dec 2026); all respects `prefers-reduced-motion` |

## 2. Layout spec (verified against TradeZella screenshots)

Status key: **seen** = captured and specified here; **not yet seen** = follow the fallback text and update when the screenshot arrives.

### 2.1 App shell (seen)
- **Top bar.** The signed-in shell uses a 64px bar at 960px and above, 56px below. Dashboard, ordinary Trades, Check stops, Reports with account controls and Notebook show one live account selector beside the logo. The wordmark gives way to the mark below 768px when the slot is occupied. Session and streak move into the drawer there. Keep the theme toggle and avatar available. Backtesting shows its scope and Compare keeps its own local filter. Journal links retain their all-active-account scope.
- **Sidebar.** Keep the compact Option B Add trade action, then Dashboard, Today, Trades, Grade and Notebook. Group Reports, Models, Progress and Weekly review together, followed by Backtesting and Trading accounts. Anchor Settings at the bottom; the account menu is in the top bar only (Ikram, 25 Dec 2026). Navigation labels use 13px/18px Inter, weight 400 inactive and 500 active, with 18px icons and 44px rows. The active edge is 3px brass. Grade shows the selected live accounts’ pending count up to 99, then 99+. Hide it at zero or when unavailable.
- **Responsive navigation.** Below 960px use a modal drawer. From 960 through 1279px start on the 68px rail and allow temporary expansion to 248px. At 1280px and above remember the user’s preference separately from the lab preview. Retain route-specific collapsed defaults.
- **Page width on wide screens (Ikram, 24 Dec 2026).** Every signed-in page stops growing at 2880px and is centred beside the menu, with 24px margins (32px from 2560px, 16px below 960px). Add trade, Edit trade and Import stop at 1600px, and Settings keeps its narrower column. The signed-in shell sets it (`components/shell/page-width.ts`), so a page never sets its own. A model's Rules and a backtest session fill it (Ikram, 25 Dec 2026).
- **Page header:** the page title, with no breadcrumb. *Title (Ikram, 9 Dec 2026; built 15 Dec):* the page's sidebar icon in a 44px surface tile beside the title, and one muted line of live context under it that never repeats the page's hero figure (Dashboard: today, to grade; Trades: trading days in view, to grade, left off the journal view; Reports: trades in view and how many are graded, left off Compare, Recaps and Calendar; Today: the day, trades so far, to grade; Progress: the period, rules in force). The line streams in behind a blank line of the same height and stays blank if it can't be read; on a phone it wraps rather than cut off. Every title row is 48px, so a stuck header keeps its height. Backtesting keeps its unit note as its line; Models, the Notebook and the form pages (Add trade, Import, Edit trade, Templates) get the tile only (3R-iv, ux-review U2; TradeZella's "Tracking" line is dropped); on the right keep page-specific filters and date range. Chartemis adds the view-mode switch next to these ($ · % · R · pips · privacy, default **R**). *Toolbar (Ikram, 8 Dec 2026):* the controls sit in one surface pill, in groups split by hairline dividers: what you're looking at (Date range) · how it's narrowed (Filters, Views) · how it's shown ($ · % · R · pips) · a Privacy eye toggle (privacy isn't a unit; choosing a unit turns it off). Buttons inside are flat until hovered or open. Their labels are 13px muted with 14px icons, so the title leads; a control turns full ink once it narrows the page (a date range or filter) or is open. From `md` the header sticks to the top of the page; once scrolled it gains a hairline and a smaller title, never a different height.
- **One system on every page (design plan step 4, Ikram 25 Dec 2026):**
  - every page opens with the same title: icon tile, name, one line of context. Weekly review, a model and the Settings pages included; Today's icon is the same in the menu and on the page;
  - the page's controls sit in the toolbar pill (`PageToolbar`), a lone privacy eye too;
  - tabs that change what the page shows are underlined (`PageTabs`: Reports, Day · Week · Table, a session's Trades · Stats, a model's sections). A filled pill is only for a small switch inside a page;
  - dates read "15 Dec", hours "8–9am", tags in sentence case, and the figure is always **Win rate**. Settings → Tags keeps each name as typed, because it is edited there.
- Filters apply to every page and show as removable chips.

### 2.2 Dashboard (seen)
- Widget set and order are confirmed; the exact row grouping below is approximate, so check it against `01-dashboard` when building.
- Row 1, five KPI widgets: Net P&L (with trade count), Win rate (a W/BE/L split bar with counts), Profit factor (a balance beam: won R and lost R as weights, tipped by the lean), Day win % (split bar), Avg win / avg loss (two-bar). Each has an (i) definition tooltip. *(Design refresh Phase 3, Ikram 8 Dec 2026: the split bar and beam replace TradeZella's gauge and ring.)* *Layout (Ikram, 8 Dec 2026):* from 1024px to 1439px Net is a tall card on the left with the other four in a 2×2 grid beside it; from 1440px the five share one row; below 1024px Net spans the row above the 2×2. On a phone the other four stay two by two (readiness plan 4.3, 22 Dec 2026).
- *Moved stops (readiness plan 4.5, 22 Dec 2026):* when trades in view have an unconfirmed stop that looks moved, one line under the KPIs says how many and the net R they carry, with a link to Check stops. Trades and every Reports tab except Compare and Recaps show it too. No figure changes.
- *(UI upgrade PR 2, Ikram 10 Dec 2026: eight cards under the KPI row; the TradeZella rows below are history.)* Cumulative R, two columns wide, with Scores beside it (Discipline / Health tabs, the grade mix and the top three rules costing you most); then the month calendar, Daily R and a slim Progress tracker card (the heat map and today's score, no streak; Ikram put it back the same day); then Recent trades, Drawdown and Account balance. From 2200px Scores and the calendar both sit beside the cumulative curve and the balance spans the row. The discipline streak is a small number in the top bar (the laurel at its marks), linking to Progress. The two scatter plots moved to Reports → Day & time. One **Today strip** at the top: the step (Prepare → Grade → Close), what you can still lose today with All limits (on Today), the next session or a session your news blocks, and the step's one button; once trades exist the Today card lives on Today only.
- *Less repetition (design plan step 5, Ikram 25 Dec 2026):* seven cards. Account balance is the second curve of the cumulative card (Result · Balance); Drawdown keeps its own card.
- Row 2: Health score radar · Progress tracker heat map · Cumulative P&L (area).
- Row 3: Net daily P&L (bars) · Recent trades / Open positions (tabbed table) · Account balance.
- Row 4: Month calendar (weekly totals column, journal icon on logged days) · Drawdown.
- Row 5: Trade time performance and Trade duration performance (scatter plots).
- Calendar and cumulative P&L default to the **current month**, with month and year jump.
- **Fixed layout in Phase 5**; widget templates are V2.
- Chartemis additions, styled to match: **Discipline score** (one bar per section with its full name and pass rate, design refresh Phase 3, 8 Dec 2026; the Health score keeps its radar) beside the Health score; before any trade, a **Getting started** card (setup steps, until done or dismissed) and the **Today** card (what you can still lose today in money and R before your tightest loss limit, with All limits one click away; risk per trade; trades left; the next session; simplified by Ikram, 5 Dec 2026) under the header (3R-iv); once trades exist, Today's status (Prepare → Grade → Close) as a slim banner, and the Today card and the challenge cards move below the charts so rows 2–3 are above the fold (Ikram, 29 Nov 2026, 5B-ii); Health score formula follows the Zella Score pattern, adopted with fixes on 29 Nov 2026 (feature-parity "Health score" and "Settled at 5B": an axis with no data is left out of the score and the radar; % figures per "% view", Q30).
- **Filters panel (partly seen):** category list on the left (General, Tags, Day & Time, Strategy, Insights), options on the right. General is seen: Instrument, Intraday/Multiday, Open/Closed, Reviewed/Unreviewed, Side, Symbol, Status, Trade rating, Exit price, Entry price, R-multiple, Position size, Volume. Chartemis adds Model, Rule break, Automatic fail, Mood. *Not yet seen:* the Tags, Day & Time, Strategy and Insights categories. Fallback: Tags = one multi-select per tag category; Day & Time = weekday, session, execution window, date; Strategy = strategy and version.

### 2.3 Trades (seen)
Three view modes on one page, as underlined tabs: **Day**, **Week** and **Table**.
- **Week view:** collapsible week cards. Each card has a daily strip, a bar chart, and a stats grid (Total trades, Gross P&L, Winners/Losers, Commissions, Win rate, Volume, Profit factor) plus a score bar. A mini calendar sits on the right.
- **Day view:** day cards, newest first. Header (date, net, quick icons for mood, note, insights) over an intraday cumulative P&L sparkline and stats grid; expanded shows that day's trades and note.
- *Less repetition (design plan step 5, Ikram 25 Dec 2026):* a day draws its chart from three trades up; with one or two, the figures take the width. Add trade is in the menu, so the tab row repeats it only where the menu is a drawer.
- **Trade view:** summary strip above a dense table: date/time, symbol, side, model, setup, window, net, R, stars, tags, reviewed. Column chooser, bulk actions, pagination. Row click opens the trade page.

### 2.3a Grading (Grade)
*Grading bar (Ikram, 24 Dec 2026; replaces the left rail of 7 Dec):* one card over the grading panel at every width holds previous and next, the open trade as a 20px title, "Trade 1 of 46" (then "2 graded · 44 to grade" and "Stop needed" with ⚠ when they apply), the page's controls and **All trades ▾**. That list has one line per trade: those that need a stop first, then by month with each day named once, then the ones graded this session. Results in it are neutral ink, so a loss doesn't sway the grade. On a phone the arrows and All trades share the first row. The shortcut list has no button; `?` still opens it. A backtest session's trade has no queue: its frame leads back to the session.

### 2.4 Trade page (seen — the most important screen)
Header: previous/next arrows, symbol and date, **Mark as reviewed**, Insights, Replay (V2), Share (V2).

*UI upgrade PR 3 (Ikram, 10 Dec 2026):* under the header a **result band**, its own card: "Net result · Win / Loss / Breakeven" (or "· No R"), the net as the page's hero (40px), then the other unit, Planned, Held and the grade at the right, with a thin left edge in laurel, terracotta or muted. The Stats tab no longer repeats the net; it opens on Result, Risk and Timing cards. A grade section already all met when first seen folds to one line.

**Left column, four tabs: Stats · Strategy · Executions · Attachments.**
- **Stats:** Net P&L large, then Side, Account, Size traded in the instrument's unit (lots, contracts, shares), Gross pips / ticks / points, Pip / tick value (V1.2, 6 Dec 2026; TradeZella: "Return per pip"; renamed by Ikram, 23 Nov 2026, Q73), Commissions & fees, Total swap, Net ROI, Gross P&L, Strategy link, a score bar, Price MAE/MFE, Running P&L sparkline, 5-star **Trade rating**. Below: **Profit target** and **Stop loss** (entered as a price with a quantity), Initial target, Trade risk, Planned R, Realized R, Average entry and exit, Entry and Exit time.
- *Less repetition (design plan step 5, Ikram 25 Dec 2026):* planned R and time held are in the result band only (missed trades keep Held in the card; a missing planned R says why). With a single entry and exit their prices are in Executions only, wherever that table is on the page.
- **Tag categories** under the stats, each a multi-select with "Manage tags": Trend, Setups, Execution Window, News, Point of Interest, Premium/Discount, Session, Mistakes. Chartemis adds **Model** as a first-class field above them (it is a tag category in the taxonomy but not yet created in TradeZella). On SLQ trades, Trend, Point of Interest and Premium/Discount are hidden, and Setups also offers `pro trend` / `counter trend` (pick one) and `pd swept` (playbook §8, 18 Nov 2026).
- **Strategy tab:** a library picker to attach or detach a strategy; a progress ring ("N of M rules followed"); rule groups (Bias, Area of Interest, Entry Criteria, Management, News) with checkboxes and "Check all". Chartemis replaces this with the model's five-star rubric and automatic-fail flags, plus the rule checklist.
- **Executions:** Date/Time, Price, Quantity, Gross P&L, with a locate-on-chart button.
- **Attachments:** screenshot gallery with upload (V1). *Built in 4E-ii (28 Nov 2026):* a left-column tab after Executions; it stays there, not in the Chart slot, until the chart arrives with price data. The same gallery sits under the Notebook's notes and day plans, on Today → Prepare and in the grading panel (paste anywhere).

**Right pane, three tabs: Chart · Notes · Running P&L.**
- **Chart** (V2 or Phase 5: no price data in Phase 4, decided 26 Nov 2026): candlesticks with execution markers. Until then, the screenshot gallery sits here.
- **Notes:** rich-text editor (font, size, bold, link, colour, align, history, fullscreen, dictation). The Stats column stays visible beside it. Below the editor sit **Trade note** and **Daily journal** tabs. *Built in 4E-i (28 Nov 2026):* Notes is a tab in the right pane beside Running P&L, so Stats stays in view; the editor (TipTap) has bold, italic, underline, strikethrough, links, heading, lists, quote and Undo/Redo, and autosaves; the stored grade is on the Strategy tab (and above the note in the Notebook); the day's journal is in the Notebook's Daily Journal. Chartemis stores the review as structured data (model, one row per star with pass/fail and a reason, takeaways) and renders it in the shape of Ikram's current review note: Overview table, Setup details table, screenshot, Rating, Key takeaways.
- **Running P&L:** area chart, red below zero and green above, minute-by-minute, with entry and exit markers. Computed from fills (see section 3).

### 2.5 Add trade and Import (seen)
- **Add trade:** asset-type tabs (Chartemis: no tabs; any market since V1.2, with sizes and steps in the instrument's words), symbol, an **executions table** (Date/Time, Side, Price, Lots, Commission, Fee) and a "Upload CSV" button. Chartemis adds a signed **Swap** column (a charge positive, a credit negative; Q122, 27 Nov 2026), stop, target, model, setup and an optional "missed trade" toggle.
- **Import:** timezone (Europe/London) and file currency selectors (Chartemis default: the account's currency, USD for the FTMO account), then a drop zone for CSV (XLSX later). Preview, de-dupe and undo as in the master plan.
- Commission and swap come **from the file**, which is also how it works in Ikram's TradeZella (he has no fee rule set and the $80 comes from the import).

### 2.6 Today (was Start My Day; seen)
**3R-iv (Ikram, 26 Nov 2026):**
- The screen is called **Today**, and the day has three moments: **Prepare** (the plan, and the Today card's buffers and rules), **Grade** (the grading queue, 3R-iii) and **Close** (mood, sleep, confidence, the day note and Close day).
- Today shows a Prepare → Grade → Close stepper ("N of 3 done"; V1.1 P1-1: no moon or bow).
- The text below describes the Gate D build (two tabs, five stages), kept as history: Plan & Trade is now **Prepare**, Review your day is **Close**, Finish my day is **Close day**, and Grade (the queue) sits between them.
- The real Today page is built (4D-i): Prepare (the plan beside the Today card), Grade (the queue) and Close. The Dashboard's **Today card** shows what you can still lose today in money and R (one hero, before the tightest of the firm's limits and your own daily stop, with All limits behind a fold-out), your risk per trade, the trades left today, the next session, news only when there is a release, and the grading count (simplified, Ikram 5 Dec 2026: the target and trading days stay on the challenge cards, your rules in Settings). Yesterday's discipline appears once it is built.
- **Close (audit P1-3, Ikram 9 Dec 2026):** the result card summarises the day from stored grades (Discipline, rule breaks, within the rules, A+, rules missed, plan bias against what you traded); mood, sleep and confidence are 1–10 pills; one line "for tomorrow" shows at the top of the next Prepare; Close day is the primary once nothing is left to grade, and a closed day reads as text. Grade's All graded card ends with **Close the day** as its primary.
- **Event calendar (4D-ii, 28 Nov 2026):** on Today → Prepare, under the Today card (its own column at 2200px and wider). It shows Mon–Fri of this week in your zone (a weekend shows the coming week), grouped by day, and lists only the releases your news rules cover, each with one plain name ("FOMC", "CPI", "BoC rate decision"), the sources' titles small beneath, and what the rule asks (no trading the session, no new entries X–Y, cancel limits and close open positions by a time, or "warning only"). Other releases are counted. ECB and StatCan times read "(usual time)". A release your rules name but no source covers (euro-area CPI and jobs) is named. The Dashboard's Today card has a **News today** row with the same names.
- *Less repetition (design plan step 5, Ikram 25 Dec 2026):* the date is in the page's title line only; the Plan starts at 240px and grows as you type; the first card is titled **Risk today**. With no release dates loaded the calendar is hidden and Risk today says to check today's news yourself; a loaded week with nothing in it still says so.

Full-page screen with a slim icon rail and no sidebar. Two tabs:
- **Plan & Trade:** date, a **Start trading** button that starts a session timer, an Import banner for the last trading day, Notes with **Choose template**, Screenshots drop zone (PNG/JPG, 10MB), and the week's **Event calendar** with impact tags.
- **Review your day:** Your trades (count), Today's P&L, Win rate, Session length, mood picker, Session review notes, **Finish my day**.
- **Chartemis differences:** mood, sleep and confidence as **1–10 inputs** (not five faces) plus one emotion tag per trade; no AI sentiment or auto-tagger in V1; the Plan offers your own day template (your Daily default, else your first; 4E-i, 28 Nov 2026), and the pre-market memo (from `audit_rubric.md`) is a London/NY FX template you can add; Plan tab flags **news-rule windows** from an economic calendar using Ikram's rules, not the calendar's impact label (for example Retail Sales falls under the 15-minute no-entry rule).
- *Not yet seen:* the template picker. Fallback: a list of Ikram's templates with preview.

### 2.7 Notebook (seen)
Three columns: folders (All notes, Favorites, Trade Notes, Daily Journal, Sessions Recap, My notes, Backtesting: one note per backtest session, 0027) · note list with search · editor. A trade note shows a header strip with key stats and a **View trade details** button. Ikram's own star table (Star, Result, Reason) is the default review template. *Built in 4E-i (28 Nov 2026):* plus your own folders and Trash; a trade note shows its figures, the stored grade and then your note; Daily Journal and Sessions Recap read the day journal (nothing copied); templates are yours, and the star table (as plain lines), the memo and the full review are London/NY FX templates you add in one click; Notebook → Templates sets each folder's default.

*Less repetition (design plan step 5, Ikram 25 Dec 2026):* Daily Journal and Sessions Recap are one **Daily** folder, because both read the same entry: a day shows its plan and, once closed, its Close review. Trade Notes counts only the notes you wrote; its list still shows every trade.

### 2.8 Reports (seen)
Tabs: **Performance · Calendar · Edge ▾ · Compare · Monthly recaps · Tools ▾.** TradeZella keeps a separate Overview; Chartemis joined it to Performance (Ikram, 25 Dec 2026).
- **Performance (Ikram, 25 Dec 2026):** one page, top to bottom: the net result with best, lowest and average month, six headline figures, a Net / Gross choice in $ and %, for the lead figure and the average trade (the rest says it is net); two charts with a metric picker, "+ Add metric" and Day / Week / Month; then **More statistics**, a two-column table. A figure in the headline isn't repeated below. The largest win, loss and days link to their trades. Old Overview links open it.
- **The statistics table:** *UI upgrade PR 4 (Ikram, 10 Dec 2026):* the rows sit under four headings, **Result, Trades, Days, Risk**; how a figure is worked out lives in its (i) tip, not in the row; "Average realized R" is dropped (the same figure as expectancy).
- **Report row (Ikram, 24 Dec 2026; replaces the left nav of PR 4):** one row of tabs over the report, wherever the page has 768px of room: Performance · Calendar · Edge ▾ · Compare · Monthly recaps · Tools ▾. A drop-down names the open report when it is one of its own ("Edge: Day & time"). Narrower than that it is one "Report: …" picker. Export PDF is the last item in the page toolbar.
- **Reports ▾ → Tags:** one tab per tag category (Trend, Setups, Execution Window, News, Point of Interest, Premium/Discount, Session, Mistakes). Each tab: four headline cards (best performing, least performing, most active, best win rate), two charts with metric pickers, a Summary table (Win %, Net P&L, Trade count, Avg daily volume, Avg win, Avg loss) and a **Cross analysis** grid of tag against symbol with Win rate / P&L / Trades toggles.
- **Compare:** two filter groups (Symbol, Tags, Side, Trade P&L, start/end date) and **Generate report**. *Chartemis (5D, 30 Nov 2026):* each group takes the whole Filters panel and its own date range, kept in the URL; the header's filters don't apply there.
- *Chartemis (Ikram, 25 Dec 2026):* Tags lists only your own tag categories, then Mistakes. Model, Execution window and Session lead to Models and rules and to Day & time, which now has a Sessions and an Execution windows section.
- **Rules vs results:** the rows are split by result, so it shows no win rate, profit factor or "best win rate" (Ikram, 25 Dec 2026).
- **Models and rules:** a rule's cost sits on one line with its kept and missed counts; a cost at or above zero carries an (i) saying it is luck, not an edge (Ikram, 25 Dec 2026).
- **Calendar (Ikram, 25 Dec 2026):** the month with its weekly results first, then the year with only the months that have trades. No charts or statistics; those are on Performance.
- **Monthly recaps (design plan step 6, Ikram 25 Dec 2026; was Recaps & Insights):** a table of the finished months (month, created, accounts, dates, trades, viewed ✓). Each recap is computed, no AI: win rate and average R by model and setup, rule breaks, recurring mistakes, insights and Fix this first. The week has one page, the **Weekly review**: it holds what the weekly recap had (results by model and setup, insights) and one line on what changed since the week before (net R, Discipline score, the rule you watched). Old weekly recap links open that week's review.
- *Not yet seen:* the Reports ▾ dropdown list and the News, Premium/Discount and Session tabs. Same layout as the other tag tabs.

### 2.9 Strategies (seen in part; Chartemis: Models)
**Superseded by Phase 3R (25 Nov 2026):**
- users have unlimited models, and SLQ, Traditional SMC and SMC 2.0 are templates;
- rules are edited inline on the Rules tab as groups of one-line rules (Check, Hard rule, Info; groups may be graded sections), with autosave;
- each graded trade keeps a snapshot of its rules, and there is no draft, publish or diff;
- the wireframe is in `docs/research/ux-review.md` §6.1.

Since 3R-i-c the real first visit to Models is the template gallery with the London/NY FX setup. The 3B–3C text below describes what was built before that.

Chartemis has no Core Playbook: SLQ, Traditional SMC and SMC 2.0 are one model each, labelled **Models** in the UI (Ikram, 21 Nov 2026). Editing a model starts a draft; publishing creates a new version and shows the change as a diff to copy into the docs (Q98).
Before any trade, the real Models list is the Gate D empty Models screen ("Your models", three rows, one next step), and a model's page keeps the approved layout with every figure "—" (Phase 3B).

Grid of strategy cards (name, colour, win rate, net P&L, PF, trades). Detail page: Overview (stats) · Rules (groups, outcome scope; Chartemis adds Models, Rubric, Automatic fails, Taxonomy) · Executed trades · Missed trades · Notes · Versions.

### 2.10 Progress Tracker (seen)
Year heat map top; today's rules grouped Prepare / Trade / Reflect with check states; follow-rate per rule; streak and perfect days.

*UI upgrade PR 4 (Ikram, 10 Dec 2026):* one **Discipline** card leads: the streak as the hero, today's score, and the **30-day average** (the average day score over the 30 days before today, with a sparkline of those days; days with nothing decided are left out). Best streak and perfect days sit small beneath. The heat map starts at your journal start. Rule conditions carry an (i) tip, never a dotted underline. The Dashboard's Progress card shows the same 30-day average under today's score. No coaching line.

*Less repetition (design plan step 5, Ikram 25 Dec 2026):* the period score and the Trend dots are gone; the streak card holds the 30-day average. Today's checklist, the heat map and each rule's streak and compliance stay.

### 2.11 Settings (seen)
**Tidied (design plan step 4, Ikram 25 Dec 2026):** the Trading page is gone, because the breakeven threshold is set on each account (Accounts → Edit). Import history sits under the form on Import. Old links to both still work. Every page that saves as you go says so in the same place, the first line under the title, with the same words (Saving…, Saved) and Undo at its right.

Left rail (icon-only when collapsed): Profile, Notifications, Accounts, Trading, Rules & Fees, Notebook, Content, Logs, Connections. Page content is a centred column about 700px wide.
- **Trading:** breakeven threshold. TradeZella uses $ or % from/to (Ikram's is $0 to $0, so a −$3 trade counts as a loss). Chartemis uses **±0.1R**, in R, so it scales with each trade's risk.
- **Rules & Fees:** two tabs. *Take profit / stop loss* default rules apply **only to newly imported trades**; Chartemis adds "re-apply to selected trades". *Commissions & fees*: a rule per account and instrument (or all symbols) with Commission and Fee amounts; Chartemis adds a **per-lot mode** because TradeZella's only mode is per execution.
- **Content → Tags:** *(Superseded by Phase 3R, 25 Nov 2026: one tag library edited directly, with no taxonomy versions and no Q110 locks; "pick one" is set per category. The text below describes what 3C-ii built.)* table of Name, Category, Description, Used count, with search, category filter, Add tag, Reset tags. Ikram's tags carry playbook descriptions; show them as tooltips everywhere a tag appears. Chartemis replaces Add tag / Reset tags with **Edit tags**: a draft, then Publish with a diff and Copy for the docs (Q98), plus a **Versions** tab. Model, Execution Window and Session are read only, and so is the playbook's tag structure (Q110); a renamed tag keeps its identity across versions (Q103). Used counts read "—" until trades exist.
- **Logs (Chartemis: Import history)**, **Notebook (templates)**, **Connections (V2: cTrader API)**.

### 2.12 Sign-in
Single Google button; full-bleed signature screen (section 6).

## 3. Data-integrity rules (found by checking TradeZella against Ikram's real trade)

The 12 Oct EUR/USD trade (a 5★ win) exposes defects Chartemis must not inherit. Each rule becomes a unit test in `packages/core` and a visible flag in the UI.

| What TradeZella showed | Rule for Chartemis |
| --- | --- |
| Stop loss field equals the entry price, so Trade risk, Planned R and Realized R all show "--" | A stop must sit on the loss side of entry. Equal or wrong side is rejected. R is never blank: no stop, no R, and the trade carries a visible **No stop** flag |
| Target field (1.12118) differs from the target in the review note (1.12090) | One source of truth for stop and target: the trade fields. The review note reads them, it does not re-type them |
| MFE 1.1195 on a long that exited at 1.12086 (MFE below the exit) | Validate: for a long, MFE ≥ max(entry, exit) and MAE ≤ min(entry, exit) (reverse for shorts; widened from "MFE ≥ exit, MAE ≤ entry" by Ikram, 26 Nov 2026, Q6; checked against **every fill**, Q129, 27 Nov 2026). On failure show a **data-quality flag**, not a number; a typed value that fails can't be saved (Q128) |
| Running P&L begins near −$1,000 one minute after entry, though the stop was about $592 away, and swings about $1,850 on a $1,120 gross move | Compute running P&L from the fills (and from the price feed once there is one, V2). First point ≈ minus costs, last point = net. Add a reconciliation test |
| "Adjusted cost $1,792,256" | Do not show |
| "$" in front of forex prices | Show plain prices in mono |
| Breakeven $0 to $0 | ±0.1R |

**R is after costs.** Using the note's levels (stop 3.7 pips, $160 per pip, $592 risk): gross ≈ 1.89R, net of $80 commission ≈ 1.76R. At a 3.7-pip stop, commission is about 0.14R, which is why every R figure is net.

## 4. Where Chartemis deliberately differs from TradeZella

| TradeZella | Chartemis | Why |
| --- | --- | --- |
| P&L is the headline metric | R is the default, with $ · % · pips · privacy | Grade execution, not outcome |
| Mistakes tab ranks tags by P&L (so `market chased` and `pre-target exit` look like the best performers) | Show each mistake's **cost in R against the rule-followed outcome** | Lucky wins hide rule breaks |
| Tag stats show win rate on 1–4 trades with no warning | Show the trade count on every figure and grey out any figure under about 10 trades | Small samples mislead |
| Execution Window and Session tagged by hand | **Derived** from the open time: hourly labels from the taxonomy (`7 - 8am` … `3 - 4pm`), shifted one hour earlier in DST-mismatch weeks per `audit_rubric.md` §4, and `london` / `new york` from the session definitions | Removes manual tagging and DST errors |
| 5-point star rating, free-text review | Five-star **rubric** per model with pass/fail and a reason per star; automatic fails as a separate flag | Rubric is the product |
| AI market sentiment, auto-tagger, AI recaps | None in V1; recaps are computed | Predictable and auditable |
| Five-face mood picker | 1–10 mood, sleep, confidence plus one emotion tag per trade | Finer signal for review |
| Stop and target are optional free entry | Pre-filled from the cTrader file; **No stop** flag when missing | R depends on it |
| Calendar weeks start on Sunday | Weeks start on **Monday** (UK convention); the week column counts trades | UK trading week |
| Strategy tab = rule checklist | Model, rubric, automatic fails, rule checklist, versioned (old reviews keep their original criteria) | Reviews stay honest after rule changes |
| Session timer and Stop trading next to the date | In the Today bar, with the Prepare → Grade → Close stepper (Ikram, 23 Nov 2026; Today since 26 Nov; no bow or moon since V1.1 P1-1) | The session's state and controls stay together |

## 5. Visual system

### 5.1 Colour (Variant C calibrated palette, Ikram 18 Dec 2026; values in `docs/master-plan.md` §3 and `tokens.json`)
- Background: **flat**, near-neutral (Midnight `#0A0F1A`; Marble `#F2F4F7`). No gradient, no veining (`docs/research/v1-trader-review.md` §2.4).
- **Design refresh Phase 1 (Ikram, 7 Dec 2026) & Variant C (18 Dec 2026):** a **brass** token (Midnight `#DDBB76`, Marble `#89631F`, 3:1 on every ground, never text) marks only the **hunt line** (the cumulative R curve, 2.5px, with the logo's arrowhead at its end) and the active nav item's edge. The shell follows the theme (light in Marble). Heat map, Discipline, score bars and selected controls stay as before (moonlight, ink). The account balance line is ink. Labels are sentence case (no all-caps micro labels).
- Surfaces separate by elevation plus a 1px `--ct-hairline` edge on `card-surface` and floating overlays (`D1`, Midnight `#253044`, Marble `#E1E6ED`). Nested panels use `card-well` (raised fill, no competing card border). Control outlines use `--ct-control-border` (≥3:1 on every ground).
- Primary (the one action, active nav): **brass** `#DDBB76` on Midnight, **ink** `#0F1626` on Marble. Focus ring: brass `#DDBB76` on Midnight, **moonlight** `#365EB5` on Marble, so focus never looks like an ink selection. Brass on Marble is the bronze accent only (achievement, ornament). Never decorative fills, never for profit.
- Data colours: laurel / terracotta for gain / loss, crimson (rose / wine, off the red–green axis) only for rule breaks, ochre for warnings, moonlight for info, execution stars and session highlights. Always paired with a sign or label.
- **Warnings (Ikram, 7 Dec 2026):** warning text is ordinary foreground text with an ochre ⚠ (`text-warn`), never ochre words. Ochre stays only where the colour carries the meaning: icons, outlines, the invalid-field border and amber chips. Amber chips (Mistakes tags, warning flags) are ink text on an ochre tint with an ochre edge (`chip-warn`). Marble ochre is `#945700`.
- Check every chart palette for contrast against its surface and colour-blind separation before shipping.

### 5.2 Type
| Voice | Font | Use |
| --- | --- | --- |
| Logotype | Cinzel 600, tracking +8% | The wordmark only (V1.1 P1-1, 5 Dec 2026). Never for titles, numerals, slogans, tables or P&L |
| Interface | Inter, tabular figures, for titles and figures alike (Variant C §B, Ikram 18 Dec 2026) | Everything else. Page titles 26/34 semibold −1% (`page-title`), section headings and the trade title 20/28 semibold (`section-title`), the one hero numeral per screen 40/48 (`kpi-hero`), KPI numerals 30/36 (`kpi`), supporting figures inside a card 20/28 (`figure`), card titles 16/24 (`card-title`), body/interface text 14/20 (`body`), labels and table headings 13/18 (`label`), Notebook prose 16/26 with 20/28 section headings |
| Instrument | JetBrains Mono | Prices, steps (pips, ticks, points), sizes |

### 5.3 Shape, spacing, density
Radius by role (Variant C §B, Ikram 18 Dec 2026): **12 panels** (cards, dialogs; `radius-panel`) / 12 menus and popovers / 8 controls (10 on mobile touch inputs) / 6 chips. Controls follow the compact Option B scale (Ikram, 19 Dec 2026; it replaces the Variant C §B control heights): desktop inputs and selects 32px (`tabular-nums`), primary action 32px, secondary, outline and ghost 30px, toolbar and icon buttons 28px, table actions 26px, content tabs 44px with 2px primary underline, textareas 112px minimum; mobile (`< 640px`) and coarse pointers enforce 44×44px interactive hit targets and 16px input text. Every figure keeps its own card, the hero included. 4-pt spacing grid. 20px card padding, full-width dashboard with 24px gutters.

*Touch (readiness plan 4.2, 22 Dec 2026):* on a touch screen every button, switch and link answers a 44px finger, drawn at its own size (`globals.css`); nothing answers less than 24px. A table that scrolls sideways fades at the edge that hides more. Grids of days (the calendars and the heat map) are marked `data-dense` and left out.

### 5.4 Charts
Recharts or visx with a shared theme: 2px lines, gold cumulative line + fading area, 4px rounded bar ends with 2px gaps, grid at 6% opacity, crosshair + tooltip on every chart. Trade chart (V2) shows clear execution markers.

**Design refresh Phase 3 (Ikram, 8 Dec 2026):** daily bars have 3px ends, a firmer zero line, and only the best and worst days carry their figure (one more grid step below when the worst day reaches the floor). Calendar days are tinted by size: laurel or terracotta at 16–40% (the month's biggest |R|, never under a 2R scale, sets the top), ink text with a sign, no outline; breakeven keeps its dotted outline; the week column keeps its sign colour.

**UI upgrade PR 4 (Ikram, 10 Dec 2026):** the drawdown line is quieter than the hunt line (1.5px at 75%, half the area), so the curve that matters leads. Calendar days with no trades have no fill, only the hairline grid. Challenge cards list balance, target, floors and trading days as plain 20px figures, five across in the Dashboard strip (two across on the account page, under its hero); a floor that is clear carries no chip, only an exception (limit hit, needs open P&L) does.

### 5.5 Motion
150 ms ease-out for UI; no count-up on figures (a number that moves on its own reads wrong at first glance; V1.1 P0-4, 4 Dec 2026); skeletons shaped like the content. `prefers-reduced-motion` disables all of it.

**One motion moment per screen (design refresh Phase 4, Ikram 8 Dec 2026).** Charts are still; only these move, once each, and all are off under reduced motion:
- **The hunt line draws in:** the cumulative R curve (Dashboard, Reports, a backtest session's Stats) is revealed left to right in 600 ms on a steady pen curve (`--ease-draw`), and the arrowhead settles at its end. No other chart animates.
- **Grade:** Save stamps the verdict (scale 1.04 → 1, 150 ms; the panel waits 160 ms before moving on), the next trade slides in (fades on a phone), and the bar's graded count gets its tick. Only after a save, never on a first visit or a reload; not in a session's grading drawer, which has its own motion.
- **Earned moments:** emptying the grading queue, and closing a day with all three steps done, pass one brass sweep across the card (1 s); it leaves no brass behind. The A+ laurel keeps its shimmer.

### 5.6 Icons
Lucide at 1.5px stroke for UI. Two custom Chartemis glyphs on the same grid are in use: the crescent-and-arrow (logo) and the laurel (A+). The meander, moon phases, column, owl and bow stay in `glyphs.tsx` for `/lab/system` only (V1.1 P1-1, 5 Dec 2026).

## 6. Signature moments (V1.1 P1-1, Ikram 5 Dec 2026: mythos is the logo and the A+ marker only)

| Moment | Treatment |
| --- | --- |
| Logo | Crescent moon pierced by a gold arrow; clean SVG at 16, 24, 32, 64 px; Cinzel wordmark |
| Sign-in | One card on the Midnight ground: the logo, the Inter headline "The anatomy of a perfect trade.", one plain line and a single Google button. No constellation or star field |
| Today | The Prepare → Grade → Close stepper with "N of 3 done". No bow or moon. Closing a day with all three done passes one brass sweep across it (§5.5) |
| Streak | **One discipline streak** (audit P2-1, Ikram 9 Dec 2026; replaces the perfect-day and journaling streaks): Mon–Fri days closed in your journal with every rule kept, a journaled no-trade day included; a missed rule or an unjournaled trading day starts it again; today counts once closed. Inter numeral, the best streak beside it, and a quiet bronze laurel with "N-day mark" at 5, 10, 25 and 50 days. No confetti, no motion |
| Rules kept, process vs outcome | No letters (Ikram, 11 Dec 2026; feature-parity "Process vs outcome"; replaces the 10 Dec letter grades). A graded trade shows the **rules kept**, "4/5" (sections) or "9/10" (rules), in semibold ink; a rule break adds a crimson ✕ and turns the figure crimson; a textbook trade keeps the A+ laurel beside it; "Disc." beside a discretionary trade. The trade page's grade card adds a quiet **outcome chip**: Earned win, Good loss, Lucky win (with an ochre ⚠), Earned loss, or "Kept / Broke rules, breakeven". The Dashboard Scores card shows one figure, "% within the rules · of N", then a 2×2 of Earned win · Good loss / Lucky win · Earned loss, each with its count and net R, and one muted breakeven line; discretionary trades are counted apart. Used in tables, day cards, the Notebook, the backtest session list, the trade page and the grading panel (the laurel only) |
| A+ review | Laurel wreath on the trade and in the trade log for a 5/5 review with no automatic fail, no unresolved No stop or Data quality flag (Q17, Q80), and risk checked and within the cap (Q120); a Mistakes tag does not block it (Q79); the FRVP A+ modifier is a plain label and earns no laurel; one brief gold shimmer |
| Discipline score | One bar per section with its full name and pass rate (design refresh Phase 3, 8 Dec 2026; was a pentagon radar); review lists name sections, never numerals (reverses Q28) |
| Insights | A plain lightbulb (Lucide) in moonlight marks automatic insights |
| Empty states | A plain message + one action (no column, no slogan: Q20) |
| Loading | Arrow-in-flight loader (the logo's arrow) + "Patience in the hunt. Precision in the strike." |
| Session indicator | A clock and the session's name in the top bar; the next open in the tooltip |

Everything else uses no ornament. Labels stay plain.

## 7. How to work (design in code)

1. Screenshots live in `design/reference/tradezella/` (see its README). They are the layout authority.
2. Build tokens and components first (`/lab/system`).
3. Build each screen at `/lab/<screen>` with the fixture month in `docs/design/fixtures.md`; no database.
4. Capture both themes with the Playwright script into `design/screens/`, place each next to its TradeZella reference, run the `ui-reviewer` subagent.
5. Ikram reviews on the Vercel preview. Gate D = Ikram approves every `/lab` screen.

## 8. Acceptance checklist per screen
- [ ] Layout matches the TradeZella reference region for region (or the section 4 difference is applied)
- [ ] One clear hero; nothing else competes
- [ ] Gold only for action, active, focus or achievement
- [ ] Every number tabular; prices in mono; win/loss has sign + colour
- [ ] R is net of costs; no blank R without a visible reason
- [ ] Any tag statistic shows its trade count; under ~10 trades is greyed
- [ ] Both themes pass WCAG AA (text 4.5:1, UI 3:1)
- [ ] Charts use the shared theme; tooltips on hover
- [ ] Mythos appears only if this screen is in section 6
- [ ] Reduced motion respected; keyboard reachable; focus visible

## 9. Still to capture (does not block the build)
Dashboard Filters (Tags, Day & Time, Strategy, Insights) · Today template picker · Reports ▾ list and the News, Premium/Discount, Session tag tabs · the First Import report body.
