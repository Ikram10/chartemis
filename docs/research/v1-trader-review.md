# Chartemis V1: trader and product-design review

4 Dec 2026 · Read-only audit after Phase 6 · No app code or migrations changed.

**Who wrote this:** an intraday prop-firm trader's view (FX and indices, TradeZella, Edgewonk, TradingView, cTrader every day) paired with a product designer's view (Linear, Stripe, Vercel, Whoop).

**What was looked at:**
- the 1,576 captures in `design/screens/` (all regenerated today, 4 Dec, at 1440px, plus the 2560px ones), both themes;
- `apps/web/src/app/globals.css` and the components under `apps/web/src/components/`;
- the local production build at 375px (lab Dashboard and Grade), since no mobile captures exist;
- the four workflows below, walked on the lab twins of the live pages (`/lab/app-shell/*`) and the lab screens.

**Not covered:** the real app with real data on staging (it needs a sign-in). The lab twins use the same components, so the findings carry over.

**How to read it:** each problem comes first, then its fix. Section 6 ranks the work: P0 (do first), P1, then Defer to V2.

---

## 1. Executive verdict

**The engine is institutional-grade. The surface is still an engineering V1.**

The maths, the separation of live and backtest, and the rule system are better than TradeZella's and on a par with Edgewonk's. A serious prop trader would trust the numbers. They would not yet *enjoy* the app: it reads as careful, dense and wordy, not fast and confident.

### Already institutional-grade

| Area | Why a pro trader would trust it |
|---|---|
| R after costs, breakeven ±0.1R, no-stop = no R | Most journals get this wrong. Chartemis refuses to invent R and says why. |
| Per-trade rule snapshots | Editing a model never rewrites history. Edgewonk can't promise this. |
| Rule cost in R and mistake cost against clean trades | This is the single best analytical idea in the app. TradeZella ranks mistakes by P&L, which rewards lucky rule breaks. |
| Prop buffers in money **and** R, the binding limit named | "5.0R left today" is the number a funded trader actually needs at 07:00. |
| Live vs backtest by trade number, rule drift, friction offset | No retail journal does this properly. The rule-by-rule drift table is a genuine edge finder. |
| Import preview | De-dupe, closes joining positions, "initial stop needed" per row, row totals checked. Better than TradeZella's. |
| Small-sample honesty | Counts on every figure, greying under 10 trades. |
| Keyboard grading (`A`, `1–9`, `S`, `E`, `Enter`) and the backtest entry row (`B`/`S`/`N`/`Enter`) | The right instinct for speed. |
| Models editor (`/models/<slug>` Rules tab) | Linear-quality: inline, autosave, Undo, kept and cost columns per rule. |

### Still feels like an engineering V1

| Problem | What a trader feels |
|---|---|
| **Words everywhere.** Most cards carry one or two permanent explanatory sentences ("Figures count the 12 rule-following graded trades; 2 discretionary and 1 to grade are apart.") | "I'm reading a spec, not a tool." Helper text is written for the auditor, not the trader. |
| **Every figure is equally loud.** Overview is a 40-row table with no priority; Reports has 9 nav items plus a second tab row. | No answer to "what should I look at?" |
| **Big empty panes.** The trade page's right pane is a "needs price data" placeholder; Progress leaves half the page blank; Settings is a 700px column on a 1440px screen. | Looks unfinished on a trading monitor. |
| **Too many outlined controls.** `--control-border` is muted at 88%, so every input, select and Met/Missed/N/A group has a strong outline. The grading panel is a wall of boxes. | Visual noise; nothing reads as the next action. |
| **Gold sidebar "Add trade" competes with every page's own primary action.** | Two primaries on most screens. |
| **Theme tells two stories.** Cinzel wordmark, bow constellation, laurels, Roman numerals, marble veins: a museum. The data area: a Bloomberg-lite dashboard. | The brand doesn't match the job. |
| **Mobile is broken.** At 375px the Dashboard is 606px wide (sideways scroll) and the expanded sidebar covers a third of the screen; the Grade footer takes half the viewport with one word per line. | A trader checking buffers on the phone before London can't. |
| **KPI count-up.** A 600ms count-up means the first glance is wrong: my 375px capture caught the Net R card at +9.64R and win rate at 38% (final: +10.57R, 42%). | Numbers that move on their own feel untrustworthy in a P&L tool. |

**One line:** keep the engine and the information architecture; replace the skin, cut the words by half, and give every screen one obvious next action.

---

## 2. Brand and colour system

### 2.1 Honest critique of the current theme

| Element | Verdict | Why |
|---|---|---|
| **Name "Chartemis"** | Keep | Memorable, ownable, says "charts" and "hunt". It needs no mythology to work. |
| **Cinzel** (wordmark, streak numeral, sign-in headline) | Retire from the product; keep at most in the logotype | Roman inscriptional caps read "law firm", "wine label", "museum". All-caps serif next to tabular Inter figures looks like two products. The sign-in headline in caps ("THE ANATOMY OF A PERFECT TRADE.") is hard to read and feels costume-like. |
| **Midnight `#0B1026`** | Too saturated | A strong blue cast tints every grey, makes green and red figures look muddy (laurel `#6FA07A` reads olive) and fatigues the eye over a 6-hour session. Pro platforms (TradingView, cTrader, Bloomberg's modern UI) sit near-neutral (≤ 4% saturation). |
| **Marble `#F5F1E8` + cream surfaces `#FFFCF5`** | Retire | Cream plus brown gold looks "parchment". It lowers the apparent contrast of data colours, and the veining (3%) shows as stray diagonal lines across forms (visible on Add trade, Risk, Import). |
| **Bronze / gold primary (`#C9A55C` dark, `#7A5B22` light)** | Keep a brass accent only in the evolution option (B); never as both brand and CTA plus achievement | The dark gold CTA is fine; the light-theme brown `#7A5B22` CTA reads as a disabled or "vintage" button. Gold also marks achievement, focus and the cumulative line, so it means four things. |
| **Laurel / terracotta for win / loss** | Replace | Desaturated, earthy hues lose against a saturated navy; the light-theme terracotta `#A24A30` and crimson `#7E1D2E` are close in hue, so "loss" and "rule break" blur. |
| **Crimson for rule break** | Keep the idea (a separate hue from loss), change the hue | A rule break must not look like a losing trade. Use a hue off the red–green axis (violet or magenta). |
| **Mythos moments** (bow, moon phases, laurel, owl, column) | Cut to two: the logo mark and the A+ marker | The moon-phase session indicator is clever but cryptic ("London Lull" with a half moon). The bow on Today and the constellation on sign-in add nothing a trader uses. |
| **Roman numerals I–V** | Replace with "1–5" or the section name | They make a trader translate before reading. |
| **Slogans in page headers** ("Trust the data. Execute the edge.") | Remove from headers (decided by Ikram, 4 Dec 2026; P0-5) | They take a line under every Dashboard and Reports title and say nothing. Keep one slogan, on sign-in or marketing. |

### 2.2 Shared rules for every option below

- **Type:** Inter (or Inter Display for titles ≥ 24px) with `font-variant-numeric: tabular-nums` on every figure; **JetBrains Mono** (or Geist Mono) only for prices, pips and lots. No serif in the product. Titles 22/28 semibold −1.5%; KPI 28/32 semibold; the one hero 36/40; labels 12/16 medium; table 13/20.
- **Borders:** a 1px hairline (`border`, about 1.25:1) separates cards and table rows; a stronger **control border** (≥ 3:1, WCAG 1.4.11) appears **only on inputs at rest**, never on segmented controls, chips or toggles (those use a filled track).
- **One primary CTA per screen.** Primary = solid; everything else ghost or subtle (filled `raised`, no outline).
- **Semantic colours do one job each:** gain, loss, warning (ochre/amber: limits near, data quality), **breach** (rule break, automatic fail, limit hit: off the red–green axis), info.
- **Motion:** 150ms ease-out for hover, press, tab and popover; no count-up on figures; charts may draw in once (300ms) and never on filter changes.
- **Elevation:** dark themes separate by surface lightness (bg → surface → raised, about +3% L each); light themes by a white card on a 2%-grey ground plus a hairline, no shadows except popovers.

All hex values below were checked for contrast against their own `surface` (script: WCAG 2.1 relative luminance). Text pairs meet 4.5:1 and control borders 3:1.

### 2.3 Option A: **Graphite Terminal** (dark-first; TradingView meets Linear)

Neutral graphite, white CTA in dark (Vercel style), one cool "moon blue" accent for focus, active and selection only. Reads as a professional terminal; the most flagship-commercial of the three.

| Token | Dark | Light | Contrast on surface (dark / light) |
|---|---|---|---|
| background | `#0A0B0D` | `#F7F7F8` | fg/bg 16.3 / 17.8 |
| surface (cards) | `#111317` | `#FFFFFF` | — |
| raised (popovers, filled controls) | `#181B21` | `#F1F2F4` | — |
| border (hairline) | `#23272E` | `#E4E6EA` | 1.24 / 1.25 |
| control border (inputs only) | `#5F6673` | `#868D99` | 3.2 / 3.3 |
| foreground | `#E8EAED` | `#0E1014` | — |
| muted text | `#8F96A3` | `#5C6370` | 6.3 / 6.0 |
| **primary CTA** (bg / text) | `#F2F3F5` / `#0A0B0D` | `#0E1014` / `#FFFFFF` | 17.7 / 19.0 |
| accent (focus ring, active nav, selection) | `#7B93FF` | `#3D5AFE` | 6.6 / 5.1 |
| gain | `#3DBE8B` | `#0B8253` | 7.9 / 4.9 |
| loss | `#F2626B` | `#D3343F` | 6.0 / 4.8 |
| warning | `#E8A23A` | `#A35F00` | 8.6 / 5.0 |
| breach (rule break, auto fail, limit hit) | `#B98CFF` | `#7A3FD1` | 7.3 / 6.1 |
| info | `#6FB3F2` | `#1F6FC0` | 8.3 / 5.1 |

- **CTA:** solid white (dark) or ink (light), 32px tall, radius 6, 13px semibold; hover lowers to 92% opacity in 150ms; focus = 2px accent ring offset 2px.
- **Chart:** cumulative line in `foreground` at 90% with a 12% area fill; bars in gain/loss; the accent never carries data.
- **Brand:** the crescent-and-arrow mark redrawn as a single-weight monoline in `foreground`; wordmark in Inter Display semibold, tracking −2%, sentence case ("Chartemis").
- **Trade-off:** loses the warm identity entirely; looks like a peer of TradingView and Linear (that's the point, and the risk).

### 2.4 Option B: **Midnight Brass** (evolve the current identity) · *decided 4 Dec 2026, built in P0-1*

*As built (P0-1):* the light gain, loss, warning and breach values were darkened from the first draft so they pass on every ground, raised included (`src/lab/contrast.test.ts`). In the light theme the primary (buttons, focus ring, active nav) is ink; brass stays as the `bronze` accent.

Keeps the navy-and-gold DNA but takes the blue cast out of the greys, makes brass the one action colour, and replaces Marble's cream with a cool white. Lowest migration cost (token values change, token names stay), keeps brand equity, and fixes the contrast and noise problems.

| Token | Dark | Light | Contrast on surface (dark / light) |
|---|---|---|---|
| background | `#0A0E19` | `#F5F6F8` | fg/bg 15.9 / 16.7 |
| surface | `#111726` | `#FFFFFF` | — |
| raised | `#182032` | `#EEF0F3` | — |
| border (hairline) | `#232C42` | `#E1E4EA` | 1.29 / 1.27 |
| control border (inputs only) | `#5F6B86` | `#8A92A1` | 3.4 / 3.1 |
| foreground | `#E7E9EE` | `#0F1626` | — |
| muted text | `#8D96AA` | `#566074` | 6.0 / 6.3 |
| **primary CTA** (bg / text) | `#D8B36A` / `#0A0E19` | `#0F1626` / `#FFFFFF` | 9.7 / 18.1 |
| accent (achievement, ornament; `bronze` token) | `#B8975A` (brass) | `#8A6A3A` (brass) | 5.9 / 4.4 (UI, 3:1 needed) |
| gain | `#4FB98A` | `#12734F` | 7.4 / 5.6 |
| loss | `#EE6A5E` | `#B53A27` | 5.8 / 5.6 |
| warning | `#E9A23B` | `#834B00` | 8.3 / 6.8 |
| breach | `#F28AB3` (rose) | `#9E1F54` | 7.7 / 7.3 |
| info | `#86A6F0` | `#2F58B8` | 7.4 / 6.5 |

- **CTA:** dark theme = solid brass with near-black text; light theme = **ink** (`#0F1626`) with white text, brass only on the focus ring and active underline. That removes the brown "vintage" button.
- **Gold budget:** CTA, focus ring, active nav (a 2px brass bar, not a filled pill), the A+ marker. Nothing else. The cumulative line moves to `foreground`.
- **Background:** flat (drop the gradient and the veins).
- **Brand:** the crescent-and-arrow mark stays (brass on dark, ink on light); wordmark in Inter Display semibold, sentence case. Cinzel retired. *(Decided 5 Dec 2026, Ikram: the Cinzel wordmark stays, Cinzel nowhere else; the rest as written.)*
- **Mapping:** `--ct-laurel` → gain, `--ct-terracotta` → loss, `--ct-crimson` → breach, `--ct-ochre` → warning, `--ct-moonlight` → info, `--ct-bronze` retired (use muted or accent). Rename the tokens in a second step, so step one is a value-only change in `globals.css` and `docs/design/tokens.json`.

### 2.5 Option C: **Paper & Ink** (light-first; Stripe docs meets a broker statement)

Warm-white paper, ink-black CTA, no brand hue at all, and a **colour-blind-safe blue / orange** P&L pair (about 8% of male traders can't separate laurel from terracotta reliably). Distinctive in a market full of dark-neon dashboards.

| Token | Light (default) | Dark | Contrast on surface (light / dark) |
|---|---|---|---|
| background | `#FBFAF7` | `#121211` | fg/bg 17.7 / 15.6 |
| surface | `#FFFFFF` | `#1A1A18` | — |
| raised | `#F4F2ED` | `#22221F` | — |
| border (hairline) | `#E6E2D9` | `#2E2D29` | 1.29 / 1.26 |
| control border (inputs only) | `#8E897E` | `#6E6A62` | 3.5 / 3.2 |
| foreground | `#141413` | `#ECEAE4` | — |
| muted text | `#5F5C55` | `#9C988F` | 6.7 / 6.1 |
| **primary CTA** (bg / text) | `#141413` / `#FBFAF7` | `#ECEAE4` / `#121211` | 17.7 / 15.6 |
| accent | none (ink) | none (paper) | — |
| gain | `#1F5FD1` (blue) | `#6FA3FF` | 5.8 / 6.9 |
| loss | `#B8500A` (orange) | `#F08C3C` | 5.0 / 7.1 |
| warning | `#8F6A00` | `#E3C04A` | 5.0 / 9.9 |
| breach | `#A3238F` (magenta) | `#E07BD0` | 6.6 / 6.6 |
| info | `#3F6FA8` | `#8FB4E0` | 5.2 / 8.1 |

- **Trade-off:** blue/orange P&L breaks traders' green/red habit; offer "Classic green/red" as a display setting. Weakest "night trading" feel, so it suits a light-first audience (review and analytics) more than live-session use.

### 2.6 Recommendation

**Decided (Ikram, 4 Dec 2026): Option B, Midnight Brass**, for the P0-1 token change.

**Option B (Midnight Brass) now**, with a **"Colour-blind P&L" setting** borrowed from C (gain `#1F5FD1`/`#6FA3FF`, loss `#B8500A`/`#F08C3C`). Value-only token change first (P0), then retire Cinzel, veins, gradient and the extra gold uses (P1; decided 5 Dec 2026: Cinzel stays in the wordmark only). Revisit A if user research shows the brass still reads "luxury" rather than "tool".

---

## 3. Cross-app layout and UX polish

### 3.1 Desktop whitespace balance

| Where | Problem | Fix |
|---|---|---|
| Settings (all pages) | Content is a 700px centred column; on 1440px about 45% of the width is empty, and long rows (Risk's drawdown sentence) wrap awkwardly. | Two columns from `xl`: settings form (max 640px) + a **sticky summary rail** (320px) showing what the setting does in numbers ("1% of $104,987 = $1,049.87 per trade · 0.5% discretionary = $524.94"). |
| Trade page | Right pane is a "Trade chart needs price data" placeholder above a drop zone; the left column scrolls for 3 cards. | Until V2: put **Executions + Running P&L** in the right pane top, **screenshots gallery** below it, and the note editor beside Stats. No placeholder for a feature that isn't coming this version. |
| Progress | Three small cards stacked left, today's rules in a tall middle card, heat map in the right third with empty space below it. | Row 1: streak hero + period score + today's score as one KPI strip. Row 2: today's rules (left, 40%) + heat map widened to the full year (right, 60%). Row 3: current rules table. |
| Dashboard calendar | 5–6 week rows at about 150px each; empty weeks (23–30 Nov) take 300px; week 1 has one cell (1 Nov) at full height. | Cell height 84px; collapse future weeks to a 32px row; move the calendar to row 2 beside the cumulative curve (it's what traders look at most). |
| Grade | Left column: an empty dashed drop zone (380px) and a trade summary; then nothing. Right column: 18 rules, tags, emotion stacked (2,300px scroll). | Left column becomes **sticky**: summary + screenshot thumbnail + the score/verdict + Save. Right column scrolls the rules. Removes the floating footer that covers content. |
| Ultrawide (2560px) | Handled for Dashboard and Backtest; most other pages stretch tables edge to edge. | Cap content at 1680px with side rails for context (summary, filters) rather than wider tables. |

### 3.2 Progressive disclosure (cut words by half)

Rule of thumb: a sentence that explains **how a figure is computed** goes into the (i) tooltip; a sentence that tells the user **what to do next** stays visible.

| Current permanent copy | Move to |
|---|---|
| "Figures count the 12 rule-following graded trades; 2 discretionary and 1 to grade are apart." (backtest strip) | Tooltip on "Discipline"; visible chips "2 discretionary · 1 to grade" (links). |
| "The model you logged before entry. Changing it starts the rules again." (grade) | Tooltip on the model switcher. |
| "Session and window come from the open time in Europe/London." (backtest entry) | Tooltip on the "Session · window" label. |
| "Only the fill points are known. The minute-by-minute path needs price data; the dashed line joins the fills." | Tooltip on the chart title; dashed line keeps a legend. |
| "Every tag here has fewer than 10 trades, so all its figures are greyed…" (Tags) | One `Low sample` pill in the page header, not a pill on every row. |
| "A perfect day meets every rule decided that day. Days with nothing to score…" (Progress) | Tooltip. |
| "Swap: a charge positive, a credit negative." (Add trade) | Placeholder in the Swap column header tooltip. |
| "Hard rules are listed below. A section that failed is open." (trade Strategy tab) | Delete. |
| "R is always net of costs; gross is shown in $, % and pips." (Overview) | Tooltip on the Net/Gross select. |
| "Lab: nothing is saved", "Kept in this tab only in the lab; storage comes in Phase 4." | Lab copy that is stale or engineering-facing: remove, or show one "Lab" badge in the top bar. |

Also: `SampleSize` / `LOW SAMPLE` chips. Show one per card (header), not per row; in tables, grey the row and put `n` in the count column only.

### 3.3 Controls and density

- **Input strips are cramped and over-outlined.** Add trade's fill row has seven outlined inputs at 36px plus a native date-time picker; the backtest entry row has nine. Fix: 32px inputs with a filled `raised` background and **no border at rest** (border on hover/focus only, the 3:1 control border reserved for empty required fields), plain-text time inputs `HH:MM` (already in the backtest row) instead of the native `datetime-local`.
- **Met / Missed / N/A** as three outlined buttons per rule (18 rows = 54 boxes). Fix: a compact segmented control with a filled track, 24px tall, state shown by fill colour (gain / breach / muted) and a letter; unset = empty track.
- **Kind select on every rule row** (Models editor: 20 identical "Check" dropdowns). Fix: show kind as a small text chip (`Check`, `Hard`, `Info`); turn it into a select on hover/focus.
- **Card elevation:** today cards, tables and filters sit at the same level. Use three levels only: page (bg), card (surface + hairline), popover (raised + shadow). Nested cards inside cards (Today's "Next trade" preview, the backtest R strip) become a tinted band, not a card.
- **Single primary CTA:** the sidebar's gold "Add trade" is a second primary on every page. Make it a ghost `+ Trade` with a `N` shortcut, and keep each page's own CTA as the one solid button (Save & next, Save trade, Import 12 trades, Continue). On the trade page, "Mark as reviewed" is gold while the real next step is "Grade": one of them.
- **Segmented controls** (`$ % R pips 👁`, `Day Week Table`, `Prepare Close`) use an outlined selected pill; make them a filled track with the selected segment raised, 28px tall, so they stop looking like buttons.
- **Transitions:** standardise on 150ms (`--duration-ui` is 180ms) ease-out; no layout animation on tab changes.
- **Empty states:** good copy and one action; drop the bronze column illustration, use a 16px line icon + headline + action, left-aligned in the card (a centred illustration wastes the card on desktop).

### 3.4 Mobile at 375px (checked on the local build)

| Finding | Fix (V1.1 scope: read-mostly mobile) |
|---|---|
| Dashboard is 606px wide at 375px (sideways scroll). The expanded sidebar takes about 215px. | Below `md`: sidebar becomes an off-canvas drawer; header controls collapse into one "View" sheet (range, account, mode). |
| KPI cards keep desktop padding; the Net R hero truncates. | KPI row becomes a 2-column grid; hero spans 2. |
| Grade's sticky footer takes half the screen and wraps word by word. | Footer = one 56px bar: score ring + `Save & next`; the verdict moves into the panel. |
| No mobile captures exist. | Add a 375px pass for 6 routes to `pnpm screens` (Dashboard, Today, Trades, Trade, Grade, Progress). |

Mobile goal for V1.1: **check buffers, today's rules and news, the day's trades and the calendar**, and grade a trade. Not editing models or settings.

---

## 4. Screen-by-screen critique (top 3 each)

### Dashboard (`/`, `components/dashboard/*`)
1. **Every card is the same weight, and the first fold misses the prop numbers.** Fix: row 1 = Net R hero + a **Prop strip** (daily room, max room, target to go, trading days, each in money and R) for the selected account; KPIs move to row 2.
2. **Count-up animation** shows wrong figures for 600ms. Fix: render final values; animate only the chart draw-in once.
3. **Scores card** (pentagon radar with I–V) is pretty but slow to read. Fix: five horizontal bars with section names and %, worst first; Health behind a tab as now.

### Today (`/today`, `/today/close`)
1. **The plan is a raw textarea showing the template with brackets and emoji** ("[Day, Date]", "🗓"). Fix: render templates as a fill-in form (each line a labelled field) or use the TipTap editor from the Notebook with placeholders.
2. **The Today card shows only the binding limit.** A funded trader wants both: "Daily 5.0R left · Max 9.2R left · Target 3.1% to go · 2 of 3 trades left". Fix in `today-card.tsx`.
3. **Prepare / Grade / Close** appears twice (tabs at top right and the moment strip). Fix: one stepper; tabs removed.

### Trades (`/trades`, Day, Week)
1. **Stars column** (5 glyphs + "5/5" + laurel or fail icon) is 120px of noise. Fix: score as `5/5` with a coloured dot (within / rule break) and an `A+` text badge.
2. **No saved views or quick filters.** Fix: chips above the table: `Ungraded`, `Rule breaks`, `This week`, `Mistakes`, plus "Save view".
3. **SIDE in bold caps** draws the eye before the result. Fix: `Long`/`Short` in regular weight with a small ▲/▼; Net R right-aligned bold.

### Trade page (`/trades/[id]`)
1. **Dead right pane** (chart placeholder). Fix: Running P&L + Executions + screenshots there now (see 3.1).
2. **Strategy tab repeats itself:** stars list, rules by section, then hard rules again. Fix: one list of sections (fold-outs), hard rules inline with a lock icon; verdict once at the top.
3. **Header actions:** Mark as reviewed (gold), Insights, Replay, Share in the lab; All trades, Insights in the live page. Fix: one primary = **Grade** (or Grade again), secondary overflow `⋯`; keyboard `J/K` for previous/next trade.

### Add trade (`/add-trade`)
1. **Lots are typed, not computed.** Fix: a **position-size helper**: type entry, stop and risk % (default from Risk settings) → lots filled in (pip value from Instruments). No price feed needed.
2. **Native `datetime-local` per fill** is slow and locale-odd ("19/11/2026 08:42:00"). Fix: date once at the top, `HH:MM` per fill, `N` for next day (as the backtest row does).
3. **Commission** is typed per fill although Rules & Fees holds $5/lot. Fix: prefill from the account's commission rule, editable (the backtest row already does this from the session).

### Import (`/import`)
1. **Initial stops one by one** (6 of 12 rows on a first import). Fix: let the import go through and send those trades to the Grade queue with "Stop needed" first (`T` key already exists there).
2. **The summary strip mixes outcomes and checks** ("Row totals: Profit + costs = net on every row"). Fix: big "12 new · 0 skipped · 0 joined", the totals check as a green tick with a tooltip.
3. **No drag-and-drop on the whole page and no "last import" shortcut.** Fix: drop anywhere; "Import again from the same account" remembered.

### Grade (`/grade`, `components/grading/grade-panel.tsx`)
1. **18 three-way choices with no visible shortcut to "all met".** `A` exists but only under "Keys". Fix: a visible `Mark rest met (A)` button in each section header and in the footer; most trades then need 1–3 clicks.
2. **Rules the app already knows are graded by hand** ("Inside an execution window", "News rules respected", "≤ 1% risk", "stop set"). Fix: an opt-in per rule "Check automatically from: execution window / news rules / risk cap / stop" that pre-fills Met/Missed with a "from data" tag (editable). The user chooses it per rule, so no rule is hard-coded.
3. **Layout:** floating footer covers rules; empty drop zone dominates. Fix: sticky left rail (summary, screenshot thumb, score, Save), compact tags (setup chips first, the rest behind "More tags (M)" as now).

### Notebook (`/notebook`)
1. **Three columns at equal visual weight**; the editor starts narrow. Fix: folder tree collapsible to icons; list 300px; editor flexible with a 72ch measure.
2. **Trade notes and journal days look alike in the list.** Fix: a leading icon and the net R on trade rows, the day result on day rows.
3. **Templates are buried** (`/notebook/templates`). Fix: `/` slash command in the editor to insert a template or a section.

### Progress (`/progress`)
1. **Layout imbalance** (see 3.1).
2. **13 weeks of heat map** with Sep and Oct always empty for a new user. Fix: start the map at the account start; show "since 2 Nov".
3. **"Open" state for Max loss per day** is unclear in the morning. Fix: show the live room ("−0.02% of −2.00% used").

### Models list and Rules editor (`/models`, `/models/[slug]`)
1. **Kind dropdown on every row** (see 3.3).
2. **"Never missed" / "Outperformed when missed (n = 1)"** in the cost column at n = 1. Fix: show cost only from n ≥ 3, "—" below; the tooltip explains.
3. **No model-level summary of rule cost.** Fix: a header strip "Top 3 costly rules this month" linking to Reports → Models and rules.

### Settings (Accounts, Risk, Sessions & windows, News, Instruments, Tags)
1. **Single centred column** (see 3.1).
2. **Rail lists unbuilt items with "Soon"** in the lab (Profile, Notifications, Notebook, Connections; `settings-frame.tsx:75`, `sidebar.tsx:67` for Help). Fix: hide in the live app as 3R-iv decided; check the live rail.
3. **Add account step 1**: five equal cards and "My blueprints" below. Fix: "My blueprints" first when you have one; system blueprints as a compact radio list with the typical numbers in a right-aligned column.

### Reports (`/reports/*`)
1. **Navigation sprawl:** Performance, Overview, Reports ▾, Tools ▾, Compare, Calendar, Recaps & Insights, plus a second row of tag tabs. Fix: left sub-nav grouped **Summary** (Overview, Performance, Calendar), **Edge** (Models & rules, Tags, Day & time, Symbols, Risk, Wins vs losses, Psychology), **Review** (Recaps, Insights, Compare), **Tools** (What-If, Pivot, Custom stats).
2. **Overview's 40-row table has no priority.** Fix: a top strip of 6 "decision" figures (expectancy, PF, max drawdown, win rate, avg win/loss, rule cost this period), then the full table collapsed by group (Results, Days, Hold, Drawdown, Costs).
3. **"Best month / Lowest month" with one month** shows the same value twice. Fix: hide until 2 months exist.

### Backtest (`/backtest`, `/backtest/[session]`, Stats, Compare)
1. **Workbench:** the "Next trade" row is good but the preview strip is a big card of em dashes, and Save is under the row on the left. Fix: preview inline at the end of the row (R, lots, session), Save at the row's right edge, the strip removed.
2. **Header has five equal secondary buttons** (Add trade, Import CSV, Edit session, Session note, Archive). Fix: Import CSV and Session note visible; the rest in `⋯`.
3. **Compare puts rule drift last.** It is the most actionable part. Fix: order = verdict hero → **Rule by rule drift** → side-by-side table → curves.

### Sign-in
1. **All-caps Cinzel headline and constellation** read as fantasy, not finance. Fix: product screenshot (Dashboard, blurred numbers) on the left, wordmark + one line + Google button on the right.
2. **No "what is this" for a new visitor.** Fix: three short value lines (R after costs, rule grading, prop buffers).
3. **Theme toggle** on a sign-in page is unneeded. Fix: follow the system.

---

## 5. High-impact V1.1 features (no price feed needed)

| # | Feature | Why a trader cares | Data needed |
|---|---|---|---|
| F1 | **Position-size calculator** (Today card, Add trade, `Ctrl+K` "size") | Most-used tool before every trade; uses risk %, balance, stop pips and pip value already in the app. | Existing settings, instruments, ledger |
| F2 | **Prop strip with all limits at once** | Daily room, max room, target to go, trading days, trades left today in one line. | Existing ledger and buffers |
| F3 | **Command palette (`Ctrl+K`)** | Jump to a trade, account, model, report; actions (Add trade, Import, Grade next). Linear-grade speed. | None |
| F4 | **Global shortcuts** | `N` new trade, `I` import, `G` then `D/T/R/M` to navigate, `J/K` previous/next trade. | None |
| F5 | **Auto-checked rules (opt-in per rule)** | Cuts grading time by about a third for rule-based models. | Window, news, risk %, stop: all stored |
| F6 | **Saved views in Trades and Reports** | "Ungraded", "Rule breaks this week", "NY session losers". | URL state already exists; store per user (small table) |
| F7 | **Weekly review page** (one screen, Sunday ritual) | Week's net, rule cost ranking, top mistake, rule drift vs backtest, three questions to answer, saved as a note. | Recaps + Notebook |
| F8 | **"Stop trading" signal** | When daily room < 1R or trades-per-day reached, the Today banner turns warning with the reason. A warning, never a block. | Existing rules |
| F9 | **Import reminders** | "Last import 3 days ago" on Today; drop-anywhere import. | imports table |
| F10 | **Duplicate last trade** (Add trade) and **"Same setup as #14"** (backtest) | Fast entry for repeated setups. | None |
| F11 | **Rule cost leaderboard on the Dashboard** | One card: the three rules costing the most R this month, linked to the model. | Existing rule cost |
| F12 | **Colour-blind P&L setting** | Accessibility; differentiator. | Display setting |
| F13 | **CSV export of trades and grades** | Traders want their data out (and prop-firm auditors ask). | None |
| F14 | **Backtest: "next market day" auto-advance and target-trades progress** | Replay sessions are day by day; the row should move the date forward after Save. | Session range |

---

## 6. Prioritised V1.1 action plan

### P0: high impact, low risk (do first)

| # | Change | Affected files |
|---|---|---|
| P0-1 | **Token values to Option B** (value-only change; names kept), flat background, veins off | `apps/web/src/app/globals.css`, `docs/design/tokens.json`, `apps/web/src/app/tokens.test.ts` (contrast tests), `docs/design/design-direction.md` §5.1 |
| P0-2 | **Controls:** input border only at rest on empty required fields; filled segmented controls; compact Met/Missed/N/A | `components/ui/input.tsx`, `select.tsx`, `toggle-group.tsx`, `segmented-control.tsx`, `view-mode-switch.tsx`, `components/grading/grade-panel.tsx` |
| P0-3 | **One primary per screen:** sidebar Add trade to ghost; trade page Grade as the primary | `components/shell/sidebar.tsx`, `components/trade/trade-header.tsx` |
| P0-4 | **Remove KPI count-up**; 150ms UI duration | `components/stat-widget.tsx`, `apps/web/src/app/globals.css` (`--duration-ui`) |
| P0-5 | **Copy pass:** move "how it's computed" sentences into tooltips; one Low sample pill per card; remove slogans from headers and stale lab copy | `components/info-tip.tsx`, `components/sample-size.tsx`, `components/shell/page-header.tsx`, `components/backtest/session-page.tsx`, `components/reports/*`, `components/progress/progress-tracker.tsx`, `components/grading/grade-panel.tsx` |
| P0-6 | **Grade speed:** visible "Mark rest met (A)" per section and in the footer; sticky left rail instead of the floating footer | `components/grading/grade-panel.tsx`, `grade-frame.tsx` |
| P0-7 | **Today card shows every limit** (daily, max, target, trades left) | `components/dashboard/today-card.tsx`, `lib/trades/*` (buffers already computed) |
| P0-8 | **Mobile floor:** drawer sidebar below `md`, no horizontal overflow, compact Grade footer; 375px captures for 6 routes | `components/shell/app-shell.tsx`, `sidebar.tsx`, `components/shell/page-header.tsx`, `components/dashboard/kpi-row.tsx`, `apps/web/src/lab/routes.ts`, `apps/web/playwright.screens.config.ts` |
| P0-9 | **Hide "Soon"** items in the live sidebar and Settings rail (3R-iv rule) | `components/shell/sidebar.tsx`, `components/settings/settings-frame.tsx` |
| P0-10 | **Reports:** hide Best/Lowest month with one month; Compare reorders rule drift to the top | `components/reports/overview-tab.tsx`, `components/backtest/*` (compare page) |

### P1: medium-effort polish

| # | Change | Affected files |
|---|---|---|
| P1-1 | Retire Cinzel (decided 5 Dec 2026: the wordmark keeps Cinzel, nothing else does), I–V numerals to names/numbers, mythos cut to logo + A+ | `app/layout.tsx` (fonts), `globals.css` utilities, `components/glyphs/*`, `components/star-rating.tsx`, `components/a-plus-laurel.tsx`, `components/sign-in/*`, design-direction §5.2 and §6 |
| P1-2 | Layout: Settings two-column with summary rail; trade page right pane; Progress grid; Dashboard calendar compact and higher | `components/settings/settings-frame.tsx`, `components/trading-settings/parts.tsx`, `components/trade/trade-pane.tsx`, `components/progress/progress-tracker.tsx`, `components/month-calendar.tsx`, `components/dashboard/dashboard-grid.tsx` |
| P1-3 | Reports left sub-nav and Overview decision strip | `components/reports/reports-nav.tsx`, `overview-tab.tsx` |
| P1-4 | Position-size calculator (F1) | `components/dashboard/today-card.tsx`, `components/entry/add-trade.tsx`, a core helper in `packages/core/src/trade/` |
| P1-5 | Add trade: date once + `HH:MM`, commission prefill from Rules & Fees, Duplicate last trade | `components/entry/add-trade.tsx`, `lib/trades/*` |
| P1-6 | Command palette and global shortcuts (F3, F4) | new `components/shell/command-palette.tsx`, `app-shell.tsx` |
| P1-7 | Import: let unresolved stops through to the Grade queue first | `components/entry/import-flow.tsx`, `lib/imports/*`, `components/grading/*` |
| P1-8 | Today plan as a fill-in template (TipTap with placeholders), single stepper | `components/today/*`, `components/notebook/*` |
| P1-9 | Backtest workbench: inline preview, Save at row end, auto-advance date, `⋯` header | `components/backtest/entry-row.tsx`, `workbench.tsx`, `session-page.tsx` |
| P1-10 | Auto-checked rules, opt-in per rule (F5): one nullable column on `rules` (`auto_check`), a migration, the grading panel pre-fill | `supabase/migrations/0028_*`, `packages/core/src/models/*`, `components/models-next/rules-editor.tsx`, `components/grading/grade-panel.tsx`, `supabase/tests/models_rls.sql` |
| P1-11 | Saved views (F6): a small `saved_views` table with RLS | `supabase/migrations/*`, `components/filters/*`, `components/trades/*` |
| P1-12 | Weekly review page (F7), Stop-trading signal (F8), Import reminder (F9), rule cost card (F11), CSV export (F13), colour-blind setting (F12) | `components/reports/recap-view.tsx`, `components/today/today-banner.tsx`, `components/dashboard/*`, `lib/analytics/*` |

### Defer to V2

| Item | Why it waits |
|---|---|
| Trade chart with candles and execution markers; MAE/MFE from prices; minute-by-minute running P&L; price-path insights | Needs M1 OHLCV (Q112 source choice) |
| A computed dollar index (auto-checking DXY rules) | Needs price data |
| cTrader Open API sync; holding part-open positions (Q123) | API integration |
| Full mobile parity (editing models, settings, notebook on phone) | Desktop first; V1.1 covers read-mostly mobile |
| Customisable dashboard widgets | Schema and layout persistence |
| Rebrand beyond tokens (new logo mark, marketing site) | After Option B has been lived with |
| Option A or C as the default theme | Decide after user research with outside traders |
| AI summaries and agents | Out of V1 scope by decision |

---

## Appendix: workflow walk-throughs

### W1. Pre-market prep (target 2 min)
| Step | Today | Click count | Friction |
|---|---|---|---|
| Open app → Dashboard | Today banner + Today card (below the charts once trades exist) | 0 | The prop room is under the fold on a day with trades. |
| See drawdown room | "Can still lose today 5.0R ($5,000)" | 0 | Max loss room and target not shown when daily binds. |
| See today's rules and news | Today card lists rules; news on Today → Prepare | 1 | Two screens for one check. |
| Write the plan | Today → Prepare textarea | 1 + typing | Raw template text; no structure. |
| Size the first trade | Not in the app | — | Trader leaves for a calculator. |
| **Verdict** | About 2–3 min; feasible, but the numbers are split across two screens and one is missing. | | P0-7, F1, F2 |

### W2. Post-trade logging and grading (target < 30 s/trade)
| Step | Today | Click count | Friction |
|---|---|---|---|
| Import file | Import → account → file → preview → (initial stops) → Import | 4 + 1 per missing stop | Missing stops block the flow. |
| Paste screenshot | Grade panel drop zone, `Ctrl+V` | 1 | Works. |
| Grade 18 rules | `A` then flip misses with `1–9`, or 18 clicks | 2–5 keys, or 18+ clicks | `A` is hidden; derivable rules graded by hand. |
| Setup tag, mistakes, emotion | `S`, `M`, `E` + arrows | 3–6 keys | Good with keys, slow with a mouse. |
| Save & next | `Enter` | 1 | Good. |
| **Verdict** | About 20–40 s with keys, 60–90 s with a mouse. | | P0-6, F5, P1-7 |

### W3. Weekly edge and psychology review (target 15 min)
| Step | Today | Friction |
|---|---|---|
| Open weekly recap | Reports → Recaps & Insights → week | Good content, but 3 clicks and no "this week" shortcut. |
| Rule breaks costing R | Reports → Models and rules; Tags → Mistakes | Two places; low-sample chips on every row. |
| Sessions, symbols, time | Reports ▾ → Day & time, Symbols | Menu hunting; no single "edge scan" page beyond the recap's. |
| Emotions | Reports ▾ → Psychology | Fine, but mood is per day, emotion per trade: no combined view. |
| Write conclusions | Notebook (separate) | No link from the recap to a review note. |
| **Verdict** | 15–25 min; the data is all there, the path is not. | F7, P1-3 |

### W4. TradingView replay session (20+ trades)
| Step | Today | Friction |
|---|---|---|
| Set up | Backtesting → New session (account auto-created, Q195) | Good. |
| Log a trade | Entry row: date, open, close, B/S, entry, stop, target, exit, Enter | 8 fields; date doesn't advance; preview strip below. |
| Grade it | Enter opens grading on its own page, returns after | Good loop; same grading speed issues as W2. |
| 20 trades in a row | About 45–60 s per trade with keys | Auto-advance date and "same as last" would cut 10–15 s. |
| Compare live vs backtest | Backtesting → Compare | Excellent content; rule drift should lead. |
| **Verdict** | The best-designed workflow in the app; small speed wins left. | P1-9, F14, P0-10 |
