# Handoff — where Chartemis stands (11 Dec 2026)

## Done (in claude.ai, before Claude Code)
- Name, brand and slogans; design tokens (both themes, WCAG AA checked).
- Master plan (now v3 in `docs/master-plan.md`).
- Gate D v1 mockups: 8 screens (images in `docs/design/mockups/`, live canvas https://claude.ai/artifact/V7mjaYM4obQaHkbyZuegxQ). Verdict: functionally right, **visually generic, Greek theme weak**. Replaced by the v2 direction.
- Feature-parity research: `docs/research/feature-parity.md` (75 TradeZella features + 11 from rivals, formulas, 8 accepted decisions).
- Design direction v3: `docs/design/design-direction.md` — TradeZella layout (verified against about 60 screenshots in `design/reference/tradezella/raw/`), Chartemis skin, mythos at signature moments, design in code.

## Decided on 14 Nov
- Phases renumbered 1–6. Phase 1 = foundation + design lab (Gate D happens in code).
- Full TradeZella parity; layout near-identical; plain labels.
- All 8 research decisions accepted (see the parity doc). Price-data source still to research *(decided 26 Nov: none in Phase 4)*.

## Done in Claude Code (15 Nov, branch `phase-1a-foundation`)
- Plan-mode review of the docs; Phase 1A refined and approved (`docs/phases/phase-1.md`).
- pnpm workspace; `packages/core` aligned with the trading docs; trade rule functions with tests (R, stop, breakeven, window/session, excursion, pip value); `rules-auditor` run and its code findings fixed.
- `apps/web`: Next.js 16, tokens/themes/fonts, Google sign-in + allowlist code, migration 0001, CI, Playwright smoke.

## Decided on 15 Nov
- `wrong trigger`, `dual sweep violation`, `no dxy confirmation` are active mistake tags (rubric wording still to be updated by Ikram).
- Fixture-month R values stay as given (superseded on 17 Nov: recosted).
- `reconcileRunningPnl` moves to the Phase 4 spec.
- Breakeven is `|R| ≤ 0.1`, boundary included.
- `allowlist` is the one table without `user_id`.

## Decided on 16 Nov
- The FTMO account is in **USD**; the 12 Oct fixture and the docs now use $.
- Drawdown rule: risk returns to 1% once half of the **deepest drawdown reached** is recovered (risk_management §3 reworded; mirror it in the claude.ai Trading project).
- Allowlist emails are compared as mailboxes: lower case, `googlemail.com` = `gmail.com` (migrations 0002–0003 and `apps/web/src/lib/auth/email.ts`).

## Status on 16 Nov (reported by Ikram)
- Staging two-account test passed before migrations 0002–0003: the allowed account signs in, the second account is refused by the hook, and it has no `auth.users` row. Re-run it once after 0002–0003.
- Vercel previews sit behind Vercel Deployment Protection and need a Vercel login.
- Prod Supabase is untouched (no migrations, no users).

## Done on 16 Nov (branch `phase-1b-i-foundations`, PR #2 on top of PR #1)
- Phase 1B planned, approved and split into 1B-i and 1B-ii (`docs/phases/phase-1.md`).
- 1B-i built: `/lab/system` with foundations, primitives and components in both themes; contrast, fixture and access tests; axe and keyboard e2e.
- Token additions approved by Ikram: Midnight gradient end `#0E1430`, Marble veining 3% in bronze.
- `design/reference/tradezella/INDEX.md` maps all 58 reference screenshots.

## Done on 16 Nov, continued (branch `phase-1b-ii-charts-glyphs`, PR #3 on top of PR #2)
- 1B-i reviewed by `rules-auditor` and `ui-reviewer`; findings fixed; approved by Ikram.
- 1B-ii built: KPI visuals, Health and Discipline radars, daily bars, drawdown, trade-time scatter, the remaining glyphs, the full `/lab/system` page, and `pnpm screens`.

## Decided on 17 Nov (Phase 1C, Checkpoint A)
- Fixture month recosted: R comes from prices, lots and $5/lot commission, so a full stop is about −1.05R. The month is now built in code (`apps/web/src/lab/fixtures.ts`) and `fixtures.md` is checked against it.
- **Rounding:** statistics add up unrounded R and round only for display; win/loss/breakeven is decided on unrounded R (question 5 closed).
- **Sizing:** lots = the lesser of $1,000 and 1% of the balance before the trade, rounded down, so risk never exceeds 1%.
- **SMC management:** the stop is trailed only after the 5R partial; before it, breakeven after an M5 BOS. Added to playbook §6 Exit on 18 Nov; **Ikram to mirror it in the claude.ai Trading project.** The five SMC fixture trades follow it.
- 2 Nov is 4/5 (star V, `pre-target exit`); 12 Nov is 5/5 (`entry can be refined` is not a star III failure).
- New Derived line: net +10.57R = +$10,554.45 · 5 W / 3 BE / 4 L · PF 3.54 · Discipline 91.
- 3 Nov setup is `slq lull sweep london` (NY Variation 2), so its star II reason fits.
- Fixture prices, sizes, costs, tags, SMC exits and failed-star reasons for 2, 3 and 11 Nov approved (18 Nov).
- Ochre: Midnight `#E3923A`, Marble `#8A4300` (question 25 closed). Tinted ochre and crimson chips pass AA on every ground; contrast tests cover them.
- Shared R axes on the charts; one display rounding rule (half away from zero); `fixtures.test.ts` checks `fixtures.md` row by row.
- **Checkpoint A closed (18 Nov).** Next in 1C: the app shell and the Dashboard and Trade page lab screens.

## Decided on 18 Nov (SLQ tags)
- SLQ trades carry, in Setups: one of the four `slq …` setup tags (prefix kept; the unprefixed names stay Traditional SMC), one of `pro trend` / `counter trend` (trade vs M15 structure direction, any phase), and `pd swept` when the sweep also took PDH / PDL (PWH / PWL alone does not count).
- Trend (M15 phase), Point of Interest and Premium/Discount are SMC only. News, Execution Window, Session and Mistakes apply to every model.
- Written into playbook §3 and §8, audit_rubric §4 and the core taxonomy (version 2026-11-18.1). **Ikram to mirror it in the claude.ai Trading project and create the three tags in TradeZella.**
- Fixture SLQ trades retagged and approved (18 Nov): `pro trend` 3, 11, 19 Nov; `counter trend` 2, 9, 16 Nov; `pd swept` 9 Nov.

## Done on 18 Nov (1C-i, branch `phase-1c-i-shell-dashboard`)
- Decided: view-mode switch works fully (R · $ · % · gross pips · privacy); Start my day lives under the header (ritual banner), Settings in the avatar menu, no Resources in V1 (question 10 closed); Discipline and Health share one tabbed card, Discipline first; 19 Nov ritual = plan done 07:12, trading open.
- Built: app shell (top bar with session moon phase, sidebar with icon rail and tooltips, page header with Filters, date range, account and view mode), `/lab/dashboard`, `/lab/dashboard?filters=open`, `/lab/collapsed`; view-mode store and units; balance and duration charts; Dashboard data per mode; e2e (axe both themes, keyboard, view mode, filters, rail).
- Ratios (profit factor, avg win / avg loss) stay in R in every mode; pips are gross and labelled so; a balance shows dollars in R and pips modes.
- Reviews: rules-auditor and ui-reviewer findings fixed. Decided: one hero numeral per screen, new `kpi-hero` token (40px) for the Dashboard's Net KPI; 19 Nov Progress Tracker score 3 of 5 (journal by 07:00 missed at 07:12; max loss per day open).
- Not yet: a live/missed/sample trade type in the fixtures (Dashboard counts every fixture trade as live).
- **Checkpoint B approved by Ikram (18 Nov):** shell, Dashboard, Filters open and collapsed rail, both themes (PR #4).

## Decided on 18 Nov (1C-ii, Trade page)
- 12 Oct trade (question 2 closed): SLQ, `slq frankfurt sweep asia`, `pro trend`, no `pd swept`; TradeZella's times were two hours ahead, UK entry 07:17:05, window `7 - 8am`. The lab shows its stop as imported (rejected, No stop flag, no R).
- Running P&L before price data: only the points known from the fills (entry ≈ −costs, each exit fill, last = net), joined by a dashed line and marked as needing price data *(none in Phase 4, decided 26 Nov; Phase 5 or V2; 29 Nov: V2)*.

## Done on 18 Nov (1C-ii, branch `phase-1c-ii-trade-page`, PR #5 on top of PR #4)
- Built: `/lab/trade/[day]` for the 12 Oct trade and every fixture trade; lab routes 19 Nov (Stats, chart placeholder), 16 Nov (Strategy; Executions + review in Notes), 12 Oct (No stop, data-quality flag, note levels that differ), 19 Nov Running P&L. Header with view mode, prev/next, Mark as reviewed; Stats (net hero, figures, stop/target, R, tags with Execution Window and Session shown as derived); Strategy (rubric v3.4, automatic fails, rule break); Executions; Attachments; Notes renders the review in the shape of the review note; Running P&L from the fill points.
- Data: `apps/web/src/lab/trade-page-data.ts` (fills, running points, tags from the fixtures.md Tags table, 12 Oct through `computeR` and `checkExcursion`); 12 Oct MAE 1.1189 recorded from TradeZella.
- Reviews: ui-reviewer and rules-auditor findings fixed (frame, derived tags, sign colours, 12 Oct hero in $, privacy masking, per-lot commission from the trade, dual sweep "Not applicable" on Traditional SMC).
- Known issue: a lab route with a query (`?filters=open`, `?tab=…`) leaves a hidden copy of the prerendered page in the DOM after streaming (also on `/lab/dashboard?filters=open`). Visible page is correct; e2e locators use visible elements. Look at it before the real pages use search params.
- **Trade page approved by Ikram (18 Nov)** on the PR #5 preview.

## Decided on 18 Nov (1C-iii, Trades)
- Week cards show the week's **Discipline score** (mean of the five star pass rates over the week's reviewed trades, with the reviewed count) in place of TradeZella's undocumented "Zella Scale".
- Week tiles and bars show **Mon–Fri** only; weeks start Monday.

## Done on 18 Nov (1C-iii, branch `phase-1c-iii-trades`, PR #6 on top of PR #5)
- Built: `/lab/trades/day` (day cards newest first, running result from the fills, stats, the day's trades), `/lab/trades/week` (Mon–Fri tiles and bars, stats, Discipline score, the week's trades), `/lab/trades/table` and `?columns=open` (summary strip, dense table, column chooser, selection with bulk actions, pagination). Day and Week carry the month's net as the one hero above a mini calendar.
- Data: `apps/web/src/lab/trades-data.ts` (period stats, day curves, Monday weeks, `disciplineScore`); tests reproduce the month, each week's net (+3.78R, +3.03R, +3.76R) and Discipline 91.
- Reviews: rules-auditor and ui-reviewer findings fixed. Compact stars now flag automatic fails and rule-break verdicts in crimson, so trade tables no longer show 3 Nov and 16 Nov as acceptable. Gross P&L shows $ in R mode, since R is net only. Average win / average loss follows the view mode and is masked in privacy. Calendar days carry a non-colour cue. Breakeven tiles meet 3:1. Gross figures are coloured by sign.
- Choices to confirm (Ikram):
  - Commissions stay in $ in every mode, labelled "Commissions ($)" outside $ mode, and masked in privacy.
  - Day and week cards show "of N" beside win rate and profit factor instead of greying, because the grey-out rule is written for tag statistics.
  - In R mode the trade table shows "Net R" once and drops the separate R column.
- Not yet:
  - Mood and insights icons on day cards: the fixtures have none.
  - A+ laurel in the trade log: waits on question 17.
  - Missed and sample trades: the fixtures have no trade type, so nothing filters them out yet. Needed before real data.
- **Trades approved by Ikram (18 Nov)** on the PR #6 preview.

## Decided on 18 Nov (1C-iv, Start My Day)
- The week's calendar shows **sample events on Fri 20 Nov**: Core PCE at 13:30 UK ("No new entries 13:15–13:45", "Cancel pending limits at 13:15") and Prelim UoM Consumer Sentiment at 15:00 (no restriction). They are labelled "Sample events" and fall outside every fixture trade.
- The plan note shows the **Pre-Market Bias Memo template, unfilled** (audit_rubric §3, verbatim; a test checks it against the doc).
- The trading session started at **07:12**, right after the plan (3h 36m at 10:48).

## Done on 18 Nov (1C-iv, branch `phase-1c-iv-start-my-day`, PR #7 on top of PR #6)
- **Core:** `newsRestriction` and `isInsideNoEntryWindow` (`packages/core/src/time/news.ts`) apply risk_management §4 to one calendar event. A CPI, NFP or FOMC block names the session the release falls in (`sessionAt`). Windows use real instants, so they work across midnight. The calendar's impact label is ignored.
- **Lab routes:**
  - `/lab/start-my-day/plan`: ritual bar with the bow and a 40px moon showing "1 of 5 stages" (full only at 5 of 5), memo note, screenshots, event calendar.
  - `?templates=open`: template picker.
  - `?import=pending`: Import banner, a sample state; 18 Nov is imported in the fixtures.
  - `/lab/start-my-day/review`: your trades, today's result as the hero, win rate muted under 10 trades, session length, 1–10 mood, sleep and confidence, session review, and **Finish my day** in the header.
- **Elsewhere:** the Dashboard's "Continue my day" and the Trades nav now link to their lab pages.
- **Reviews:** rules-auditor and ui-reviewer findings fixed or listed below.
- **Choices to confirm (Ikram):**
  - The session timer and Stop trading sit in the ritual bar, not next to the date as in TradeZella. If you keep this, add it to design-direction §4.
  - The KPIs stack in a middle column, as in the reference.
- **Not yet:** the final calendar names depend on the calendar source (Phase 4 research) *(decided 26 Nov: the official agency schedules)*.

## Decided on 18 Nov (news rules, Q31–Q36)
- Ikram's answers are written into risk_management §4 and master-plan §1:
  - one release per time;
  - US releases only;
  - what counts as each release;
  - the Lull and after-close releases block New York;
  - the ±15 min windows are time-based;
  - FOMC minutes and speeches, ECB / BoC decisions, and euro-area / Canadian CPI and jobs are warnings, not rules;
  - pending limits are cancelled at the earlier of release −15 and the blocked session's start;
  - open positions are flagged "close before high impact";
  - twelve emotions.
- Pending Ikram's decision:
  - promoting the non-US warnings to rules (Q33);
  - confirming the Q35 cancel and close parts (Q38).
- **Core:** `groupReleases`, `newsRestriction(release)` and `RULES.news.releases / warnings` (RULES_VERSION 2026-11-18.1). The rules-auditor's fixes:
  - ADP is not NFP;
  - GDP's quarterly PCE lines are not PCE;
  - the Cleveland CPI is excluded (Q42);
  - the session is decided on the release's own date, so DST-mismatch weeks and late-night releases are right.
- **Lab:**
  - `/lab/start-my-day/news-rules` shows every rule state in a sample week, so each row type can be seen.
  - The Review tab's emotion picker has the twelve emotions in two labelled groups.
  - Select and menu options now show a visible keyboard highlight.
- **Start My Day approved by Ikram (18 Nov)** on the PR #7 preview.

## Decided on 18 Nov (1C-v, Reports)
- Reports is built in two PRs: 1C-v covers Performance, Overview and Tags; 1C-vi covers Compare, Calendar and Recaps & Insights.
- **Mistake cost** = (average net R of trades with the mistake − average net R of trades with no Mistakes tag) × the number of mistake trades. The Mistakes tab ranks by it, not by P&L (design-direction §4).
- Sharpe and Sortino are left out until defined (Q50).

## Done on 18 Nov (1C-v, branch `phase-1c-v-reports`, PR #8 on top of PR #7)
- **Lab routes:**
  - `/lab/reports/performance`: a hero showing net +10.57R, two charts with metric pickers, "Add metric", Day / Week / Month grouping, Summary / Days / Trades figures, and Export PDF disabled until Phase 5.
  - `/lab/reports/overview`: best month, lowest month and average; the two-column stats table; both charts. The Net/Gross switch works only in $, % and pips; while Gross is on, the rows it doesn't change are marked "(net)".
  - `/lab/reports/tags/<category>`: one page per taxonomy category, in TradeZella's order with Model first. Each has headline cards with ties shown, two horizontal charts with metric pickers, the summary table and the tag × pair grid.
- **Data:** `apps/web/src/lab/reports-data.ts`. The tests reproduce the fixtures.md Derived line: net, W/BE/L, 42%, PF 3.54, average R, average win and loss, drawdown −1.15R (5 → 11 Nov), the weeks and the models.
- **Reviews:** rules-auditor and ui-reviewer findings fixed:
  - every tag figure is greyed under 10 trades with its count;
  - a mistake that beat the clean trades is shown muted as "beat clean trades", never in laurel;
  - pips mode labels figures as gross;
  - expectancy and realized R are signed and coloured;
  - all Y-axis ticks are kept;
  - horizontal tag charts;
  - average planned R leaves out trades with no stop.
- **Applied, to confirm (Ikram):**
  - The mistake baseline uses **reviewed trades only** (19 Nov is unreviewed). The clean average is +0.94R over 6 trades (Q43).
  - The scratch hold time is computed as the **breakeven (±0.1R) hold time** (Q45).
- **Not yet:** nothing open from the reviews.

## Decided on 19 Nov (stats, Q44 and Q46–Q50, written into feature-parity "Metric definitions")
- **Mistakes:** rows are shown as they are, with no good-colouring. An outperforming mistake carries the neutral note "Outperformed clean trades (n = X). Execution is graded separately from outcome.", greyed under the sample threshold. The "Smallest cost" card picks only among real costs.
- **Breakeven days:** a day is breakeven when its summed net R is within ±0.1R. A breakeven trade neither extends nor breaks a streak, and the tooltips say so.
- **Drawdown, all realised:**
  - (peak − current) ÷ peak equity;
  - max = the deepest;
  - average = the mean of each episode's depth (dips only; an episode not yet recovered counts);
  - daily = the worst realised net in the day ÷ the day's starting balance, against the −2% stop;
  - realised P&L only at exit fills, half the commission at entry and half with each exit's lots.
- **Privacy mode** hides money and size: $, % of balance, lots, commission, swap and balance, replaced before they reach the page. **R and pips stay visible.**
- **Sharpe and Sortino:** not in V1.
- **Done on `phase-1c-v-reports`:**
  - `longestStreak`, `dayResult`, `maxDrawdown` (episodes, average), `realisedPath`, `dailyDrawdowns`, `useLots` and `MONEY_HIDDEN`;
  - tests on the fixture month and boundary cases;
  - privacy e2e for the Trade page, Executions, Trades Week, Overview and the Dashboard;
  - Dashboard drawdown labelled "realised".

## Decided on 19 Nov (Q51–Q53, written into feature-parity "Metric definitions")
- **Health score:** uses the realised drawdown. Max drawdown % is ÷ peak equity, and recovery factor = net profit $ ÷ max drawdown $. The older feature-parity lines are marked superseded. The Health score stays a labelled placeholder composite until Ikram defines its axes and weights *(superseded 29 Nov: the formula is adopted with its fixes, Q9/Q12)*.
- **Day streaks:** a breakeven day neither extends nor breaks a day streak, and a day with no trades is skipped.
- **Average daily drawdown:** the mean over all trading days (days with at least one closed trade), winning days included. It is labelled "avg over N trading days" and shown beside the worst day.
- **Done:**
  - `longestDayStreak` over calendar days (`calendarDayRs`) and `recoveryFactor`;
  - tests for a breakeven day, a no-trade day, the 12-day daily-drawdown average and the recovery factor on the fixture month;
  - Overview row "avg over 12 trading days · worst 3 Nov −1.1%".
- **Reports part one approved by Ikram (19 Nov)** on the PR #8 preview.

## Decided on 19 Nov (1C-vi, Reports part two; written into feature-parity)
- **Fix this first** = the period's costliest mistake. It is shown greyed with "n = X mistake trades, baseline n = Y clean trades"; with no clean reviewed trades it says the cost can't be measured.
- **Recurring mistake** = seen on 2 or more trades in the period.
- **Recap list:** the weekly recaps that are due (2–6 Nov, 9–13 Nov) plus November's monthly recap as a labelled sample, covering 1–19 Nov. No First Import Analysis in V1.
- **Compare:**
  - the sample compares EUR/USD with USD/CAD;
  - the group drawdown is the deepest fall of its own cumulative net R (no balance, no %);
  - "Trade P&L" is a win / breakeven / loss picker.

## Done on 19 Nov (1C-vi, branch `phase-1c-vi-reports-2`, PR #9 on top of PR #8)
- **Lab routes:**
  - `/lab/reports/compare` and `/compare/empty`: filter groups, a difference hero, a side-by-side table with "— no losses" where it applies, both cumulative curves, and the bronze column on the empty state.
  - `/lab/reports/calendar`: Net/Gross switch (outside R), year grid with non-colour cues, November month grid (future weeks "—"), cumulative chart, win rate with labelled counts, and the shared stats table.
  - `/lab/reports/recaps` and `/recaps/<id>`: the list with New and Viewed states, and computed recaps (headline figures, Fix this first, by model and setup, rule breaks with their reason, recurring mistakes).
- **Data:** `filterRows`, `compareGroups`, `deepestFallR`, `yearCalendar`, `recaps`; `tagReport` now takes any set of trades. Tests cover the month, the weeks, the group falls and the no-baseline case.
- **Reviews:** rules-auditor and ui-reviewer findings fixed.
- **Reports part two approved by Ikram (19 Nov)** on the PR #9 preview.

## Decided on 19 Nov (1C-vii, Add trade and Import)
- **Add trade:** a live R preview through core `computeR`. Required to save: pair, an entry and an exit fill, stop (or "No stop" ticked), and model.
- **cTrader export format** (from Ikram's real export; only the headers are used, no real rows go into the repo):
  - one row per closing deal; partials share a Position ID;
  - de-dupe key = Position ID + Close time + Volume;
  - `.raw` symbol suffix; commission $5 per lot, signed negative.
- **Import times** are cTrader server time (Eastern European Time, UTC+2/+3), converted to Europe/London.
- **Initial stop:** the file's "Stop loss" is the stop at each close. Rows with a stop at or past entry are flagged "Initial stop needed" on the preview; without one the trade imports with the No stop flag.
- **Moved stop:** a trade also needs its initial stop when its closes show **different stops**, even if none reached entry (Ikram, 19 Nov). A typed initial stop is checked with core `validateStop`.
- **USD/CAD profit** converts at **each exit's rate**, as cTrader does; risk uses the pip value at entry (Ikram, 19 Nov). The fixture month still prices USD/CAD at the entry rate, and the cTrader sample keeps that. The missed-trade sample is set at 08:20, in London.
- **A part still open** is held until the position is fully closed (Ikram, 19 Nov). A history export lists closed deals only; cTrader's open-positions list is needed to hold them (Phase 4). De-dupe is close by close: a re-export with a new close of a trade already in adds that close to the trade, never a second trade.

## Done on 19 Nov (1C-vii, branch `phase-1c-vii-add-import`, PR #10 on top of PR #9)
- **Lab routes:**
  - `/lab/add-trade` (empty), `/filled` (19 Nov: risk $1,000, planned 2R, net +1.95R), `/no-stop` (stop on the profit side: No stop flag with the reason), `/missed` (planned entry, stop, target and time).
  - `/lab/import` (time zone, file currency, Choose file, two lab samples), `/import/preview` (1 new, 11 skipped), `/import/first` (12 new, 6 need their initial stop), `/import/done` and `/import/first/done` (Undo import asks first).
- **Data:** `apps/web/src/lab/trade-entry.ts` (form model through core `computeR`, `validateStop`, window and session) and `import-data.ts` (the export's exact columns, server time to UK, RFC 4180 fields, grouping by Position ID, close-by-close de-dupe, additions, initial-stop status, row-total check). Swap is stored as a positive charge.
- **Reviews:** rules-auditor and ui-reviewer findings fixed (fill order, exit lots must match entry lots, half-typed input never throws, a missed trade ignores leftover fills, target on the profit side for planned R; header controls, labels, ochre invalid state, Choose file, mapping collapsed under the table).
- **Not yet:** saving, real file reading and XLSX (Phase 4). The upload card has no "how to export from cTrader" pane beside it (TradeZella has one); add it with our own steps when the real import is built. The shared Input still shows `aria-invalid` in crimson; the stop fields override it with ochre until Q27 is decided.
- **Add trade and Import approved by Ikram (19 Nov)** on the PR #10 preview.


## Decided on 19 Nov (1C-viii, Notebook)
- **Day journal notes:** the Pre-Market Bias Memo template, unfilled, plus an empty Session review, labelled "Sample". No journal text is invented. Today (19 Nov) has an open journal (plan done 07:12, not finished), so the streak stays 13 (Q8).
- **Sessions Recap folder:** one note per finished day (13, 2–18 Nov), holding that day's Finish my day review. Session review, mood, sleep and confidence read "Not recorded". Every note is labelled "Sample".
- **Notebook plan conditions (Ikram):**
  - privacy masks lots, commission, gross, net $ and Net ROI at the data layer; R and pips stay visible;
  - Net ROI stays masked in privacy, in line with Q49;
  - stop and target come from the trade fields only; the old 12 Oct note levels show as a labelled legacy line with a Data quality flag;
  - templates are checked against audit_rubric §1–§3;
  - all counts are derived from the data;
  - the rows are shaped like the `notes`, `note_folders`, `templates` and `daily_entries` tables;
  - the folders form an ARIA tree, the notes a list with a live search count, and focus-order tests cover them;
  - Net ROI is net ÷ balance before the trade (Q30), with a tooltip;
  - a day's result is ±0.1R on its summed net R (Q46).
- **Templates:** each folder has its own default. The star table is the default for trade notes and the memo for day notes. audit_rubric §2 is added verbatim as "Trade review (full)".
- **Trade notes:** every trade has one, as in TradeZella; 19 Nov's is empty until it is reviewed. **Totals:** the reviewed notes cover the 11 reviewed trades, +8.62R, 4 W / 3 BE / 4 L. With 19 Nov they give the Derived line (+10.57R, 5 W / 3 BE / 4 L). The "+7.47R, 7 W / 1 BE / 4 L" in the plan conditions matches nothing in the fixtures (Q54).

## Done on 19 Nov (1C-viii, branch `phase-1c-viii-notebook`)
- **Lab routes:**
  - `/lab/notebook` (the 18 Nov trade note);
  - `/notebook/trade/[day]`: 16 Nov (automatic fail), 12 Oct (legacy levels; % mode falls back to $), 19 Nov (empty note, Use a template);
  - `/notebook/trade/19-nov/templates`;
  - `/notebook/day/[day]`: 18 Nov, 19 Nov (in progress), and 4 Nov with no trades;
  - `/notebook/recap/[day]` and `/notebook/my-notes` (empty state).
- **Layout:**
  - folders as one ARIA tree (All 40, Favorites, Trade Notes 13, Daily Journal 14, Sessions Recap 13, My notes, Trash) and Add folder;
  - a note list with search;
  - an editor with a stats strip (View trade details) or a day strip (summed net, W/BE/L, day result) above the toolbar and the review, or the memo and Session review.
- **Elsewhere:** the sidebar Notebook item is live, and the Trade page's Daily journal tab links to the day note.
- **Data:** `apps/web/src/lab/notebook-data.ts`, with `reviewLevels` used by the Trade page and the Notebook.
- **Templates:** the picker lists only the folder's templates.
- **Review:** the structured review (Trade page and Notebook) now has Variation, DXY and FRVP as "Not recorded", plus Lots, Risk % and Result (masked in privacy). Pips are in mono.
- **Reviews:** rules-auditor and ui-reviewer findings fixed (12 Oct %, today's journal, empty trade notes listed, legacy wording from the issues, per-folder templates, Q46 synthetic tests, `finishedAt` and `planDoneAt`; sticky list with the open note in view, outline "View in Trades", no repeated date, tree names, New note in the empty state).
- **Not yet:**
  - missed and sample trades are not filtered (no trade type in the fixtures);
  - "My notes" is kept as a custom folder; feature-parity calls it a system folder of kind `free` (to confirm);
  - "+" new-note buttons on the folder rows.

- **Notebook approved by Ikram (21 Nov)** on the PR #11 preview.

## Decided on 21 Nov (1C-ix, Models)
- **No Core Playbook.** SLQ, Traditional SMC and SMC 2.0 are separate top-level items, one strategy each. The UI label is **"Models"** (sidebar, titles, breadcrumbs); the tables keep the names `strategies` / `strategy_versions`. To update: design-direction §2.1 and §2.9, and master-plan §4 seeds (Core Playbook becomes three model strategies) in the Phase 3 spec.
- **Model and Strategy are one field** on trades and in the filters. The filters offer a "No model" option for discretion trades.
- **Rules tab = the rubric.** One group per star I–V with the model's audit_rubric §1 criterion, then the automatic fails that apply to the model. Dual sweep applies to SLQ and SMC 2.0 only. No rule checklist is invented.
- **Versions:** each model shows its current version and "reviews keep the version they were graded on". No sample earlier version.
- Routes: `/lab/strategies`, `/lab/strategies/slq`, `/traditional-smc`, `/smc-2-0`, tabs as path segments. Headline cards compare the three models.

## Done on 21 Nov (1C-ix, branch `phase-1c-ix-models`)
- **Core:** `RUBRIC_CRITERIA` (audit_rubric §1 per model, repeated text kept once), `AUTOMATIC_FAILS.appliesTo` (dual sweep: SLQ and SMC 2.0), `automaticFailsFor`, `validateAutoFail`. A web test checks every criterion against the doc cell by cell.
- **Lab routes:**
  - `/lab/strategies` and `/grid`: "Models", the best-performing model as the hero card, three more headline cards, three flat rows (missed trades "not tracked yet").
  - `/lab/strategies/<slq | traditional-smc | smc-2-0>` and `/rules`, `/taxonomy`, `/trades`, `/missed`, `/notes`, `/versions`: header with net as the hero, day win rate, duration and W/BE/L; Overview (stats, minimum reward, risk, setups); Rules (stars I–V with follow rate over reviewed trades, net / PF / win rate over the trades that passed, automatic fails for the model, A+ modifier note); Taxonomy (Session and Execution Window marked derived); Versions (current version, reviews graded on it).
- **Elsewhere:** sidebar "Models"; the Filters' Strategy category is now **Model** (SLQ, Traditional SMC, SMC 2.0, No model) and General no longer repeats it; the trade page shows Model (linked) in place of "Strategy: Core Playbook", and its Strategy tab names the version the review was graded on ("not reviewed · current version" when unreviewed) and links "View model".
- **Data:** `apps/web/src/lab/models-data.ts`; fixtures and trade pages carry `versionId`. Tests: the three models sum to the Derived line; follow rates equal `disciplineScore` per model; no fixture flags a fail outside its model.
- **Reviews:** rules-auditor (version label from the review, `validateAutoFail`) and ui-reviewer (list hero, greying only under 10 trades, plain copy, distinct SMC 2.0 icon, "Edit rubric" in place of "Add rule group", header menu) fixed. Doc questions Q55–Q58.
- **Not done, to confirm (Ikram):** the list has no row checkboxes, column gear, pagination or My / Shared / Templates / Backtest tabs (three rows, single user); tabs sit under the header card rather than inside one card; no image slot on the model header.
- **Not yet:** missed and sample trades (no trade type in the fixtures).

- **Models approved by Ikram (21 Nov)** on the PR #12 preview.

## Decided on 21 Nov (Q55–Q58 and data)
- **Q55:** `dual sweep violation` is a Mistakes tag for SLQ and SMC 2.0 only. It is hidden on Traditional SMC and rejected by `checkTradeTags` (`Tag.models`). The taxonomy version stays 2026-11-18.1: the scope matches the tag's own description, no fixture is affected, and bumping it would contradict Q57 (version 1 dated 18 Nov). The rules-auditor would have bumped it; revisit when Phase 3 stores tag checks.
- **Q56:** a star's net, profit factor and win rate on the Rules tab are over the trades that passed it.
- **Q57:** version 1 stays dated 18 Nov; its publish date and the review dates are unrelated.
- **Q58:** the DXY direction check (audit_rubric §1) is shown under star II on the Rules tab (`DXY_DIRECTION_CHECK`, checked against the doc).
- **Data:** current TradeZella data may be used for lab and test data. When Chartemis is complete it starts with fresh data, and **no old data is imported** (no TradeZella history import, in V1 or V2). master-plan §1 and §5 and feature-parity decision 8 updated.

## Decided on 21 Nov (1C-x, Progress Tracker)
- **Rules:** the five master-plan seeds. Prepare: Journal by 07:00. Trade: Playbook match (every trade has a model), Stop-loss match (every trade has a usable stop), Max loss per trade, Max loss per day (realised day loss within −2% of the day's starting balance, risk_management §3). Reflect has no seeded rule.
- **Journal by 07:00 on past days** is "not recorded" (no plan times in the fixtures). It is left out of those days' scores and the follow rate; only 19 Nov (missed at 07:12) counts.
- **Max loss per trade:** passes when the loss is no bigger than the trade's planned risk plus its own commission and swap. A full stop passes; a widened stop or slippage fails.
- **Scoring:** day score = rules met ÷ rules decided. Trade rules are not applicable on a no-trade day. Perfect day = every decided rule met. Streak = consecutive Mon–Fri perfect days, skipping days with nothing decided. Follow rate = met ÷ decided.

## Done on 21 Nov (1C-x, branch `phase-1c-x-progress`)
- **Core:** `packages/core/src/progress/` — the five rule evaluators, `scoreDay`, `streaks`, `followRate`; boundary tests (risk + costs exactly, −2.00% / −2.01%, open day, negative costs rejected).
- **Lab:** `/lab/progress` (perfect-day streak as the hero, best streak and perfect days, period score, today 3/4 with "1 open", today's rules by Prepare / Trade / Reflect, Mon–Fri day-score heat map with dashed "nothing to score" cells, current rules with Average, rule streak and follow rate) and `/lab/progress/edit` (look only). Sidebar item live; the Dashboard heat map now shows day scores, Mon–Fri.
- **Data:** `apps/web/src/lab/progress-data.ts` (rows shaped like `progress_rules` / `progress_checks`). Fixture month: 11 perfect days, streak 11 (today is open, so it neither extends nor breaks it); period 47 of 48 checks met. The day's worst dip is a % of balance, so it is masked in privacy.
- **Reviews:** rules-auditor (today's score on the decided basis, open before not-applicable, negative costs rejected, weekend trade days still scored) and ui-reviewer (contrast of empty and 0% cells, one hero, Average column, privacy, weekday heat map, plain format labels) fixed.
- **Not done, to confirm:** heat-map cells are reachable by hover only (no keyboard tooltip); period score uses a bar, not TradeZella's semicircle gauge; no "Today" jump on the heat map.

- **Progress Tracker approved by Ikram (21 Nov)** on the PR #13 preview.

## Decided on 21 Nov (Q59–Q66, Progress Tracker)
- **Q59:** Max loss per trade also checks the risk cap: planned risk ≤ 1% of the balance before the trade (0.5% for discretion, or while the −5% drawdown rule has cut risk). Core `riskCapPct`. The fixture month stays at 1% throughout (tested).
- **Q60:** a trade with no stop is counted once: Stop-loss match misses it; Max loss per trade does not apply to it.
- **Q61–Q62:** Max loss per day is "open" for the whole unfinished day, even before the first trade. An unfinished day neither extends nor breaks the perfect-day streak. The fixture streak is now **11** (today is still open).
- **Q63:** a discretion trade misses Playbook match.
- **Q64:** ending the day at exactly −2.00% meets Max loss per day; beyond it misses.
- **Q65:** today's score is 3 met of 4 decided, 1 open, on the Progress page, the Dashboard and fixtures.md.
- **Q66:** the journaling streak keeps the Cinzel numeral and the laurels; the perfect-day streak uses Inter.

## Decided on 21 Nov (1C-xi, Settings)
- **Any prop firm:** you add accounts yourself, each with its own firm and firm rules (daily loss, max loss static or trailing, profit target, minimum trading days, weekly / monthly targets, payout dates). Chartemis has no built-in firm list. FTMO 100k · Challenge is the lab's example account.
- **FTMO limits** in the lab: FTMO's published 100k Challenge figures (daily loss 5%, max loss 10%, profit target 10%, at least 4 trading days), each labelled "FTMO's terms" — account data, never playbook rules. Your own risk rules (risk_management) are shown apart, for all accounts.
- **Settings navigation:** as TradeZella — a Settings menu replaces the main sidebar, with a back link; content in a centred column. Profile, Notifications, Notebook and Connections are listed but disabled.

## Done on 21 Nov (1C-xi, branch `phase-1c-xi-settings`)
- **Shell:** a Settings menu replaces the main sidebar (Back to app; Profile, Notifications, Notebook, Connections marked "Soon"); centred column; the view-mode switch sits in the Settings header so privacy works there; the avatar menu opens Settings.
- **Accounts (any prop firm):** list with each account's firm rules in its row and the source; `/accounts/add` and `/accounts/ftmo-100k`: the account form with optional firm rules (daily loss with "percent of" and reset time, max loss static or trailing, profit / weekly / monthly targets, min trading days, payout dates); checks in ochre, focus moves to the first problem; balances masked in privacy. "Your rules (all accounts)" from risk_management, read only, with sources (drawdown rule in full, limit orders, stop never widened, minimum reward).
- **Trading:** Markets (forex only) and the per-account breakeven threshold (±0.1R); the account form links here.
- **Rules & Fees:** TP/SL info strip and empty state; commissions table ($5 per lot round turn) and the Add rule dialog (per lot or per execution).
- **Tags:** Categories and Tags tabs; descriptions, derived marks, Used counts, search with a live count.
- **Import history:** the two lab sample imports, each with its own date range; only the newest can be undone, after a confirm.
- **Data:** `apps/web/src/lab/settings-data.ts` (tests: FTMO account valid with its source, balance = Derived end balance, breakeven ±0.1R both signs, form checks, commission reproduces every fixture cost, Used counts, import samples).
- **Reviews:** rules-auditor and ui-reviewer findings fixed. Not done: disabled primary buttons still show a faint gold; Back to app always opens the Dashboard; no import date column (the samples have no import time).

- **Settings approved by Ikram (21 Nov)** on the PR #14 preview.

## Decided on 21 Nov (Q67–Q70, Settings)
- **Q67:** FTMO's daily loss resets at 00:00 Prague time (FTMO's terms).
- **Q68:** daily loss records both what it is a % **of** and where it is **measured from** (balance, equity, or the higher of the two at day start). The FTMO account is set to the balance at day start (to confirm, Q71).
- **Q69:** tag Used counts cover every trade, all accounts (tags are shared).
- **Q70:** the breakeven threshold stays 0–1R.

## Decided on 21 Nov (1C-xii, empty states and sign-in)
- **Empty states** are the real screens for a brand-new account (an account, no trades yet), each with one clear next step; plus a loading page. Chartemis starts with no data, so these are day one.
- **Q20 closed: no slogan** on empty states. Column + plain message + one action; each slogan keeps its single home.
- **Sign-in:** one screen for `/lab/sign-in` and the real `/sign-in` and refused page; auth logic unchanged.

## Done on 22 Nov (1C-xii, branch `phase-1c-xii-empty-sign-in`)
- **Empty states** (`/lab/empty` and `/dashboard`, `/trades`, `/reports`, `/models`, `/progress`, `/start-my-day`, `/loading`): a brand-new account on Mon 23 Nov at 06:45. Every empty figure is "—" (never 0R or 0%); one next step per screen (Import trades, Start my day, View the SLQ rules); Start My Day opens on Plan & Trade with the unfilled memo and Choose template; Progress shows "No streak yet" and today's rules open or "No trades"; the loader keeps its slogan; Dashboard-shaped skeletons.
- **Core:** Journal by 07:00 follows the lenient Q72 rule (below).
- **Sign-in:** one screen (`components/sign-in/sign-in-screen.tsx`) for `/lab/sign-in`, `/lab/sign-in/refused` and the real `/sign-in`: the night sky stays dark in both themes, a bow constellation (curved limbs, drawn string, arrow with head and fletching) drifting slowly and still under reduced motion, the Cinzel headline, one Google button first in the tab order; the refusal is ochre with "Use another Google account, or ask for access."
- **Reviews:** rules-auditor (07:00 boundary, exhaustive rule mapping, one clock) and ui-reviewer (sky pinned to Midnight, bow redrawn, no zero hero, real tab links, Reports ▾, one next step, Start My Day Plan tab) fixed. Not done: the new-moon glyph has no lit rim on `raised`.

- **Empty states and sign-in approved by Ikram (22 Nov)** on the PR #15 preview.

## Decided on 22 Nov (Q72, Journal by 07:00, lenient)
- Open before 07:00 with no plan (neither pass nor miss).
- **Pass** if the plan is first saved by 07:00 (on time), **or** after 07:00 but no later than the day's first entry (shown with a "late" chip). After 07:00 with no plan and no entry yet it stays **open, due before the first entry** — never missed for lateness alone.
- **Miss** only if a trade is opened with no plan saved, or the plan is first saved after the first entry.
- No trades and no plan at day close = skipped (not applicable).
- Always the plan's **first-saved** time, never the last edit. The rule's tooltip shows on-time and late counts. Late counts as a pass for the follow rate and perfect days.
- Built so the result cannot flip later: a late plan with no trade yet stays **open** until the first entry or the day's close (a trade imported afterwards could predate the plan); times compare to the second; `now` is required while the day is open. Phase 4 stores the plan's first-saved time separately and never overwrites it.
- Effect on the fixtures: 19 Nov (plan 07:12, first entry 08:42) is now **met, late**, so today is 4 met of 4 decided, 1 open (Progress page, Dashboard, fixtures.md); the month is 48 of 48 checks met; past days stay "not recorded". Core `journalBy` takes the first-saved time, first entry and day state.

## Decided on 23 Nov (Q73–Q76 and Q78, Gate D preparation)
- **Q73:** "Return per pip" is now **"Pip value"** (lots × pip value), because the old label showed a positive amount on a losing trade.
- **Q74:** **Expectancy = sum(net R) ÷ closed trades**, breakevens and all commissions, fees and swap included. It replaces (win rate × avg win) − (loss rate × avg loss). Written into CLAUDE.md and feature-parity. A No stop trade has no R, so it is left out and never counted as 0R; a set with no R shows "— no trades with R". Fixture month: **+0.88R** (was +0.89R). Expectancy and Average realized R now share one calculation.
- **Q75:** SMC 2.0 keeps every trend phase and POI selectable, so a failure can be recorded. The rubric is unchanged.
- **Q76:** expectancy (and Average realized R, the same figure) is **coloured by its sign as displayed**. The ±0.1R band applies to trades and days, not to an average. A figure shown as 0.00R has no colour, and under 10 trades it is still greyed.
- **Q78:** a trade with no R (12 Oct) keeps a **neutral net figure** in the Notebook and on the Trade page, because win/loss is decided on R. Its Gross P&L keeps its sign colour.

## Done on 23 Nov (Gate D preparation, branch `phase-1c-xii-empty-sign-in`, PR #15)
- **Checklist:** `docs/phases/gate-d-checklist.md` lists all 144 lab URLs: 81 in `routes.ts` and 63 built pages that are not. The 63 stay out of `routes.ts`, so `pnpm screens` still does not capture them; they were captured separately in both themes for this review.
- **Reviews:** ui-reviewer on the 63 pages (0 blockers, 17 major, 13 minor), rules-auditor (16 code defects, 1 doc gap, 2 questions), ui-reviewer again (3 issues). All fixed except the items below.
- **Rules and stats:** A+ profile anchor per model; recap "Fix this first" says when no mistake cost R and lists mistakes that outperformed; no clean reviewed trades = cost can't be measured; a mistake level with the clean trades is not called outperformed; display signs and pips follow the rounded value.
- **Screens:** breakeven shown as breakeven in the Notebook and on the Trade page; review note has News and Mistakes; flat Running P&L lines and solid entry/exit markers; model names in the Model tag report; Win % axis 0–100; "View in Trades" opens that day; Model header, counts and Missed action; Trade hero says "Gross pips" in pips mode.
- **Not done:**
  - Only expectancy and average realized R leave out No stop trades. Net R, W/BE/L, averages and mistake cost still read the fixture R, which every fixture trade has. **Make R nullable on the row and filter every R aggregate in Phase 4**, before real data.
  - SLQ clauses stay in verbatim rubric and tag text on SMC pages.

## Decided on 23 Nov (Part 3 of the Gate D checklist)
- **Q8:** a day counts toward the journaling streak only once finished. An open today neither adds nor breaks it (streak 13).
- **Q15:** screens with no TradeZella capture are accepted as built and judged at Gate D.
- **Q16:** controls stay outlined with the derived `--control-border`.
- **Q17:** the A+ laurel marks a **5/5 review with no automatic fail**. The FRVP modifier is a plain "+ A+ FRVP" label and earns no laurel; it is not shown yet because the fixtures hold FRVP as "Not recorded".
- **Q19:** Mistakes tags are ochre, a failed star is neutral, crimson is for rule breaks, automatic fails and limits hit. Written into `tokens.json`.
- **Q21:** the Health radar keeps labelled placeholders until the Phase 5 spec *(29 Nov: the formula is adopted, real values in 5B)*.
- **Q24:** design-direction wins: `tokens.json` now has page title 0.03em and label 12px.
- **Q26:** checked boxes and switches are neutral. They already were, so no screen changed; a test now guards it.
- **Q27:** destructive = neutral outline with a bin icon and a confirm step; invalid fields are ochre in every shared control.
- **Q28:** Roman numerals I–V stay in review star lists.
- **Q54:** the fixture totals are right (+8.62R reviewed, +10.57R with 19 Nov); "+7.47R" was an error in the old plan.
- **Q79:** a Mistakes tag does not block the laurel, so 12 Nov (5/5, `entry can be refined`) keeps it.
- **Q80:** an unresolved No stop or Data quality flag withholds the laurel until it is fixed. The stars stay, so 12 Oct shows 5/5 with no laurel.

## Done on 23 Nov (Part 3 build)
- **Laurel:** core `isAPlusExecution`; `APlusLaurel` on star ratings (Trade page, trade log, review) and the Notebook list, with a small drawn glyph at 20px and below. Bronze at rest; one gold shimmer per trade per browser session on the Trade page, off under reduced motion. Seven of the 12 month trades earn it (5, 6, 9, 12, 13, 17, 18 Nov); 12 Oct does not (Q80).
- **Focus:** a focused invalid field now shows the focus ring; the invalid style used to hide it (found by ui-reviewer, with an e2e test).
- **Reviews:** rules-auditor and ui-reviewer findings fixed. The shimmer's single run per session is from the code, not seen in motion.

## Decided on 23 Nov (Gate D build choices)
- **Trades:** commissions stay in $ in every mode (labelled, masked in privacy). Day and week cards show "of N" and are not greyed. R mode shows "Net R" once.
- **Start My Day:** the timer and Stop trading stay in the ritual bar (design-direction §4). The Review KPIs stay in a middle column.
- **Notebook:** "My notes" is a built-in system folder of kind `free`.
- **Models:** the list stays three simple rows (no checkboxes, column gear, pagination or extra tabs). Tabs stay under the header card, with no image slot.
- **Progress:** the heat map is keyboard reachable. The period score stays a bar, with no Today jump.
- **Settings:** disabled primary buttons are neutral, because gold means an available action. Back to app still opens the Dashboard; the import date column waits for real imports (Phase 4).
- **Empty states:** the new moon has a clearer rim.

## Gate D approved (23 Nov)
- **Gate D approved by Ikram (23 Nov 2026)** on the PR #15 preview, commit `a291bff`: every lab screen in both themes (`docs/phases/gate-d-checklist.md`). This also closes the 1B exit (`/lab/system`).
- Phase 1 is done except merging the PR stack and prod Supabase.

## Merged on 23 Nov
- **PRs #1–#15 merged into `main`** in order with merge commits, on Ikram's go-ahead. `main` is `cf06344`, its files match the PR #15 head (`629e7ee`), and CI and Vercel are green on it. The phase branches are kept for now.
- **Prod check (23 Nov):** `chartemis-prod` is **paused**, so nobody can sign in there. Its Google sign-in setting could not be read while paused. The production URL needs a Vercel login.
- **Prod setup order:** restore, confirm Google sign-in is off (or turn it off), apply migrations 0001–0003, add the allowlist row and enable the hook, set the URL configuration, turn Google sign-in on, then run the two-account test.

## Staging re-test passed (23 Nov)
- **Two-account test passed after migrations 0002–0003** (reported by Ikram): the allowed account signs in and the second is refused.
- **Checked in staging:** 1 user, 0 users off the allowlist, and all 33 checks from `supabase/tests/allowlist_email.sql` pass. The allowlist has 2 rows, so confirm which address or addresses prod should get.

## Prod Supabase live (23 Nov)
- **Set up on Ikram's go-ahead:** `chartemis-prod` restored, migrations 0001–0003 applied, one allowlist row (Ikram's address), Before User Created hook enabled, URL configuration set, Vercel Production variables set and redeployed. The production URL is `chartemis-xi.vercel.app` and still needs a Vercel login.
- **Sign-in methods:** Google only. Email and phone are off. Sign-ups are on, so the hook is what keeps other accounts out.
- **Two-account test passed on production, confirmed in the prod auth logs:** the allowed account signed up at 21:07:11 UTC with the hook passing; a second account was refused by the hook at 21:16:37 UTC with a 403 and has no `auth.users` row.
- **Checked after the test:** 1 user, 0 users off the allowlist. All 33 checks from `supabase/tests/allowlist_email.sql` passed after the allowlist row was added.
- The security advisor's warning on `public.rls_auto_enable()` is Supabase's own event-trigger helper, also present in staging. Left alone.
- **Phase 1 is complete.**

## Decided on 23 Nov (Phase 2, Accounts; spec in `docs/phases/phase-2.md`)
- **Q71:** daily loss is configurable per account: basis, % or fixed amount, base balance, reset time and zone. Bases: start-of-day balance (form default), start-of-day equity (kept from Q68), higher of balance or equity, trailing equity. FTMO's current page uses the midnight balance minus 5% of initial, with floating P&L counted.
- **Trailing:** the daily floor follows the **highest equity today**, restarting at each daily reset.
- **Base balance:** every % firm limit uses it, and a scaling plan can raise it. Initial balance stays.
- **Defaults:** turning on Daily loss prefills 5%, day-start balance, 00:00 Europe/Prague, all editable. No firm names or presets.
- **News flag:** `enforce_news_lockout` controls a **firm** warning only. Ikram's own §4 rules stay on for every account.
- **Q3:** the deepest drawdown resets at a new equity peak; falling back to −5% after restoring cuts risk to 0.5% again; exactly −5.00% cuts and exactly half recovered restores. Written into risk_management §3. **Ikram to mirror it in the claude.ai Trading project.**
- **Q82:** past −10%, risk stays at 0.5% until equity is also better than −5%, so −5% or worse always means 0.5%. Written into risk_management §3. **Ikram to mirror it too.**
- **Q83:** base balance may be below initial balance, with a warning on the form.
- **Q84:** names are unique among active accounts, so an archived name can be reused.
- **Q85:** equity exactly on a firm's floor shows as hit.
- **Q13:** the money view mode shows the account's currency; a mixed-currency selection never adds money together.
- **Q14:** default account types are added per user by an idempotent step on first use, with no trigger on `auth.users`. Phase 3 seeds follow the same pattern.
- **Also:** the table stays `accounts`; personal risk rules stay read-only in core `RULES`; accounts are archived, never deleted; "Percent of" is replaced by Base balance.

## Done on 23 Nov (2A, branch `phase-2a-accounts-data`)
- **PR #16 merged** into `main`.
- **Migrations 0004–0007** (`account_types`, `accounts`, `account_rules`, `prop_transactions`, `seed_account_types`, then the audit's hardening, reset-zone check and NaN checks) are applied to **staging only**. Prod has not been touched. `database.types.ts` is regenerated.
- **Core:** `packages/core/src/accounts/` (`limitAmount`, `dailyLossFloor`, `maxLossFloor`, `profitTargetBalance`, `floorStatus`, `isValidTimeZone`, `tradingDay`, `drawdownRiskState`). RULES_VERSION 2026-11-23.1; the Models lab keeps version 1 pinned to 2026-11-18.1 for rules and taxonomy. `zonedWallTimeToUtc` now handles repeated and skipped hours in every zone.
- **Security:** `supabase/tests/accounts_rls.sql` passes on staging and rolls back, so no test data is kept.

- **Not yet (Phase 4):** a cTrader time inside a skipped DST hour should be flagged as bad data at import. Two such closes on one position would otherwise map to one instant and de-dupe to one.

## Decided on 23 Nov (2B)
- **Phase 2A approved by Ikram (23 Nov)** on PR #17.
- **Q89:** an archived account can only be renamed or restored.
- **Q90:** an account's currency is set once, when it is added.
- **Q91:** real accounts have an optional Rules source field.
- **Q92:** the Dashboard slogan stays hidden until the real Dashboard has data (Q20).

## Done on 23 Nov (2B, branch `phase-2b-accounts-settings`)
- **Real pages:** `/` (empty Dashboard with one next step), `/settings/accounts`, `/add`, `/[account]`, `/settings/trading`, on the real shell. Screens not built yet show "Soon".
- **Saving:** migrations **0008–0010** (`save_account`, `save_breakevens`, archived guards on accounts, rules and transactions, currency lock) are on **staging only**. Server actions check the user, rebuild the input and validate it.
- **Lab:** `/lab/app-shell`, `/with-account`, `/accounts`, `/archived` show the signed-in variant on fixtures and hold no path to the database.
- **Shared controls:** a solid focus outline on buttons, inputs, selects and switches, because the soft ring failed 3:1 on gold.
- **First staging test (Ikram, 24 Nov):** an account saved, archived and listed correctly. His form notes are fixed: Add custom type from the Type field, required fields marked, example placeholders, whole-day minimum trading days, no unit switch on Add account (a new account's amounts always show), account names look clickable, drawdown rule last and full width, and a tooltip on Backtest.
- **2B approved by Ikram (24 Nov)** after the second staging test on the PR #18 preview.

## Decided on 24 Nov (2C)
- **Q93:** with accounts in different currencies selected, the money view is off and says why. R and pips still work, and money is never added across currencies.
- **Q94 and Q96:** before any trade, the challenge widget measures from the **base balance**: target, floors and 0 of N trading days. Equity-based floors show "Needs live equity".
- **Q95:** fees, resets and payouts: a total for each, plus "Net from the firm" = payouts − fees − resets. They don't change balances or limits (Q81 stays open). *(Q81 closed 26 Nov: payouts and resets change the balance; fees never do.)*
- **Q97:** the challenge card says when the firm's trading day began, with its reset time and zone.

## Done on 24 Nov (2C, branch `phase-2c-accounts-selector`)
- **Account selector** on the real Dashboard (all active accounts, one or several, archived behind "Show archived"), stored in an httpOnly cookie and re-checked against the user's own accounts.
- **Challenge widget** (`/lab/challenge`, `/lab/challenge/states`) and **Fees and payouts** on the account page. The unit switch shows the account's currency.
- **Real Dashboard = the Gate D empty Dashboard** (Ikram, 24 Nov): same header, Start my day banner, "—" KPI row and No trades card, with the challenge cards under the KPIs. Filters, date range, Start my day, Import and Add trade show in place but disabled ("Soon") until trades exist.
- **2C approved by Ikram (24 Nov)** on the PR #19 preview. **Phase 2 is built and approved.**
- **Migration 0011** (staging only): removing a whole user works even with an archived account that has fees or payouts.

## Phase 2 live (24 Nov; from PR #20, closed as folded in here)
- **Prod migrations 0004–0011 applied** on Ikram's go-ahead. On prod, `accounts_rls.sql` passes and rolls back, all 33 allowlist checks pass, and the security advisor shows nothing new.
- **PRs #17, #18 and #19 merged** into `main` in order with merge commits. `main` was `760af9f`; after each merge its files matched the tested PR head. CI was green on it.
- **Checked on prod:** Ikram signed in at 09:00 UTC and the five default account types were created for him (Evaluation, Funded, Personal, Demo, Backtest).
- **Phase 2 is complete.**

## Decided on 24 Nov (Phase 3, Models; spec in `docs/phases/phase-3.md`) *(superseded 25 Nov 2026: see "Decided on 25 Nov"; kept as history)*
- **Q98:** you edit criteria, automatic fails and tags in the app. Publishing creates a new version and shows the change as a diff to copy into the docs and the claude.ai Trading project.
- **Q18 (closed):** any automatic fail makes the verdict "Rule break, review required", whatever the stars, and adds its Mistakes tag. Written into audit_rubric §1. **Ikram to mirror it in the claude.ai Trading project.**
- **Q29 (closed; superseded 25 Nov by Q101: discretionary is a trade flag and may name a model):** a discretion trade has no model. It keeps the `discretion` Setups tag and carries News, Execution Window, Session and Mistakes (every mistake except `dual sweep violation`, `wrong trigger` included). Written into playbook §8 and audit_rubric §4. **Ikram to mirror it too.**
- **Q99:** each model has an optional checklist you write: groups of rules, each scoped to always, winners, losers or breakevens. It starts empty.
- **Q102 (closed):** audit_rubric is now v3.5, with a change line under its title. `RUBRIC_VERSION` is v3.5 and the seed source is "audit_rubric.md v3.5 §1". The Models lab keeps version 1 pinned to v3.4. **Ikram to mirror the version in the claude.ai Trading project.**
- **Also:**
  - the taxonomy has its own versions, shared by all models;
  - edits are drafts until published, and published versions are locked in the database;
  - seeds come from core `seedPayload()`;
  - the three models are fixed in V1 (label and colour can change).

## Done on 24 Nov (3A, branch `phase-3a-strategies-data`)
- **Core:** `packages/core/src/strategy/` (`reviewVerdict`, `mistakeTagsFor`, `versionDiff`, `taxonomyDiff`, `diffForDocs`, `seedPayload`, `strategyProblems`); `checkTradeTags("discretion", …)`; `MODEL_LABELS`, `RUBRIC_VERSION`. The Model category is scoped to the three models, so `TAXONOMY_VERSION` is 2026-11-24.1 (the Models lab keeps version 1 pinned to 2026-11-18.1).
- **Migration 0012** is on **staging only**, applied with Ikram's go-ahead on 24 Nov. It has nine tables with RLS and column grants, lock triggers on published versions, and the seed / draft / publish / discard functions.
  - On staging, `strategies_rls.sql` gives `ALL_CHECKS_PASSED`, `accounts_rls.sql` still passes and all 33 allowlist checks pass.
  - `database.types.ts` is regenerated.
  - The security advisor lists only the seven functions meant for signed-in users (each checks the caller, none open to anon), plus Supabase's own `rls_auto_enable`.
  - Prod is untouched.
- **Rules audit fixed:**
  - the lock guards take a share lock on the parent version, so an edit in flight can't land after Publish;
  - a cascade passes the lock only when the user or parent is gone;
  - publish and seed refuse dual sweep on Traditional SMC, and a fail whose Mistakes tag is not in the taxonomy;
  - a taxonomy publish refuses dropping a Mistakes tag in use, a missing Setups or Mistakes category, a Setups tag with no model, a mixed pick group, and a model listed twice;
  - `mistakeTagsFor` takes the graded version's fails;
  - core `taxonomyProblems`, plus duplicate rule titles in `strategyProblems`.
- **Screen knock-on:** Settings → Tags now shows the Model category's scope as "SLQ, Traditional SMC, SMC 2.0" in place of "All" (Q29).
- **Not yet:** the Q18 verdict display on the Trade page and in the trade log (3B). The lab still shows "Automatic fail" in place of the verdict.
- **3A approved by Ikram (24 Nov)** on PR #22.
- **Migration 0012 on prod** (24 Nov, on Ikram's go-ahead):
  - On prod, `strategies_rls.sql` and `accounts_rls.sql` pass and roll back, and all 33 allowlist checks pass.
  - The security advisor shows the same list as staging, nothing new.
  - Prod has 1 user and no models yet; they are seeded on first visit in 3B.
  - The CLI is linked back to staging.
- **Next:** merge PR #22, then 3B (real Models pages). (Done: PR #22 and #23 merged.)

## Decided on 24 Nov (3B)
- **PR #21 merged first** (Ikram's approval), so the Models pages use its loading pattern. PR #20 (docs: Phase 2 live on prod) was later closed and folded into this handoff (see "Phase 2 live").
- **No trades yet:** a model's page keeps the approved layout with every figure "—". Rules, Taxonomy and Versions show the saved content; Trades, Missed and Notes show empty states with Import shown as "Soon".

## Done on 24 Nov (3B, branch `phase-3b-models-pages`)
- **Real pages:**
  - `/models`: the Gate D empty Models screen, on the real shell;
  - `/models/[model]` and `/[model]/[tab]`: the approved detail layout, prerendered frames with the content streamed in behind shaped placeholders;
  - the sidebar's Models item is live.
- **Seeding:** `loadModels()` reads the nine 0012 tables in one parallel round trip. On the first visit it calls `seed_strategies(seedPayload())` and reads again.
- **Mapping:** `lib/models/mapping.ts` maps rows to core content (tested: the seeded rows give back exactly the core constants) and to the page view. Version 1's change note reads "Seeded from audit_rubric.md v3.5 §1".
- **Components take data in:**
  - `ModelDetail` takes one view, so the lab and the app share it;
  - the empty list is `ModelsStarter`;
  - the Dashboard and Models headers share `AccountControl` / `UnitControl`.
- **Core:** `tagsForModel` (the Models taxonomy filter); `reviewVerdict` also takes a yes/no.
- **Q18 display:** a review with an automatic fail shows "Rule break, review required" and the Automatic fail flag; the compact table flag says so too.
- **Lab:** `/lab/app-shell/models` and its detail tabs show the real components on the seeded rows (no database).
- **Reviews fixed:**
  - server: the first-visit seed (a write) now runs only after the sign-in and allowlist check; reads fetch only the current versions, so PostgREST's 1000-row cap can't cut the taxonomy short; a seed still committing is read as "not yet"; account changes revalidate `/models`;
  - rules: an edited version no longer claims "rubric v3.5"; the Notebook list shows Q18's "Rule break" with the automatic fail; the fixture test checks that every automatic fail is a rule break; fail counts show "—" before any review; the lab's seed is dated 24 Nov.
  - UI:
    - model names in the list look like links, with each model's icon;
    - empty figures keep their (i) definitions;
    - tag descriptions come from the saved taxonomy;
    - Versions has a Rubric column, and the Taxonomy tab names its taxonomy version;
    - the repeated "Rule break" badge under the Q18 verdict is gone;
    - the row menu offers Rename and Colour (Soon), not Archive.
  - UX:
    - a model's header and tabs are drawn once by `models/[model]/layout.tsx`, so switching tabs streams only the tab body (no flicker, focus stays on the tab);
    - each tab has its own page title;
    - one line under the header says why the figures are "—";
    - the Rules tab states the Q18 consequence;
    - "Soon" reads the same everywhere in the app; Notes shows an empty state;
    - a failed tab keeps the shell, with Try again and Back to Models;
    - the skeletons say what is loading.
- **Not done (minor, from the reviews):**
  - no branded 404 page;
  - the sidebar's Models item stays `aria-current="page"` on a model's tabs;
  - version 1's date reads "Published" though it was set up on first visit;
  - the Q99 checklist has no placeholder card (it comes with 3C editing);
  - the DXY check and A+ note come from core, not the saved version (resolved in the 3C plan: read only from core, labelled not editable, not versioned).

- **3B approved by Ikram (24 Nov)** on the PR #23 preview.
- **PR #23 merged** into `main` (24 Nov, merge commit `1d467ba`, CI green).

## Decided on 24 Nov (3C plan, Q100, Q104, Q105) *(superseded 25 Nov 2026: see "Decided on 25 Nov"; kept as history)*
- **Q104:** an edited version names what it came from: "Version 2 · edited from version 1 (rubric v3.5)"; version 3 reads "edited from version 2". Migration 0013 makes `start_draft` and `start_taxonomy_draft` leave `source` blank, so only the seeded version 1 names a doc version.
- **Q105:** Q18 (an automatic fail is a rule break) is a **fixed rule** in core `reviewVerdict`, not part of the versioned rubric. It applies to every version, version 1 included, and the editor can't switch it off.
- **Q100:** both publish refusals stay: no dual sweep on Traditional SMC (audit_rubric §1), and each fail's Mistakes tag must exist in the latest published taxonomy.
- **DXY and A+:** the DXY direction check and the A+ modifier note stay read only from core, labelled "From audit_rubric v3.5 · not editable". They are not versioned.
- **Also:**
  - publishing a draft with no changes is refused by the app;
  - the three automatic fails are the only ones possible (0012's key check), so the editor switches them on or off and edits their label and Mistakes tag;
  - a whole draft saves in one call (`save_draft`, 0013).
- **3C ships as two stacked PRs:**
  - 3C-i: model editing, publish, Versions with diffs, and 0013;
  - 3C-ii: the taxonomy editor in Settings → Tags.
  Each starts with lab screens for approval.

## Decided on 24 Nov (Q106–Q109, model editing) *(superseded 25 Nov 2026: see "Decided on 25 Nov"; kept as history)*
- **Q106:** a third publish refusal, beside Q100's two: an automatic fail's Mistakes tag must be used on the model (Q55; no `dual sweep violation` on Traditional SMC).
- **Q107:** a rubric criterion is **one line**, because audit_rubric §1 is a table. The editor turns a line break into a space; core and 0013 refuse one.
- **Q108–Q109:** each automatic fail adds **only its own** Mistakes tag, as audit_rubric §1 pairs them:
  - No DXY confirmation → `no dxy confirmation`;
  - Dual sweep → `dual sweep violation`;
  - Wrong trigger → `wrong trigger`.
  The editor shows the tag as fixed text. Core and 0013 refuse any other.

## Done on 24 Nov (3C-i so far, branch `phase-3c-models-editing`)
- **Core:**
  - `versionLabel` / `rubricVersionOf` (Q104) and `isUnchanged`;
  - `versionDiff` sees reorders and case-only renames, and uses plain labels (`OUTCOME_SCOPE_LABELS`, fail labels, never keys);
  - `diffForDocs` keeps a multi-line value inside its bullet;
  - `strategyProblems` refuses a fail's Mistakes tag outside the model's scope (Q106), another fail's tag (Q109) and a multi-line criterion (Q107).
- **Migration 0013** (on **staging** since 24 Nov, Ikram's go-ahead; on **prod** since 24 Nov, see below; on staging, `strategies_rls.sql` and `accounts_rls.sql` give `ALL_CHECKS_PASSED` and all 33 allowlist checks pass; types regenerated):
  - `save_draft` saves a whole draft in one transaction and is the only write path for a version's rows (direct writes revoked);
  - new drafts have a blank `source` (Q104);
  - publish refuses an out-of-scope Mistakes tag (Q55);
  - `strategies_rls.sql` covers all three.
  db-security-auditor: no blocker, findings fixed, re-check clean.
- **Lab (Checkpoint A, for Ikram):**
  - `/lab/strategies/slq/edit`: a sample draft, labelled as such;
  - `/edit/publish`: the dialog with the diff (changed words marked), Copy for the docs and a change note;
  - `/lab/strategies/traditional-smc/edit`: unchanged, so Publish is off; dual sweep not available;
  - `/lab/strategies/slq/versions/1` and `/2` (sample, not published): read only, with content and diff.
  The lab's version 1 stays current, so the approved screens and the fixture reviews don't change.
- **Reviews:** ui-reviewer, ux-reviewer and rules-auditor findings fixed:
  - focus and keys after load;
  - problems that name their place and link to it;
  - Undo, confirm before removing a group, Back guarded;
  - a draft can be saved with a blank criterion; Ctrl+S;
  - scoped Mistakes tags.
- **Checkpoint A approved by Ikram (24 Nov)** on the PR #24 preview.
- **Real pages (3C-i):**
  - `/models/<model>/edit`: the editor on the real shell. A visit writes nothing, and the first Save starts the draft.
  - Server actions `saveDraft`, `publishDraft` and `discardDraft` (`lib/models/actions.ts`). Each:
    - checks the user;
    - rebuilds the input (`parseStrategyContent`, `parseNote`);
    - refuses a stale tab: the version the editor opened on must still be the latest, and the open draft must come from it;
    - maps our own 0012/0013 refusals to plain words.
  - Publish refuses an empty diff and the core problems, then calls `publish_draft` and opens `/models/<model>/version/<n>` with a "published" notice. Discard returns to the Rules tab.
  - Version pages: `/models/<model>/version/<n>`, read only, with the version's content, its diff and Copy for the docs. The Versions tab links each row there.
  - The Rules and Versions tabs say "Continue draft" while a draft is open.
  - The tab routes moved into a `(tabs)` route group, so the edit and version pages sit outside the header-and-tabs layout.
  - server-code-reviewer: no high findings; medium and low fixed. A double publish from two tabs in the same instant can still share the one draft row (single user; accepted).
- **Not done (3C-i):** Rename from the row menu stays "Soon".
- **3C-i approved by Ikram (24 Nov)** after his staging test on the PR #24 preview.
- **Migration 0013 on prod** (24 Nov, on Ikram's go-ahead): only 0013 was pending; on prod, `strategies_rls.sql` and `accounts_rls.sql` give `ALL_CHECKS_PASSED` and roll back, and all 33 allowlist checks pass. The CLI is linked back to staging.
- **Left for 3C-ii** (both done in 3C-ii, see below):
  - a taxonomy publish must refuse narrowing a tag's or category's scope under a model whose current fail adds it (Q55 in reverse; core `taxonomyProblems` and SQL);
  - `taxonomyDiff` must compare `src`, category order and tag order.

## Done on 24 Nov (3C-i merged)
- **PR #24 merged** into `main` (merge commit `4c10fa8`); its files match the tested PR head and CI is green on `main`. **3C-i is complete.**

## Decided on 24 Nov (Q103, Ikram: "do what you recommend") *(superseded 25 Nov 2026: see "Decided on 25 Nov"; kept as history)*
- **Tag identity across versions:** each tag gets a stable `lineage_id`. A new tag gets a new one; `start_taxonomy_draft` copies it, so a renamed or re-described tag keeps it. Reports group by category `key` + tag `lineage_id` and show the tag's name from the latest published version that has it; a tag dropped later keeps its history under its last name, marked "no longer in the taxonomy". Grouping by value was rejected because a rename would split a tag's history.
- Within one taxonomy version, a `lineage_id` is unique per category; a lineage stays in its own category (moving a tag to another category is a new tag).
- **Published versions only:** trade tags and reviews must point at a published taxonomy / model version. The trigger lands with `trade_tags` and `trade_reviews` in Phase 4 (written into the Phase 4 spec when it is drafted).

## Decided on 24 Nov (Q110–Q111, taxonomy editing) *(superseded 25 Nov 2026: see "Decided on 25 Nov"; kept as history)*
- **Q110 (enforce in code):** what the playbook states as tag structure can't be changed by a taxonomy edit. Against the version the draft came from:
  - a kept category keeps the models it is used on (Trend, Point of Interest, Premium/Discount stay SMC-only; Mistakes stays on discretion, Q29);
  - a kept tag keeps its models (`dual sweep violation` stays SLQ and SMC 2.0, Q55), its setup's model and its pick group;
  - no new tag joins a pick group, and a pick-group tag (`pro trend`, `counter trend`, `pd swept`) can't be removed;
  - a model or discretion that had a setup tag keeps one (playbook §8); a pick group exists only in Setups.
  Names, descriptions, new tags (with their own scope) and other removals stay editable. Model, Execution Window and Session stay fully read only (core `LOCKED_CATEGORIES`). Q110, Q103 and Q111 change nothing in the trading docs, so there is nothing to mirror. Changing one of these rules needs a doc update and a code change first. Enforced in core `taxonomyProblems` and 0014 `taxonomy_version_problem`; the editor shows them read only.
- **Q111:** in Phase 4 a trade's tags are checked against the taxonomy version it was tagged on (as reviews keep their model version), so published edits apply to new trades. `checkTradeTags` still reads the constant `TAXONOMY` and must take a stored version then.
- **For the Phase 4 spec** *(superseded 25 Nov: no taxonomy versions; trade tags reference tag ids, reviews store rule snapshots)*: `checkTradeTags` on a stored taxonomy version (Q111); trade tags and reviews point at published versions only, by trigger (Q103).

## Done on 24 Nov (3C-ii so far, branch `phase-3c-ii-taxonomy`)
- **Core:** `Tag.lineage` (Q103); `taxonomyDiff` by lineage (a rename is one line), with source, tag order, category order and an added tag's scope; `taxonomyProblems` with `TagInUse` (Q55 in reverse), `LOCKED_CATEGORIES` (Model, Execution Window, Session), name and older-name rules, base lineage, and Q110; `isTaxonomyUnchanged`, `taxonomyVersionLabel`, `taxonomyVersionTitle`.
- **Migration 0014** on **staging** (24 Nov, Ikram's go-ahead; prod untouched): `tags.lineage_id`, `save_taxonomy_draft` (the only write path; direct writes revoked), Q55 in reverse and Q110 at taxonomy publish. On staging `strategies_rls.sql` and `accounts_rls.sql` give `ALL_CHECKS_PASSED` and all 33 allowlist checks pass; types regenerated. db-security-auditor: no blocker, findings fixed, re-check clean.
- **Lab (Checkpoint A, for Ikram):** `/lab/settings/tags/edit` (sample draft), `/edit/publish`, `/edit/refused` (narrowing `wrong trigger` off Traditional SMC), `/versions`, `/versions/1`, `/versions/2` (sample), `/draft-open`; Settings → Tags has a Versions tab and Edit tags. ui-reviewer and rules-auditor findings fixed.
- **Checkpoint A approved by Ikram (24 Nov)** on the PR #25 preview.
- **Real pages (3C-ii):** `/settings/tags`, `/categories`, `/versions`, `/versions/<n>` and `/edit` on the real Settings shell; the Settings menu's Content item is live. Used counts read "—" until trades exist.
  - `lib/taxonomy/data.ts` loads the published versions, the open draft and the tags the models' current fails add (via `loadModelsFor`, so a first visit seeds).
  - Server actions `saveTaxonomyDraft`, `publishTaxonomyDraft`, `discardTaxonomyDraft` (`lib/taxonomy/actions.ts`): check the user, rebuild the input (`parseTaxonomyContent`), refuse a stale tab, run core `taxonomyProblems` before publish, and map our own refusals to plain words. Publish opens `/settings/tags/versions/<n>?published=1`.
  - Saved tags carry their `lineage_id` through the mapping (`lib/models/mapping.ts`).
  - e2e: editor, publish dialog, the reverse-Q55 refusal, blank name and Undo, a read-only version, axe on every new lab route in both themes.
- **3C-ii approved by Ikram (24 Nov)** after his staging test on the PR #25 preview.
- **Migration 0014 on prod** (24 Nov, on Ikram's go-ahead): no taxonomy drafts or later versions existed; only 0014 was pending. On prod `strategies_rls.sql` and `accounts_rls.sql` give `ALL_CHECKS_PASSED` and roll back, and all 33 allowlist checks pass. The CLI is linked back to staging.

## Decided on 25 Nov (UX review and product direction; `docs/research/ux-review.md`)
- **Commercial product:** Chartemis is for other traders: prop-firm, intraday FX, indices and commodities first, then any rule-based discretionary trader. Onboarding, the empty first day, and fast account and model setup are central.
- **The app is the source of truth.** The trading docs are the source of Ikram's templates only (Q-F); app edits are never mirrored back. CLAUDE.md non-negotiables 1–3 and 5 are rewritten.
- **Models:**
  - unlimited and user-owned (create, rename, reorder, archive);
  - SLQ, Traditional SMC and SMC 2.0 become optional templates;
  - one rule system: groups of one-line rules, each a Check, a Hard rule (a miss = "Rule break", Q18 kept) or Info, each with its own "applies to" scope (Q99 kept), and optionally a Mistakes tag added on a miss;
  - edited inline with autosave; no draft / publish / diff / copy for the docs;
  - per-trade snapshots replace versions.
- **Q-B:** a rule group can be a **graded section** (it passes only when all its rules are met). Ikram's I–V stars become five graded sections. A model with no graded sections shows "% of rules followed".
- **Q-D:** a reworded or archived rule keeps its history in reports under its last name, marked "no longer in the model".
- **Tags:** one tag library, no taxonomy versions and no structural locks (retires Q110). "Pick one" becomes a property of a category.
- **Retired:** Q98, Q100, Q102, Q104–Q111, and Q103's taxonomy versions. **Kept:** Q18, Q55's scoping idea (tags can be scoped to models), Q99.
- **Q-A:** account blueprints prefill **typical** values per category, each labelled "Typical values — check your firm's terms" (reverses the 23 Nov "no firm names or presets"). Users can save any account as a blueprint; named firm presets wait for later.
- **Q-C:** risk rules, news rules, sessions, execution windows, time zone and instruments become **per-user settings now**, before Phase 4, with Ikram's values as the template.
- **Q-E:** Inter page titles in place of Cinzel are tried on the lab first, in both themes.
- **Also from Ikram's 25 Nov answers:**
  - TradeZella is the layout benchmark, not a constraint; `/lab/dashboard` is the standard;
  - mythos dialled back slightly (plain wording, not ritual language);
  - habit loops reward rule adherence and journaling (disciplined no-trade days count), never trading more or P&L chasing;
  - desktop first (ultrawide). **Mobile is deferred to a later phase** (Ikram, 25 Nov: "perfect the desktop platform first").
- **Recommended in the review** *(decided 26 Nov in 3R-iv: both accepted)*: Prepare → Grade → Close in place of the five ritual stages; the label "Today".
- **3R spec approved by Ikram (25 Nov)**, with Q101 decided and corrected the same day: **discretionary is a flag on a trade, not a model**. It names the model it partly follows (optional), is graded against that model's rules with the verdict "Discretionary" in place of "Rule break", is checked against the 0.5% discretion cap, and is shown apart from rule-following trades by default (toggle). playbook §8, audit_rubric §4 (now v3.6) and risk_management §1 reworded; **Ikram to mirror them in the claude.ai Trading project**. Also decided: "Rule break" = a hard rule missed **or** a score below the model's pass mark (templates: 4 of 5); the three automatic fails are hard rules inside sections II and III; new users pick a market template, and Ikram's account gets Restore my setup (since 3R-i-c: the London/NY FX setup, offered to everyone); archiving a linked Mistakes tag warns.
- **Phase 4 waits** for Phase 3R *(done: 3R complete and live on 26 Nov)*:
  - 3R-i: rebuild Models (replace migrations 0012–0014);
  - 3R-ii: Accounts blueprints and per-user risk settings;
  - 3R-iii: a grading lab (queue and panel, under 30 s per trade);
  - 3R-iv: shell polish, onboarding skeleton and a Today card.
- **Found on the staging walk (25 Nov), to fix in 3R:**
  - mobile has no small-screen layout (at 375px the sidebar covers the page and it scrolls sideways): **deferred with mobile**;
  - model tab titles read "SLQ · undefined · Models" (`MODEL_TAB_LABEL` is read on the server from a `"use client"` module);
  - the Settings → Accounts pages have no page title.

## Done on 25 Nov (3R-0a and 3R-0b)
- **3R-0a** (PR #26, on top of #25): the review, the approved 3R spec, the docs and six subagents updated; B1 (model tab titles) and B2 (Settings titles) fixed.
- **3R-0b** (branch `phase-3r-0-titles`): the Q-E title-font trial, lab only.
  - `/lab/titles` compares Cinzel 28, Inter 28 and Inter 24 on the top bar, the Dashboard header and KPI row, real titles and the trade title.
  - A switch on `/lab` applies the choice to every lab screen in that browser; the real app keeps Cinzel.
  - Inter-title captures of Dashboard, Models SLQ Rules, Settings → Accounts and the 19 Nov trade are in `design/screens/*__inter__*` and `*__inter-24__*`.
  - ui-reviewer recommended **Inter 600 24/30**: at 28 the title competes with the KPI row.
- **Q-E decided (Ikram, 25 Nov): Inter 24.** Applied on the same branch (PR #27):
  - `type-page-title` is Inter 600 24/30 −1%, and `type-section-title` is Inter 20/28 (section headings and the trade title);
  - Cinzel stays only on the wordmark, `type-milestone` (the journaling streak numeral, Q66) and `type-signin-headline`; slogans and the loader are Inter; the Discipline score uses `type-kpi`; seven raw headings use `type-section-title`; the Settings header controls are top-aligned like `PageHeader`;
  - design-direction §5.2 and tokens.json are updated;
  - the trial (switch, `/lab/titles`, captures, e2e) is removed.

- **3R-0a (PR #26) and 3R-0b (PR #27) approved by Ikram (25 Nov).** PR #25 (3C-ii) was already approved.

## Merged on 25 Nov
- **PRs #25, #26 and #27 merged** into `main` in order with merge commits (`0294776`, `535f1fc`, `a080196`) on Ikram's go-ahead. `main`'s files match the tested #27 head, and CI is green on `main`.

## Done on 25 Nov (3R-i-a, branch `phase-3r-i-core`)
- **Core `models/`:**
  - user-owned models, rule groups, Check / Hard rule / Info, applies-to;
  - grading: score, verdict ("Rule break" = hard miss or below pass mark; "Discretionary"), A+, Mistakes tags from missed rules;
  - live-edit ops with exact Undo;
  - the tag library with pick-one, required and model scopes;
  - model problems;
  - the per-trade `GradeSnapshot`.
- **Core `templates/`:** SLQ, Traditional SMC and SMC 2.0 from audit_rubric §1 v3.6 (each rule with `src`, seven marked reworded), and the tag library template. These are additive; the old `strategy/*` stays until 3R-i-c.
- **Tests:**
  - every rule against its own rubric cell;
  - the fixture month grades identically (stars, rule breaks, A+, Discipline 91);
  - a guard keeps templates out of app code.
- **Reviews:** rules-auditor findings fixed. The choices for Ikram are listed in `phase-3r.md` "For Ikram at the 3R-i-b checkpoint" (nine then, eleven after 3R-i-b).

## Done on 25 Nov (3R-i-b, branch `phase-3r-i-lab`, lab only)
- The new Models experience under `/lab/next/*`: models list, first visit, New model, model page, the inline rules editor with autosave and named Undo, save states, the tag library and a choices page. Details in `phase-3r.md` "Done in 3R-i-b".
- Past grades come from per-trade snapshots, so editing a model never changes them (tested). Rule cost is defined in feature-parity (proposed, for approval).
- ui-reviewer, ux-reviewer and rules-auditor findings fixed; minor items listed in the spec.
- **Checkpoint A (3R-i-b) approved by Ikram (25 Nov)** on the PR #29 preview. **All eleven choices kept as built** (Ikram, 25 Nov), including the Rule cost definition (feature-parity).

## Merged on 25 Nov (3R-i-a, 3R-i-b)
- **PRs #28 and #29 merged** into `main` (`458d9a7`, `e476dda`) on Ikram's go-ahead. `main`'s files match the tested #29 head (`abd8d03`).

## Decided on 25 Nov (3R-i-c plan)
- **Restore my setup is offered to everyone** as **"London/NY FX setup (3 models + tags)"**, on the empty Models page and in New model (Ikram, 25 Nov). His name never appears. In 3R-i-c it adds SLQ, Traditional SMC, SMC 2.0 and the tag library; the risk and session settings, with the 0.5% discretion cap, join it in 3R-ii-a (`trading_settings`, 0016).
- **0015's functions are `security definer`**, as 0012–0014 were, so the tables stay select-only (no direct writes). Each checks `auth.uid()` and touches only the caller's rows. (The spec said invoker; invoker would need table write grants.)

## Done on 25 Nov (3R-i-c so far, branch `phase-3r-i-live`)
- **Migration 0015** (`supabase/migrations/0015_models_rebuild.sql`, **on staging since 25 Nov** on Ikram's go-ahead; prod untouched): retires 0012–0014; `models`, `rule_groups`, `rules`, `tag_categories`, `tags`, `tag_category_models`, `tag_models` with RLS, composite foreign keys and `rev`; `apply_model_ops`, `apply_tag_ops`, `create_model`, `apply_setup`, `duplicate_model`, `set_model_archived`, `reorder_models`, `delete_model`, `ensure_user_defaults`. A slug is kept across renames and never "new".
- **db-security-auditor on 0015:** no blockers; its three major findings are fixed, plus the worthwhile minor ones:
  - a rule that becomes active again (rule, group or model restore, or a copy) is checked against its Mistakes tag's scope;
  - a tag or category you already scoped gains each new model from a template;
  - **the retire step refuses to run while any model or taxonomy version is above 1 or is a draft**, since the drop can't be undone. Setting `chartemis.allow_model_data_loss = 'on'` lets it run, after those rows are exported.
  - Also fixed: line breaks of any kind (Unicode's included) are refused everywhere, and core `LINE_BREAK` / `oneLine` do the same in the app; older tag names are checked one by one; a setup finds your models by template key, not by a predictable id; the default and template categories take a free name ("Mistakes (2)") when one is taken; a payload is capped at 500 tags and 500 rules.
- **Reviews (ui, rules, ux, docs-sync):** findings fixed or listed in phase-3r.md under 3R-i-c. The main fixes:
  - a new rule is sent only once it has text (the app would otherwise have stopped saving on Add rule);
  - edits that 0015 would refuse are not made, and the status line says why;
  - archived models are read only;
  - the leave guard lets a model's tabs through;
  - the setup card hides once you have all its models.
- **`supabase/tests/models_rls.sql`** replaces `strategies_rls.sql`. It passes (`ALL_CHECKS_PASSED`) on a local Postgres (PGlite) with Supabase stubs, and the real London/NY FX payload applies there (3 models, 18 groups, 62 rules, 9 categories).
- **Core:** `models/tag-ops.ts` (`TagOp`, `applyTagOp`, `invertTagOp`, `tagLibraryProblems`), `templates/payload.ts` (`templatePayload`, `setupPayload`, `SETUP_TEMPLATES`). `strategy/*` is gone; `reviewVerdict` moved to `review/verdict.ts` for the fixture trade screens. `config/rubric.ts` and `config/taxonomy.ts` stay until Phase 4 rebuilds those screens.
- **Web:**
  - one store for the lab and the app (`components/models-next/store.tsx`): core ops applied at once, Undo, and a save queue per model and for tags (one batch at a time, revs, conflict, Retry);
  - the app backend is server actions (`lib/models/actions.ts`, input rebuilt by `ops-input.ts`); the lab's pretends to save;
  - real `/models` (list, or the first-visit gallery with the setup), `/models/new`, `/models/[slug]` with Overview · Rules · Trades · Missed · Notes (the tab comes from the URL, so the header and editor stay put), `/settings/tags` (the library, now with Undo and a save status);
  - archived models can be deleted after a confirm;
  - `lib/models/templates.ts` is the one app file that reads the templates (guard test);
  - the lab moved to `/lab/models/*` and `/lab/settings/tags`; the old `/lab/strategies`, versioned tag screens, `/lab/app-shell/models` and `/lab/next/decisions` are gone, and the lab sidebar's Models link opens `/lab/models`.
- **Staging (25 Nov):**
  - staging had only the seed: 3 strategy versions and 1 taxonomy version, all version 1 and published, with no drafts. The retire guard passed with no override, so 0015 went on with a plain `db push`;
  - `models_rls.sql` and `accounts_rls.sql` give `ALL_CHECKS_PASSED`, and all 33 allowlist checks pass;
  - `database.types.ts` is regenerated and matches the hand-written version, apart from formatting, relationships and the internal helpers;
  - the security advisor lists the 9 user functions (as intended: each checks the caller, none is open to anon) and Supabase's own `rls_auto_enable`;
  - **db-security-auditor re-check on staging:** no blocker. Fixed:
    - deleting the last model in a tag's or category's scope archives it, instead of leaving it applying to every model; the app mirrors this;
    - a missing payload key is refused;
    - an Undo can bring back a Mistakes tag archived since;
    - nothing is added to an archived group or category.
    The corrected functions were re-created on staging (all 23 match the file, grants unchanged), and the three checks pass again.
  - Left as accepted:
    - restoring a tag or category whose name was taken since is refused with "already taken" (the app refuses it first);
    - unique group titles are checked in core only.

## 3R-i-c live (26 Nov)
- **3R-i-c approved by Ikram** after his staging test on the PR #30 preview.
- **Prod pre-flight** (read-only): no models, versions or drafts, and 1 user, so 0015 deleted nothing.
- **PR #30 merged** into `main` (`0c30d6e`) with CI green, and **0015 applied to prod** right after it, on Ikram's go-ahead.
- **On prod:** `models_rls.sql` and `accounts_rls.sql` give `ALL_CHECKS_PASSED`, and all 33 allowlist checks pass. The security advisor matches staging: the 9 user functions and Supabase's own `rls_auto_enable`.
- The CLI is linked back to staging. **3R-i-c is complete.**

## Decided on 26 Nov (3R-ii-a plan)
- **News rules are picked from a built-in list** (Ikram). Core keeps a catalogue of releases with their calendar patterns, moved unchanged from risk_management §4. Each user turns a release on and chooses for it: block the session, block ± N min, or warn. There is no pattern editing.
- **Q113 closed:** a discretionary trade still misses Playbook match, whether or not it names a model.
- **3R-ii-a is three stacked PRs:** core, then lab (Checkpoint A), then live (0016).

## Done on 26 Nov (3R-ii-a-1 so far, branch `phase-3r-ii-core`)
- Every trading rule in core takes the user's settings: sessions, windows, news, risk cap, daily stop, drawdown and pip value. Ikram's values are the London/NY FX trading template (`templates/trading.ts`), copied exactly from the old constants, and `RULES` keeps only the emotions. Details are in phase-3r.md under 3R-ii-a.

## Done on 26 Nov (3R-ii-a-2, branch `phase-3r-ii-lab`, for Checkpoint A)
- **Checkpoint A (3R-ii-a-2) approved by Ikram (26 Nov)** on the PR #33 preview.
- The lab Settings pages for your trading rules: Risk, Sessions & windows, News and Instruments. Each autosaves while its checks pass, with Undo and "Start from London/NY FX". Details are in phase-3r.md under "Done in 3R-ii-a-2". ui, ux and rules reviews are done, with their findings fixed.

## Done on 26 Nov (3R-ii-a-3 so far, branch `phase-3r-ii-live`)
- **Migration 0016** (`trading_settings`, `instruments`, `save_trading_settings`, `save_instruments`, and `apply_setup` now with the trading settings) with `supabase/tests/settings_rls.sql`. Details in phase-3r.md under "Done in 3R-ii-a-3".
- **Real pages:** Settings → Risk, Sessions & windows, News and Instruments, sharing one store. The top bar's session moon and the Accounts "Your rules" card read your own settings; `lib/settings/template.ts` is gone.
- **Edge cases (Ikram, 26 Nov):** saving instruments first adds a baseline row (rev 0); the setup still applies the settings over it.
- **Reviews:** db-security, server, rules, ui and ux findings fixed or listed in phase-3r.md.
- **0016 on staging** (26 Nov, on Ikram's go-ahead; prod untouched): `settings_rls.sql`, `models_rls.sql` and `accounts_rls.sql` give `ALL_CHECKS_PASSED`, and all 33 allowlist checks pass. `database.types.ts` is regenerated. The security advisor lists the 11 user functions (0015's 9 plus `save_trading_settings` and `save_instruments`), each checking the caller and none open to anon, plus Supabase's own `rls_auto_enable`.
- **Applied, to confirm (Ikram):**
  - C1 instruments save as a whole list, with the list's rev on the settings row;
  - C2 instruments are archived, never deleted;
  - C3 no row until the first save, the browser's time zone meanwhile;
  - C4 the London/NY FX setup never overwrites saved settings, and adds only instruments you lack;
  - C5 the Accounts card lists your saved risk rules, with no doc sources and no Minimum reward line;
  - C6 the session moon is a slot fed by your sessions; none saved, no moon;
  - C7 0016 lists the news catalogue, with a test against core.
- **3R-ii-a-3 approved by Ikram (26 Nov)** after his staging test on the PR #34 preview.
- **Merged into `main` in order, with merge commits** (Ikram's go-ahead): #31 (`25bd087`), #32 (`894b58f`), #33 (`c276638`), then #34. The handoff conflicts after #31 were resolved by keeping both sections. 0016 is on staging only.
- **Q4 closed (Ikram, 26 Nov):** USD/CAD keeps a pip size of 0.0001 in the London/NY FX template (market convention for 4-decimal pairs; not added to risk_management §1). The template's source says so.

## 3R-ii-a-3 live (26 Nov)
- **0016 applied to prod** on Ikram's go-ahead, after PRs #31–#34 merged into `main` (`d84a323`, CI green). Only 0016 was pending.
- **On prod:** `settings_rls.sql`, `models_rls.sql` and `accounts_rls.sql` give `ALL_CHECKS_PASSED` and roll back, and all 33 allowlist checks pass. The security advisor matches staging: the 11 user functions and Supabase's own `rls_auto_enable`.
- The CLI is linked back to staging. **3R-ii-a is complete.**

## Decided on 26 Nov (3R-ii-b plan)
- **D1:** the Prop funded blueprint has the challenge's loss limits (daily 5%, max 10% static), no target and no minimum days, labelled typical.
- **D2:** Promote opens Add account prefilled from the account; Create makes the new account and archives the old one atomically.
- **D3:** 1R for buffers = your Risk per trade × the account's balance now; with it off, buffers are in money only.
- **D4:** three stacked PRs (core, lab for Checkpoint A, live with 0017). Proposed defaults to confirm at Checkpoint A are in phase-3r.md under 3R-ii-b.

## Done on 26 Nov (3R-ii-b-1 so far, branch `phase-3r-ii-b-core`)
- Core buffers (`oneR`, `bufferLeft`, `buffers` with today's binding limit) and blueprints (`SYSTEM_BLUEPRINTS`, `blueprintProblems`, `categoryOfType`, `promotionDraft`), with tests. Details in phase-3r.md under 3R-ii-b.
- Promote to Funded keeps only the loss limits (D1 applied to D2).
- **To confirm at Checkpoint A:** 1R uses Risk per trade, your cap; on a discretionary trade or after the drawdown cut you risk less, so "R left" counts full-risk trades.

## Done on 26 Nov (3R-ii-b-2, branch `phase-3r-ii-b-lab`, for Checkpoint A)
- The lab Add account flow in three steps with a live preview, the account status view (Edit, Save as blueprint, Promote) and buffers in money and R on the challenge card. Details are in phase-3r.md under "Done in 3R-ii-b-2".
- **Checkpoint A approved by Ikram (26 Nov)** on the PR #37 preview. Kept as built: 1R = the full Risk per trade, even during a drawdown cut (D3); the proposed defaults (size chips, Show advanced, Stage off the form, breakevens in step 3, opening on status, My blueprints); Promote's "… · Next" name.

## Done on 26 Nov (3R-ii-b-3 so far, branch `phase-3r-ii-b-live`)
- **Migration 0017** (type categories, `promoted_from_id`, `account_blueprints`, `save_blueprint` / `rename_blueprint` / `delete_blueprint` / `promote_account`) with `accounts_rls.sql` extended. **On staging since 26 Nov** (Ikram's go-ahead; prod untouched). Details in phase-3r.md under "Done in 3R-ii-b-3 so far".
- **Real pages:** Add account in three steps, the account page opening on its status (Edit, Save as blueprint, Promote), and buffers in R on the Dashboard.
- **Reviews:** all six run; their findings fixed (details and the minor leftovers in phase-3r.md). 0017 now limits Promote to prop accounts, once each, never into backtest; blueprint refusals use core's words (drift test). Locally: the three SQL checks pass on PGlite, plus unit tests, lint, build and e2e.
- **0017 on staging (26 Nov):** pre-flight showed no `min_trading_days = 0` rows. `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED`, and all 33 allowlist checks pass. `database.types.ts` is regenerated and matches the hand-written version, apart from order, relationships and the internal helpers. The security advisor lists 16 user functions (0016's 11, the four blueprint and Promote functions, and `seed_account_types`, now definer), each checking the caller and none open to anon, plus Supabase's own `rls_auto_enable`; it also notes leaked-password protection, which doesn't apply (Google sign-in only).
- **3R-ii-b-3 approved by Ikram (26 Nov)** on the PR #38 preview. Not yet: merging #36, #37 and #38, and 0017 on prod (each on his go-ahead).
- **Questions for Ikram:** Q117 (a kind for added types, so they can be prop), Q118 (Promote's base balance), Q119 (Funded → Funded).

## Done on 26 Nov (3R-iii, branch `phase-3r-iii-grading-lab`, stacked on #38; lab only)
- **The grading lab** (`/lab/grade`): a queue and one panel per trade, keyboard first, the score and verdict live; a trade with no R can't be saved; the model starts on the one logged on the trade. Details and the checkpoint questions in phase-3r.md under "Done in 3R-iii".
- Core `grade-input.ts` and `suggest.ts`; the practice month saves exactly the fixture snapshots (A+ on the same seven days).
- rules-auditor, ui-reviewer and ux-reviewer findings fixed. Locally: unit tests, lint, build, e2e and screens pass.
- **PR #39** opened (stacked on #38). Questions for Ikram: the checkpoint list in phase-3r.md.

## Decided on 26 Nov (Q120, Q121; applied on `phase-3r-iii-grading-lab`)
- **Q120:**
  - a risk above the cap **never blocks Save**: it shows an inline warning and makes the verdict **"Rule break"**, with A+ withheld;
  - a discretionary trade keeps "Discretionary" (Q101), with the warning;
  - the Mistakes tag you link to the risk cap is added automatically. The London/NY FX template links none; the Risk setting and its column come with Phase 4;
  - only hard input errors block Save. CLAUDE.md non-negotiable 2 is updated.
- **Q121:** `GradeSnapshot` keeps `riskPct` and `r` (`number | null`) beside `riskCapPct`.
- **3R-iii checkpoint: items 1–6 kept as built** (Ikram, 26 Nov). That covers the keys, the Met → Missed → N/A cycle, the starting model, reasons on hard misses only, no-R trades waiting for their stop, and keeping the per-trade timer in Phase 4. Also kept:
  - exactly on the cap is within it;
  - the Risk setting for the risk-cap Mistakes tag comes with Phase 4.
- **Not yet:** approving the 3R-iii lab on the PR #39 preview, and merging #36–#39.

## Decided on 26 Nov (3R-iv)
- **Label:** the daily screen is **Today**.
- **Daily flow:** three moments, **Prepare → Grade → Close**, replacing the five ritual stages.
- **Onboarding:** a **Getting started** card on the Dashboard (market & time zone → account → risk → model; the first-trade step is hidden until Phase 4).
- **Unbuilt parts:** hidden until real, with no "Soon" in the live app. Calendar events, yesterday's discipline and the grading count wait for their data.
- **Kept as built (Ikram, 26 Nov, PR #40):**
  - dismissing Getting started is remembered per browser (a cookie, no migration), so it shows again in another browser until the steps are done;
  - the risk step is done once Risk per trade is set;
  - on a no-trade day, Grade counts as done once the day is closed, and Close doesn't wait for grading.
- Earlier entries in this file use the old names (Start My Day, five stages, Finish my day, Soon) as history.

## Done on 26 Nov (3R-iv so far, branch `phase-3r-iv-shell`, stacked on #39)
- The live shell shows only built screens; the "Tracking" breadcrumb is gone.
- The Dashboard has Getting started (five steps, the London/NY FX setup first) and the Today card (buffers in money and R, risk, next session, news rules and warnings, your rules). The buffer shows once.
- The lab Today page has three moments. No migration and no database writes (the dismiss is a cookie). Details in phase-3r.md under "Done in 3R-iv so far".

## Phase 3R live (26 Nov)
- **PRs #36–#40 merged** into `main` in order with merge commits, on Ikram's go-ahead: #36 (`eb94806`), #37 (`9f20863`), #38 (`04a94ea`), #39 (`d13fa52`), #40 (`9275746`). Each stacked PR was retargeted to `main` before its merge, with CI green on every PR. `main`'s files match the tested #40 head (`f436b21`).
- **0017 on prod**, applied right after #38 merged:
  - pre-flight (read-only): 1 user, no `min_trading_days = 0` rows, and only 0017 pending;
  - on prod, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED` and roll back, and all 33 allowlist checks pass;
  - the security advisor matches staging: the 16 user functions (signed-in only) and Supabase's own `rls_auto_enable`. The leaked-password note doesn't apply (Google sign-in only).
- The CLI is linked back to staging.
- **Phase 3R is complete** (3R-iv's Today and onboarding were merged on Ikram's "merge"; his look on the live Dashboard is still welcome).

## Decided on 26 Nov (Phase 4 data sources; `docs/research/price-and-calendar-sources.md`)
- **Calendar:** *(superseded 28 Nov: Bank of Canada added, no Eurostat; see 4D-ii)* the official agency schedules. BLS (ICS), BEA, Census and the Fed's FOMC calendar, plus ECB, Statistics Canada and Eurostat for the Q33 warnings. Free; a daily job fills an `economic_events` table.
- **Prices:** none in Phase 4. MAE/MFE are entered by hand, and the running P&L stays fills-only. M1 prices come in Phase 5 or V2 *(29 Nov: V2)*, with the commercial source chosen alongside Q112 (cTrader Open API or a vendor's commercial tier).
- **Dollar index:** none for now. DXY rules stay graded by hand.
- **#41 merged** (`831005a`); `main`'s CI is green on `9275746`.

## Decided on 26 Nov (Phase 4 spec, `docs/phases/phase-4.md`)
- **Phase 4 spec approved by Ikram.** Five stacked sub-phases:
  - 4A core extraction (entry, cTrader import, stats with nullable R);
  - 4B trades in (0018);
  - 4C grading live (0019);
  - 4D Today, calendar and Progress (0020; renumbered 27 Nov, see phase-4.md);
  - 4E Notebook and attachments (0021, the first Storage bucket).
- **`economic_events` is a shared table**: the second exception to CLAUDE.md non-negotiable 4, with no `user_id`. Signed-in users read it, only the job writes it, and anon gets nothing.
- **The calendar job runs on Vercel Cron**: daily, behind `CRON_SECRET`, with a writer key scoped to that one table *(superseded 28 Nov: the `calendar_writer` role; see 4D-ii)*.

## Decided on 26 Nov (4A plan)
- **Q6:** the excursion check is widened. For a long, MFE ≥ max(entry, exit) and MAE ≤ min(entry, exit), reversed for shorts. The 12 Oct trade now shows two reasons (MFE below exit and below entry). Written into design-direction §3 and feature-parity.
- **Q115:** an instrument's pip value **names its currency**. The template's are USD, and the currency is absent = USD until 0018 stores it. A trade on an account in another currency gets no R and a flag naming the currency it needs. An imported trade keeps the file's P&L. A typed trade can't be priced without that pip value, so Add trade asks for it before Save (rules-auditor, 26 Nov). Values per currency wait until a non-USD user needs them.
- **Nullable R** (feature-parity "Metric definitions"): a trade with no R counts in the trade count and in money. It is left out of every R figure and every result-based figure, and those figures say how many trades they used.
- **4A is split:** 4A-i (core extraction, `phase-4a-core`), then 4A-ii (retire the old rubric, taxonomy and verdict config, `phase-4a-ii-retire`).

## Done on 26 Nov (4A-i so far, branch `phase-4a-core`; no UI or DB change)
- **Core `trade/entry.ts`** (`deriveEntry`): Add trade on the user's instrument, account currency and settings. Fills are read in the user's zone. A time in a skipped DST hour is refused. The model can be optional (Q101).
- **Core `import/ctrader.ts`:** parse, group, de-dupe close by close, stop status, and a hold for positions with lots still open (from an open-positions list, Phase 4B). A bad row (unknown symbol, bad side or volume, a skipped server hour, closes that disagree) is listed and left out, and never sinks the file. A zero stop or target is "none".
- **Core `stats/`:** `tradeResult`, `dayResult`, streaks, `periodStats`, `reportStats`, `expectancyR`, `maxDrawdown`, `recoveryFactor`, `realisedPath`, `dailyDrawdowns`, all with nullable R.
- **Core time helpers:** `parseWallTime`, `toWallTime`, `dateKeyIn`, `clockIn`. `journalBy` needs its limit (no 07:00 default).
- **Lab:** `trade-entry`, `import-data`, `trades-data` and `reports-data` are adapters over core, and every lab test passes unchanged. Three visible changes:
  - the 12 Oct data-quality flag has a second reason (Q6);
  - the import mapping says "your time zone" in place of "UK";
  - an average trade over trades with no R reads "— no trades with R" (Reports, synthetic cases only).
- **rules-auditor fixes:**
  - any problem row blocks its whole position (`blocked`), so a part never imports as a whole trade;
  - a duplicate close in one file is left out without blocking;
  - a stop on some closes and none on others needs the initial stop;
  - a server time in a repeated (fall-back) hour is a problem, `ambiguous-time`;
  - closing more lots than were opened is a problem;
  - times with milliseconds are read;
  - a mistyped fill time is reported, never dropped;
  - the average trade's R and a drawdown's R depth are null with no R, never 0R.
- **For 4B (callers' duty):**
  - missed and sample trades are filtered out before core stats (`StatTrade` has no trade type);
  - the lab Overview's gross average trade in R still divides by every trade (lab only, rebuilt in Phase 5);
  - check a real cTrader row's time format before the real import.

- **PR #43** opened for 4A-i (26 Nov).

## Done on 26 Nov (4A-ii so far, branch `phase-4a-ii-retire`, stacked on #43; no DB change)
- **Retired from core:** `config/rubric.ts`, `config/taxonomy.ts`, `review/verdict.ts`, and `ModelId` / `Pair` (`config/rules.ts` keeps the emotions). A guard test checks that nothing reads them.
- **The tag library template is literal data** (`templates/tags.ts`), identical to its old output (checked once when generated). The doc checks of the deleted tests now run on the templates (`templates/tags.test.ts`):
  - audit_rubric §4 and playbook §8 categories, SLQ picks, scopes (Q29, Q55), the eight mistakes;
  - each model's five graded sections and its 4-of-5 pass mark;
  - the automatic fails as hard rules;
  - the derived window and session labels.
- **Core:** `isAPlusScore`, the A+ test on a score already taken (`isAPlusGrade` uses it).
- **Lab:** the fixture screens read the templates.
  - `lab/fixture-review.ts`: the graded sections, numerals I–V only with five sections, the pass mark, and the hard rules.
  - `lab/fixture-tags.ts`: the display categories from the tag library and the settings template.
  - The fixtures name an automatic fail by its Mistakes tag.
  - `StarRating` and the Notebook list take section grades with their titles and the model's pass mark, and share one tested verdict helper (`lib/review/section-verdict.ts`: Discretionary, the risk cap, an automatic fail at any score, the pass mark, A+). Verdict words come from core `VERDICT_LABELS`.
  - `TagChip` shows only the description its caller gives; the lab's chips pass the fixture template's (`lab/fixture-tag-chip.tsx`).
  - The fixture screens still read the fixtures' failed stars and automatic fail (the same figures); per-trade snapshots arrive with grading in 4C.
- **Visible changes (for Ikram):**
  - a 4/5 or 5/5 review reads **"Within the rules"** in place of "Acceptable" / "A+ execution" (the laurel still marks A+);
  - a missed hard rule reads **"Hard rule missed: <rule text>"** everywhere it is named (the flag's tooltip, the recap's rule-break reason, now on its own line under the chip), e.g. "Hard rule missed: DXY swept and closed back inside on M15, before entry."; the table flag reads "Rule break, review required: hard rule missed";
  - an A+ review reads "Within the rules · A+";
  - the laurel's title reads "A+". audit_rubric §1's "5/5 = A+ execution · 4/5 = acceptable" stays in the template doc; the app's words differ on purpose (core `VERDICT_LABELS`);
  - the Trade page's Strategy tab card **"Automatic fails" is now "Hard rules"**: the model's own hard rules in its order, each Met / Missed (with the Automatic fail flag) / Not checked, as the grading panel says them. Traditional SMC shows two (no dual sweep row marked "Not applicable"); SLQ lists dual sweep before DXY. New capture: `/lab/trade/5-nov?tab=strategy`.
  - still to settle: the Strategy tab's label "graded on version 1 · rubric v3.4" while the rows show the v3.6 template wording (lab pin; real grades keep their own snapshot in 4C).

- **PR #44** opened for 4A-ii (26 Nov), stacked on #43.

## Decided on 26 Nov (4B plan)
- **Q81:** balance = initial + net of trades − payouts. A **reset** starts the account again at its initial balance: trades before it stay in the journal but no longer count toward limits, buffers or the challenge's trading days. **Fees never change the balance.** (Built in 4B-iii-a from the **base** balance, Q94/Q96; Q124 asks whether a reset should use initial.)
- **Q86:** a payout lowers the equity peak by the same amount, so it never reads as a drawdown or cuts risk. (Built in 4B-iii.)
- **4B is three stacked PRs:**
  - 4B-i: 0018, Add trade and the trade list;
  - 4B-ii: the real cTrader import, Undo and Import history;
  - 4B-iii: the trade page, MAE/MFE, Day and Week, and the Dashboard, challenge and Today cards on real trades.
  Migration numbers stay 0018–0021 *(superseded: 0018–0024, see phase-4.md)*.

## Done on 27 Nov (4B-i so far, branch `phase-4b-trades`, stacked on #44)
- **Migration 0018** (not applied anywhere yet):
  - tables `trades` (R nullable, the result decided on net ÷ risk with the account's breakeven), `trade_legs` (de-dupe key unique per account) and `imports` (Undo of the newest only, with a `restore` snapshot for merged positions);
  - `instruments.pip_value_currency` (Q115, USD by default);
  - `save_trade` (idempotent on the id; a retried first save is recognised by its payload hash), `set_trade_archived`, `import_trades` (at most 500 positions, close-by-close de-dupe, new closes join their position), `undo_import`;
  - `delete_model` refuses a model that trades use;
  - a trigger re-decides an account's results when its breakeven changes.
- **`supabase/tests/trades_rls.sql`** passes on PGlite with every migration, as do the other three checks (a vitest runs all four).
- **Core `trade/save.ts`:** `tradePayload` and `tradeProblems`, in 0018's words and order; a drift test runs 27 cases against SQL.
- **Web:**
  - Add trade is one component for the lab and the app (`components/entry/entry-context.ts`). The app adds Account, Discretionary (Q101) and the Q115 pip-value message. The lab form is unchanged.
  - Add trade needs saved settings, so typed times are never read as UTC by guess.
  - `lib/trades` holds `parseTradeForm`, `loadEntryContext`, `loadTrades` and `saveTrade`. Save works the trade out again on the server through core.
  - `/add-trade` and `/trades` (Table view, newest 500, colours from the stored result). The app sidebar shows Trades and Add trade.
  - Hand-written database types for 0018; run `pnpm db:types` after staging and diff.
- **Reviews:**
  - db-security: no cross-user leak. Its blocker (a NULL shape check let a trade with no model through) and the majors are fixed: capped numbers, ISO finite times, no account moves, no caller import ids, exact Undo, archived accounts and instruments.
  - server-code: findings fixed.
  - rules: findings fixed. A negative commission or fee is now a form problem, never read as 0; the R status must match the stop; results follow the account's breakeven.
- **Accepted, to note:**
  - SQL can't check gross, risk or pips without the pip value, so a signed-in user calling `save_trade` directly can only misstate their own trades. Before outside users (Q112), store the pip value used and check gross in SQL.
  - Time a full 500-position import on staging: Supabase stops a statement at 8 s; PGlite doesn't.
  - MAE and MFE have columns but no write path until 4B-iii.
  - Add trade's Setup field is not saved yet; tags arrive with grading (4C).
- **Question for Ikram:** Q122.
- **0018 on staging (27 Nov, Ikram's go-ahead; prod untouched):**
  - `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED`, and all 33 allowlist checks pass;
  - `database.types.ts` is regenerated and matches the hand-written version, apart from order, relationships, the internal helpers and `seq` (not writable);
  - the security advisor lists 20 user functions (the 16 before, plus `save_trade`, `set_trade_archived`, `import_trades` and `undo_import`), each for signed-in users only, plus Supabase's own `rls_auto_enable` and the leaked-password note (Google sign-in only, so it doesn't apply).

- **PR #45** opened (stacked on #44). **4B-i approved by Ikram (27 Nov)** after his staging test on the PR #45 preview.

## Done on 27 Nov (4B-ii so far, branch `phase-4b-trades`, on top of 4B-i; Ikram chose to keep stacking)
- **Ikram's real export checked** (read locally; no rows in the repo):
  - times look like `2026-11-19T09:54:37`, which the parser reads;
  - 29 rows give 25 trades, 3 with partial closes; 20 have their stop and 5 need the initial stop;
  - no problems and no net mismatches;
  - all 25 positions make valid saves.
- **Staging timing:** a 500-position import (1,500 fills) runs in 1.5 s, and the same file again in 0.8 s (the 8 s statement timeout is far off). The test rolled back.
- **Core `import/payload.ts`** (`importPayload`):
  - the file's P&L, with commission and swap as positive costs on the closes;
  - R from the file's stop, a typed initial stop, or none;
  - risk at the entry rate's pip value, Q115 no-pip-value, session and window.
  The fixture month comes out exactly through it (rules-auditor). A take profit that differs between closes is no target. A positive commission blocks its position.
- **Migration 0019** (not applied yet): an imported trade (source ctrader, with its position) may wait for its model until grading. A typed trade still needs a model or the Discretionary flag. 0018 is on staging, so this is its own migration, and later Phase 4 migrations shift by one (4C 0020, 4D 0021, 4E 0022).
- **Web:**
  - `lib/imports` holds `previewImportFile`, `importFile` and `undoImport`. The file is read on the server against the user's account, instruments and zone, and de-duped against that file's positions only. Typed stops are checked. On a merge a hand-set stop, or a trade's existing initial stop, is kept.
  - `/import`: account, Choose file, How to export, then the preview (new trades, trades gaining closes, skipped, positions left out with their reasons, net mismatches, initial stops), Import, and Done with Undo behind a confirm.
  - Settings → Import history is live, with Undo on the newest.
  - Trades has Import beside Add trade.
  - The file cap is 900 KB, under Next's 1 MB action limit.
- **Reviews:**
  - db-security on 0019: no blocker, minors fixed.
  - server-code: findings fixed.
  - rules: findings fixed (a typed initial stop kept on a merge, a moved take profit dropped, a positive commission blocked).
- **For later phases:**
  - **4C:** an imported trade has no model, so grading must offer a model picker. Decide what a merge onto a graded trade does (re-grade, or refuse). Decide whether `save_trade` may clear an imported trade's model.
  - **4D:** Playbook match must not read "missed" for a trade still waiting for grading. Give it an open state, separate from discretionary (Q113).
  - **Phase 5:** a trade opened outside every execution window has no window and no session tag. Tag reports must show that bucket.
  - **Before outside users:** action tests with a mocked client (signed out, another user's account, a bad stop, oversized text).
  - Privacy: the import preview shows the file's net, masked only in the browser. Accepted, since it is the user's own file being uploaded.
- **Question for Ikram:** Q123.
- **0019 on staging (27 Nov, Ikram's go-ahead; prod untouched):**
  - only 0019 was pending;
  - `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED`, and all 33 allowlist checks pass;
  - the security advisor is unchanged from 0018;
  - no function signature changed, so the types stay as they are.

- **4B-ii approved by Ikram (27 Nov)** after his import test on the PR #45 preview (import, re-import adds 0, Undo).

## Decided on 27 Nov (4B-iii plan)
- **Q122:** Add trade gets a signed **Swap** column (a charge positive, a credit negative); R stays after all costs.
- **Q123:** a position still partly open **joins later**: its later closes merge in on the next import. Holding it properly waits for the cTrader API (V2).
- **4B-iii is two stacked PRs:** 4B-iii-a (real numbers on the Dashboard, no migration), then 4B-iii-b (trade page with MAE/MFE, lab capture first; Day and Week).
- **Migrations renumbered:** 4B-iii-b adds 0020 (`set_trade_excursion`), so 4C is 0021, 4D 0022 and 4E 0023 (phase-4.md).

## Done on 27 Nov (4B-iii-a so far, branch `phase-4b-iii-a`, stacked on #45; no migration)
- **Core `accounts/ledger.ts`** (`accountLedger`): balance = base balance + net of closed live trades − payouts; a reset restarts at the base balance and drops earlier trades from the balance, peak, day start and trading days (they stay in the journal); fees never change the balance (Q81); a payout lowers the peak by the same amount (Q86). A transaction counts at the start of its date in your zone; on one date a payout counts before a reset. A payout or reset dated today moves the day start with it, so it never reads as a day loss.
- **Swap (Q122):** core `EntryFill.swap` (signed), net = gross − commission − fees − swap, the swap on its leg in `tradePayload`; Add trade has a "Swap $" column and a Swap row in the preview.
- **Dashboard:**
  - the KPI row on real trades (`lib/trades/kpis.ts`, `components/dashboard/live-kpis.tsx`): net (R, or money in $ mode when the accounts share a currency, Q93), trade win %, profit factor, day win %, average win / average loss. A trade with no R counts in the trade count and money only; each figure that leaves one out says "of N with R". Each trade's result uses its own account's breakeven; a day's uses the band the accounts share, else ±0.1R;
  - the challenge and Today cards use each account's ledger (balance, peak, day start, trading days; equity = the realised balance, since Phase 4 has no prices);
  - the header's date range reads "All time"; the next-step card hides once trades exist;
  - a failed read shows "couldn't be read" on the KPI row and the cards, never base-balance figures that could show a hit limit as clear.
- **Getting started:** a sixth step, "Your first trade", in the app (the lab keeps five).
- **Reads:** `lib/trades/ledger.ts` reads trades and prop transactions page by page (PostgREST returns at most 1000 rows), up to 5000.
- **Lab:** `/lab/app-shell/with-trades`, the fixture month through the live ledger and KPI maths.
- **Tests:** the 10-trade hand calculation (`kpis.test.ts`, the Phase 4 exit), the fixture month reproducing the Derived line and end balance (`app-shell-trades.test.ts`), ledger cases for today's payouts and resets.
- **Reviews:** server-code (1000-row cap, failed read, no-op cache) and rules (today's payout and reset, failed read, same-date order, KPI notes and colour) findings fixed.
- **ui-reviewer** findings fixed:
  - the live KPI row is built like `/lab/dashboard`: Net is the hero, with the W/BE/L gauges, the profit ring (won / lost R) and the average two-bar, plus % (net ÷ base balance) and gross pips modes;
  - the header shows "All time" as plain text (Filters and the date picker aren't built yet);
  - once trades exist the Today card sits under the KPI row;
  - a single challenge card fills its row;
  - the empty KPI cards keep their (i) definitions;
  - Add trade's Swap column fits at 1440 px, with the sign rule in visible text and Swap after Commission and fees in the preview;
  - "Needs live equity" now says open-position prices aren't tracked yet.
- **docs-sync** findings fixed: migrations renumbered (4B-iii-b 0020, 4C 0021, 4D 0022, 4E 0023); ledger and Swap lines in feature-parity, master-plan and design-direction §2.5.
- **Accepted:** privacy hides Dashboard money in the browser, as the live trade table already does (the view mode is a browser setting).
- **Questions for Ikram:** Q124–Q127.
- **PR #46** opened (stacked on #45). **4B-iii-a approved by Ikram (27 Nov)** on the PR #46 preview. Q124–Q127 are still open; the ledger keeps the applied choices until he answers.

## Done on 27 Nov (4B-iii-b-1 so far, branch `phase-4b-iii-b`, stacked on #46; lab only, no migration yet)
- **Plan approved by Ikram (27 Nov):** two stacked PRs, the trade page with MAE/MFE (0020), then Day and Week (phase-4.md).
- **Core:**
  - `trade/running.ts` (`runningPoints`): running P&L from the fills. The first point is minus commission and fees, the last is the stored net. It refuses exits that don't close the position, and any non-finite input.
  - `checkExcursionFills`: Q6 on every fill (Q129).
  - The lab's running P&L goes through core; all 13 trade pages are unchanged (rules-auditor).
- **Lab (Checkpoint A):** the Stats tab's MAE / MFE row is entered by hand: "Not recorded" + Add; MAE and MFE price inputs; problems once a field is left, one per field, naming the fill; Save off while a problem stands (Q128); Cancel and Escape discard the draft; Clear asks first (Q27); a far-off price warns of a typo. Routes `/lab/trade/19-nov/excursion` and `/excursion/flag`. A stored value that breaks Q6 still shows the Data quality flag, now naming its fills (12 Oct).
- **Reviews:** ui-reviewer, ux-reviewer and rules-auditor findings fixed. For the live page: refresh after a save, so the laurel and flags read the stored value (Q80); show a stale-rev conflict with Reload; pass commission and fees as the entry costs.
- **Questions for Ikram:** Q128–Q130.
- **Checkpoint A approved by Ikram (27 Nov)** on the PR #47 preview, with Q128–Q130 as built: a typed MAE/MFE that breaks Q6 blocks Save; Q6 is checked on every fill; running P&L starts at minus the full commission while the drawdown path keeps half at entry.

- **0020 and the real trade page (27 Nov, on `phase-4b-iii-b`):**
  - migration **0020** (on staging since 27 Nov, see below): `set_trade_excursion` stores both or neither, checks Q6 on every leg in SQL, refuses a stale rev, an archived trade or account and a missed trade. `undo_import` is replaced so Undo also refuses when a trade it created has MAE/MFE typed in (its only change). `trades_rls.sql` covers all of it, plus a long, a merge keeping MAE/MFE and Undo after typing on a merged trade; it passes on PGlite;
  - `/trades/[id]`: Stats (the hero in every view mode, neutral without R, Q78; the reason under it), Executions with each close's gross, Running P&L from fills (or the reason it can't be drawn), hand MAE/MFE, previous/next by open time ("Older" / "Newer"), the view-mode switch, and error and not-found pages. Below the wide breakpoint Executions is a tab; on wide screens it sits under the chart. Stop and target are plain rows. Strategy, Notes, Attachments and the chart wait for 4C / 4E / prices;
  - the Trades table's pair links to the page; its No stop reason now comes from one helper shared with the page;
  - lab: `/lab/app-shell/trade/19-nov` and `/12-oct` show the real page on fixtures;
  - reviews: db-security (no blocker), server-code (no high), ui and ux findings fixed. Left as minor: the shell and header redraw on prev/next (no `[id]` layout yet); no Net ROI row (needs the balance before each trade); no lab capture of the live trade table; the whole row isn't clickable (the pair is the link);
  - accepted, as on the Dashboard and the trade table: privacy masks money in the browser. Before outside users, mask it on the server (Q112 list).
- **Questions for Ikram:** Q131, Q132.
- **0020 on staging (27 Nov, Ikram's go-ahead; prod untouched):**
  - only 0020 was pending;
  - `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED`, and all 33 allowlist checks pass;
  - `database.types.ts` regenerated with no diff from the hand-written entry;
  - the security advisor lists 21 user functions (the 20 before, plus `set_trade_excursion`), each for signed-in users only, plus Supabase's own `rls_auto_enable` and the leaked-password note (Google sign-in only, so it doesn't apply).
  - db-security-auditor re-check on staging: no blocker, major or minor; the deployed `set_trade_excursion` and `undo_import` match the file, both definer with `search_path=''` and signed-in execute only; `trades`, `trade_legs` and `imports` stay select-only.

- **4B-iii-b-1 approved by Ikram (27 Nov)** after his staging test on the PR #47 preview. Q131 and Q132 stay as built until he answers (typed MAE/MFE ends Undo for that import, with the warning; no stop edit on the trade page yet).

## Done on 27 Nov (4B-iii-b-2, branch `phase-4b-iii-b-2`, stacked on #47; no migration)
- **Day and Week on real trades:** `/trades/day` and `/trades/week` beside the Table (`/trades`), one frame and view tabs for all three.
  - Builder `lib/trades/periods.ts` (pure, tested on the fixture month: 12 days, weeks +3.78R, +3.03R, +3.76R, the Derived line). A trade belongs to the day it **closed** in your zone, as on the Dashboard (Q126 still open). Missed and sample trades are listed but never in the figures.
  - Money and % follow the selected accounts, as on the Dashboard: with different currencies there are none (Q93), and the money view shows R (one `shownMode` helper, used by the switch, these views and the Dashboard KPI row). A day's breakeven band is the one the selected accounts share, else ±0.1R, as `kpiFigures`.
  - Colour: a day by its result on summed net R; a week or all-time total by sign as displayed (Q76); money with a no-R trade in it by its own sign (Q78). A breakeven day's curve is neutral; a day with no R draws no bar, never 0R.
  - The day curve has a point per close, from the first entry (or midnight for a trade opened the day before); no fills are read.
  - Past 500 trades (501 read, so exactly 500 isn't capped) the oldest, possibly partial weeks are left out and the hero says so.
  - The hero (net over all time) and the calendar come first in the page, so they sit on top below the wide breakpoint; a calendar jump opens its day card and moves focus there.
  - Hidden until real: the week's Discipline score (4C), journal and notes (4D/4E), month paging (Phase 5).
- **Lab:** `/lab/app-shell/trades/day` and `/week` on the fixture month.
- **Reviews:** rules (Q93 and colour defects fixed), server-code (cap fixed, Trades error page), ui and ux findings fixed. Left as minor: the last Trades view isn't remembered; the trade table in R mode still shows Net $ beside Net R.
- **PR #48. 4B-iii-b-2 approved by Ikram (27 Nov)** after his staging test on the PR #48 preview. **4B is built and approved.**

## Phase 4A and 4B live (27 Nov)
- **PRs #43–#48 merged** into `main` in order with merge commits, on Ikram's go-ahead: #43 (`8d65098`), #44 (`67fcd5a`), #45 (`35a0cdf`), #46 (`412b427`), #47 (`6366f02`), #48 (`28eb875`). Each stacked PR was retargeted to `main` first, CI was green on each, and after every merge `main`'s files matched the tested head.
- **0018, 0019 and 0020 on prod**, applied before #45 merged (the CLI pushes every pending migration at once; 0020 only adds a function and tightens Undo, so it was safe ahead of its code):
  - pre-flight (read-only): 1 user, no accounts, no instruments, no `trades` table; only 0018–0020 pending;
  - on prod, `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED` and roll back (still 1 user), and all 33 allowlist checks pass;
  - the security advisor matches staging: 21 user functions (signed-in only), Supabase's own `rls_auto_enable`, and the leaked-password note (Google sign-in only, so it doesn't apply).
- The CLI is linked back to staging.
- **Phase 4A and 4B are complete.**

## Decided on 27 Nov (4C plan, phase-4.md)
- **4C is two stacked PRs:** 4C-i (0021, saving grades, the real `/grade`, the risk-cap tag setting), then 4C-ii (grades shown on the trade page, trade tables, Models, week cards and Today).
- **Q133:** grading sets the trade's model and Discretionary flag. **Q134:** new closes on a graded trade keep the review, marked "graded before new closes", with a nudge to re-grade. **Q135:** once graded, the model changes only by re-grading. **Q136:** re-grading replaces the review. **Q137:** the panel's draft stays in the browser; the server is written on Save. **Q87:** realised equity in Phase 4. **Q138:** the pasted screenshot is hidden until 4E.

## Done on 27 Nov (4C-i, branch `phase-4c-grading`)
- **Migration 0021** (on staging since 27 Nov, see below; prod untouched):
  - tables: `trade_reviews` (one per trade, Q136, with the trade's R, net, lots and close as graded), `trade_rule_results`, `trade_tags` (by tag id); `trading_settings.risk_cap_mistake_tag_id`;
  - `save_review`: one transaction for the panel's stop (when the trade had none; R and risk from core, SQL checks the side and R = net ÷ risk) and the review. It sets the trade's model and flag (Q133). SQL checks the payload's shape, that rules, groups and tags are yours and on the model, results one for one with the snapshot, and a missed hard rule as a rule break unless discretionary. Score, pass mark and risk cap are core's (kept in the snapshot, Q121), as `save_trade` trusts core's gross;
  - `set_risk_cap_tag` (one field, no rev, so the Risk page's saves never conflict);
  - a graded trade's model changes only by grading it again (Q135), and it stays live with its stop;
  - Undo import refuses when a trade it created was graded;
  - a re-import keeps a graded trade's stop and target (`import_trades` replaced), and SQL checks the snapshot's rule kinds and groups against the model.
  - `supabase/tests/reviews_rls.sql` passes on PGlite (with the four other checks).
- **Core:** `models/review.ts` (`reviewPayload`, `reviewProblems`, the same words as SQL).
- **Web:**
  - the grading panel runs on any source (`lib/grading/engine.ts`); the lab keeps its fixtures (`lab/grading-lab.ts`) and its tests unchanged;
  - real `/grade`, `/grade/[id]`, `/grade/done`: your ungraded live trades newest first (50 shown, "of N"), recent graded ones to re-grade (the panel starts from the saved grade and says saving replaces it; "the trade changed since" when R, net, lots or close differ, Q134); Grade in the sidebar;
  - each trade's own account breakeven, the drawdown cut on realised equity when it opened (Q87, `lib/grading/equity.ts`), the Discretionary flag it was logged with, its pip value at the entry rate;
  - drafts kept in this browser per user until saved (Q137), restored after hydration, Discard draft; the pasted screenshot hidden until 4E (Q138);
  - the save: only the draft is sent; the server reads that one trade, works the grade out again through the engine and core, and returns the new rev; a refusal shows beside Save, with Reload on a conflict;
  - gates: settings first, a model first, no trades yet (with Import and Add trade); an error page;
  - Settings → Risk: the tag for a risk above your cap (Q120).
- **Reviews:** db-security (no blocker), server-code, rules and ux/ui findings fixed. Left as minor, to note:
  - only the newest 500 live trades feed the queue;
  - drafts aren't cleared on sign-out (they're keyed by user);
  - privacy masks money in the browser, as on the Dashboard;
  - action tests with a mocked client wait for the "before outside users" list.
- **Not yet (4C-ii):** grades shown on the trade page, trade tables, Models, week cards and Today; a "Grade" / "Grade again" link from the trade page.

- **PR #50** opened for 4C-i (27 Nov).
- **0021 on staging (27 Nov, Ikram's go-ahead; prod untouched):**
  - only 0021 was pending;
  - `reviews_rls.sql`, `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED` and roll back (still 1 user), and all 33 allowlist checks pass;
  - `database.types.ts` is regenerated and matches the hand-written version, apart from relationships, field order and the internal helper `review_problem`;
  - the security advisor lists 23 user functions (the 21 before, plus `save_review` and `set_risk_cap_tag`), each for signed-in users only, plus Supabase's own `rls_auto_enable` and the leaked-password note (Google sign-in only, so it doesn't apply). `review_problem` is not callable from outside.
  - db-security-auditor re-check on staging: no blocker or major; the five deployed function bodies match the file (md5), grants, RLS and the Q135 trigger as designed. Two minor findings, **fixed in 0021 (Ikram, 27 Nov)**:
    - a graded trade keeps its stop and target on a merge, as a hand-set stop: 0021 replaces 0018's `import_trades` (one line), and the import action sends the graded stop back. New closes showing another stop used to fail the whole file on the Q135 guard; now that one position is refused by its Position ID;
    - `review_problem` checks each snapshot rule's kind and group against the model, so a hard rule can't be sent as Info to skip the rule-break check;
    - `reviews_rls.sql` covers both. The two functions were re-created on staging from the file in one transaction (bodies match the file by md5, grants unchanged), and the five SQL checks and 33 allowlist checks pass again.

- **4C-i approved by Ikram (27 Nov)** after his staging test on the PR #50 preview.

## Done on 27 Nov (4C-ii, branch `phase-4c-ii`, stacked on #50; no migration)
- **Plan approved by Ikram (27 Nov).** Grades shown across the app, read from each trade's stored snapshot only (non-negotiable 3).
- **Shared code:**
  - `lib/grading/figures.ts`: rule stats with rule cost (R as graded), section rates and Discipline, shared by the lab and the app (the lab's tests are unchanged);
  - `lib/grading/view.ts`: a stored grade's view and a small rating for lists. It carries the **saved verdict, A+ and score basis**, so the screens never decide a stored verdict again; a model graded on rules reads "N of M rules followed";
  - `lib/grading/reviews.ts`: the server read, 100 ids a chunk, in parallel, paged;
  - `lib/grading/data-flag.ts`: Q80 for lists. No usable R, or a stored MAE/MFE that breaks Q6, withholds the laurel in the table and on Models, as on the trade page.
- **Trade page:**
  - a Strategy tab with the grade card (stars, saved verdict, A+), rules by section as fold-outs (failed ones open), hard rules once, tags and emotion, and Grade (primary) or Grade again;
  - the Q134 note "New closes joined this trade after it was graded." as an ochre status;
  - a Rating row in Stats, with a Grade link when ungraded.
- **Trades:** a Rating column (compact stars, rule-break flags, laurel) in the table and day cards, and the week card's Discipline score with its graded count ("No graded trades" when none). The weeks give 93, 95 and 85, equal to the approved lab weeks.
- **Models:**
  - real stats, Discipline, each rule's kept / missed with rule cost, section rates and the Trades tab (the newest 100);
  - on the selected accounts, in R and pips only (money needs a view-mode switch on Models, Q93);
  - each trade's own stored result, so its own account's breakeven band;
  - archived rules, and the rules of archived groups, keep their figures under the text last graded, marked "no longer in the model" (Q-D).
- **Today card:** "N trades to grade", linking to `/grade`, from two head-only counts with the queue's filters.
- **Lab:** `/lab/app-shell/trade/<16-nov | 12-nov | 13-nov | 19-nov>/strategy`. 13 Nov shows the Q134 note. The fixture snapshots carry the fixtures.md failed-star reasons. The list rows and trade pages carry the fixture grades.
- **Failure:** a failed grade read never takes a page down. The trade list shows without ratings, the trade page says its grade couldn't be read, and Models shows your models and rules without figures.
- **Reviews:** server-code, ui and rules findings fixed. The rules audit's main one (D1, a rules-basis model shown as within the rules) was fixed by carrying the saved verdict.
- **Decided (Ikram, 27 Nov):**
  - **Q139:** Discipline is **pooled**: sections passed ÷ sections decided over the graded trades. With every section decided it equals the mean of the section pass rates (fixture month 91, each week as the lab). They differ when sections apply only to winners or losers, and in a week that mixes models;
  - **Q140:** discretionary trades are left out of a model's figures and of Discipline (Q101 "shown apart"). A toggle to include them can come with the Phase 5 filters;
  - **Q141:** A+ needs the risk **checked** against a cap: a cap in force and the trade's risk % known. No Risk per trade, or no balance before the trade, withholds A+ (design-direction §6). Built into core `isAPlusScore` (`riskChecked`) and the grading panel. Grades saved before keep the A+ they were saved with (non-negotiable 3).
- **Not done:** a sidebar badge for the grading count (the layout doesn't reload between pages, so it would go stale); a lab grade for 12 Oct (outside the graded month).

- **PR #51. 4C-ii approved by Ikram (27 Nov)** after his staging test on the PR #51 preview. **4C is built and approved.**

## Phase 4C live (27 Nov)
- **PRs #50 and #51 merged** into `main` in order with merge commits, on Ikram's go-ahead: #50 (`90a4882`), then #51 (`da5edaf`), retargeted to `main` first. CI was green on each, and `main`'s files match the tested #51 head (`b3ac303`).
- **0021 on prod**, applied after #50 merged:
  - pre-flight (read-only): 1 user, no trades, accounts or models; only 0021 pending;
  - the file on `main` equals the one applied to staging (apart from line endings);
  - on prod, `reviews_rls.sql`, `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED` and roll back (still 1 user, 0 reviews), and all 33 allowlist checks pass;
  - the security advisor matches staging: 23 user functions (signed-in only), Supabase's own `rls_auto_enable`, and the leaked-password note (Google sign-in only, so it doesn't apply).
- The CLI is linked back to staging.
- **Phase 4C is complete.**

## Done on 27 Nov (4D-i, branch `phase-4d-today`; 0022 on staging, prod untouched)
- **Plan approved by Ikram (27 Nov):** two stacked PRs (4D-i your day, 4D-ii the calendar); one journal per day across accounts; Progress results worked out on read.
- **Migration 0022:** `daily_entries` (plan, first-saved time, mood, sleep, confidence, note, closed) and `progress_rules` (the five rules, Journal by's time), with `save_daily_entry`, `set_day_closed`, `ensure_progress_rules`, `save_progress_rule`. The plan's first-saved time is set once and **only on the day itself** (a plan written later for a past day is kept but never counts, Q72); only today can be reopened; a trigger guards the time. `supabase/tests/journal_rls.sql` passes on PGlite with every migration.
- **Core:** `progress/day.ts` (`dayChecks`): a day's results through the existing evaluators. An unfinished day is never perfect (Q61/Q62); an imported trade waiting for its model keeps Playbook match open (4C note); a trade whose risk can't be checked (no pip value, or no known balance) keeps Max loss per trade open, never 0%; a swap credit shrinks the allowance (Q122). The memo template moved to core `templates/memo.ts`.
- **Web:**
  - `/today` (Prepare: the plan, from the Pre-Market Bias Memo, with its first-saved time and "late" chip, beside the Today card) and `/today/close` (Grade N trades first while trades wait, your trades, mood, sleep and confidence 1–10, the day note, Close day / Reopen today);
  - `/progress` and `/progress/edit` on your last 13 weeks (the lab's Progress screen now takes its data as a prop; the rules editor saves each change);
  - the Dashboard's Today banner once trades exist (a light read of today only);
  - Progress in the sidebar; Today is reached from the Dashboard (§2.1: it sits under the page header).
  - `lib/journal/progress-days.ts` (pure, tested): trades belong to the day they opened; Max loss per trade on the balance just before the trade; Max loss per day on each account's worst realised dip (the trade's whole net at its close, an approximation, Q146); the fixture month through it gives 11 perfect days and a streak of 11 with today open.
- **Reviews:** db-security (two majors fixed: a backfilled plan counted as on time; reopening changed decided days), server-code (the banner's cost, seeding only when missing, one to-grade definition, no lock-out on a long history), rules (D1–D11 fixed; the daily stop's sign was negated twice, found by the fixture-month test) and ui (Close's primary action and trades list, focus kept while saving, solid focus outlines, Inter for the plan, ultrawide caps, the Progress editor) findings fixed.
- **Not done (minor):** the date and tabs on their own row under the title; the Marble moon's crescent merges with the card (a shared glyph, earlier); the banner has no loading placeholder.
- **Questions for Ikram:** Q142–Q148 *(answered 27 Nov, below)*.
- **PR #53** opened (27 Nov).
- **0022 on staging (27 Nov, Ikram's go-ahead; prod untouched):**
  - only 0022 was pending;
  - `journal_rls.sql`, `reviews_rls.sql`, `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED` and roll back (still 1 user, 0 day entries), and all 33 allowlist checks pass;
  - `database.types.ts` is regenerated and matches the hand-written version, apart from order; the one change is that function arguments are typed non-null, so `save_progress_rule`'s null time is cast (0022 accepts it);
  - the security advisor lists 27 user functions (the 23 before, plus `save_daily_entry`, `set_day_closed`, `ensure_progress_rules` and `save_progress_rule`), each for signed-in users only, plus Supabase's own `rls_auto_enable` and the leaked-password note (Google sign-in only, so it doesn't apply). `journal_day_problem`, `journal_today` and the guard are not callable from outside.

## Decided on 27 Nov (Q142–Q148, 4D-i)
- **Q142:** days before your **journal start** (the first day you saved a journal entry; today until you have one) score Journal by as **"not recorded"**, left out of the score, so a new account doesn't start with weeks of missed plans. From then on, a trade day with no plan misses (Q72). Built: core `dayChecks` takes `journalRecorded`.
- **Q143:** changing a rule or your risk settings re-scores the last 13 weeks; each trade's grade stays locked in its snapshot (non-negotiable 3).
- **Q144:** a weekend rule break doesn't end the perfect-day streak.
- **Q145:** **backtest accounts are left out of Today and Progress** (their many trades must not trip the daily caps or the daily stop), as archived accounts are. Built: one account set for both.
- **Q146:** Max loss per day books each trade's net at its final close in Phase 4.
- **Q147:** only today's plan can be saved (no plan for tomorrow the evening before).
- **Q148:** only today can be reopened.

## Decided on 28 Nov (4D-ii plan; Ikram: "Approve all")
- **Writer:** a `calendar_writer` role that can only run `replace_economic_events` (not the service-role key).
- **Sources:** BLS, BEA, Census, the Fed Board calendar (FOMC, minutes, Board speeches; regional presidents not covered), the **Bank of Canada** (added), the ECB and StatCan. **Eurostat** has no readable feed, so euro-area CPI and jobs warnings have no source yet (Ikram: leave them out for now).
- **BLS** refuses anonymous automated requests: the job sends a contact email from `CALENDAR_CONTACT_EMAIL` (set in Vercel only; Ikram chose this over a hand-entered list).
- **Q37:** a blocking release outside every session is information only. **Q38:** the close-before-high-impact flag fires at the cancel time. **Q116:** the cancel lead applies to ±15 min windows. **Q39:** euro-area figures only. **Q42:** Cleveland CPI is not CPI. **Q88:** accepted as written.
- **Q40:** the memo's News line reads "no entries X–Y" and has a warnings slot (audit_rubric v3.7 §3). **Ikram to mirror it in the claude.ai Trading project.**

## Done on 28 Nov (4D-ii so far, branch `phase-4d-ii-calendar`, stacked on #53; 0023 not applied anywhere)
- **Core `calendar/`:** an ICS reader and one parser per source. Titles are written so the news catalogue matches: Employment Situation → non-farm payrolls, Personal Income and Outlays → PCE, Census retail → Retail Sales, FOMC meeting → statement and rate decision, StatCan CPI and jobs. Samples fetched 28 Nov (trimmed; BLS synthetic). ECB and StatCan times are their standing times, marked "usual".
- **Migration 0023:** shared `economic_events` (the second exception to non-negotiable 4); `calendar_writer` (NOLOGIN, limits, no table rights); `replace_economic_events` (replaces from the earliest time sent; refuses empty, past-only, out-of-range and malformed lists). `supabase/tests/calendar_rls.sql` passes on PGlite.
- **Job:** `/api/cron/economic-events` and `apps/web/vercel.json` (daily 05:00 UTC). `isCronAuthorised` guards every cron route; one failing source never stops the others; one 50 s deadline; only safe messages are returned.
- **Screens:** the Event calendar on Today → Prepare (the week, your rules applied, others counted) and "News today" on the Dashboard's Today card. Lab: `/lab/app-shell/day` and `/lab/app-shell/today/news`.
- **Reviews:** db-security (no blocker; its three majors fixed: the SET ROLE grant, role limits, the login step in phase-4.md), server-code (no high; fixed), ui (no blocker; its five majors fixed: one plain name per release, rows by day with the FOMC statement and press conference sharing a row, News today on its own row, a clear "This week's calendar" link, a third column at 2200px and wider) and rules (fixed: StatCan read nothing on the live page, now tested on the whole page; BEA's state-level PCE no longer opens a Core PCE window; "Employment Situation of Veterans" is not NFP; a multi-day Fed entry is skipped; a StatCan fortnight with no CPI or jobs is not an error; a release outside every session shows only the information line, Q37).
- **Template doc:** risk_management §4 drops its two "pending" notes (Q38, Q116), says "Today" for Start My Day, and names euro-area figures only (Q39). **Ikram to mirror it in the claude.ai Trading project** (version still v4; Q41 is open).
- **Not done:** no 2560-wide capture of Today (the third column is from the code only). The ux-reviewer subagent isn't available on this machine, so no UX review ran.
- **PR #54** opened (28 Nov), stacked on #53.
- **0023 on staging (28 Nov, Ikram's go-ahead; prod untouched):**
  - the first push failed and rolled back: Supabase's `postgres` isn't a superuser, so it can't name NOSUPERUSER in ALTER ROLE. The role block now creates `calendar_writer` with every attribute off and refuses to run if a role of that name already exists with superuser, replication or bypassrls;
  - only 0023 was pending;
  - `calendar_rls.sql`, `journal_rls.sql`, `reviews_rls.sql`, `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED` and roll back, and all 33 allowlist checks pass;
  - `database.types.ts` is regenerated and matches the hand-written version, apart from order;
  - the security advisor is unchanged from 0022: 27 user functions (signed-in only), Supabase's own `rls_auto_enable` and the leaked-password note. `replace_economic_events` is not callable by anon or signed-in users.
  - db-security-auditor re-check on staging: no blocker or major. The deployed `replace_economic_events` matches the file (md5), definer with `search_path=''`, execute for `calendar_writer` only; the role has every attribute off, a limit of 3 connections and its timeouts, belongs to no role, and `authenticator` can't switch to it. Three minor findings:
    - `service_role` keeps DELETE and TRUNCATE on `economic_events` (the project's default grants), so the job isn't the only possible writer. Server-only and unused by the app; **revoke it in 0024** (0023 is already on staging, so it isn't edited);
    - `calendar_writer` can make temp tables (PUBLIC's default on the database); accepted, the connection limit and timeouts cap it;
    - it can call Supabase's `rls_auto_enable`, which only runs as an event trigger; no effect.
  - Still to check once its login is on: the role's timeouts through the pooler.
- **4D-ii approved by Ikram (28 Nov)** after 0023 on staging. Not yet: `calendar_writer`'s login, the three Vercel variables and a first run against the real sources; merging #53 and #54, and 0022–0023 on prod (each on his go-ahead).
- **Setup for Ikram (after 0023 on staging):** set `calendar_writer`'s password and login (phase-4.md "calendar_writer login"), then add `CRON_SECRET`, `CALENDAR_DB_URL` and `CALENDAR_CONTACT_EMAIL` in Vercel.

## Phase 4D live (28 Nov)
- **PRs #53 and #54 merged** into `main` in order with merge commits, on Ikram's go-ahead: #53 (`69f2f0e`), then #54 (`1c554a5`), retargeted to `main` first. CI was green on each (#54's run was cancelled by the retarget and re-run), and `main`'s files match the tested #54 head (`165689c`).
- **0022 and 0023 on prod**, applied after #54 merged:
  - pre-flight (read-only): 1 user, no trades, no `daily_entries` or `economic_events`, no `calendar_writer` role; only 0022–0023 pending;
  - on prod, `calendar_rls.sql`, `journal_rls.sql`, `reviews_rls.sql`, `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED` and roll back (still 1 user, 0 day entries, 0 events), and all 33 allowlist checks pass;
  - `calendar_writer` exists with every attribute off, no login and a limit of 3 connections;
  - the security advisor matches staging: 27 user functions (signed-in only), Supabase's own `rls_auto_enable`, and the leaked-password note (Google sign-in only, so it doesn't apply).
- The CLI is linked back to staging.
- **Phase 4D is complete** in code and schema. The calendar fills once `calendar_writer` has its login and the Vercel variables are set (below).

## Decided on 28 Nov (4E plan, phase-4.md; Ikram: "Approve all")
- **Two stacked PRs:** 4E-i Notebook (0024, which also revokes `service_role`'s leftover rights on `economic_events`), then 4E-ii Attachments (0025, the first Storage bucket).
- Daily Journal and Sessions Recap read `daily_entries` (no copy); rich text (TipTap) for trade notes and your own notes only; a trade note shows the stored grade above your note; templates are yours (Blank, plus the London/NY FX templates to add in one click); uploads go straight to Storage and a function records them; the grading panel's pasted screenshot uploads at once.

## Done on 28 Nov (4E-i so far, branch `phase-4e-notebook`; 0024 not applied anywhere)
- **Core:** `notebook/` (`noteBodyProblem`, `noteText`, `templateToDoc`, title, folder and template checks, `NOTEBOOK_LIMITS`) and `templates/notes.ts` (`NOTE_TEMPLATE_LIBRARY`: the memo, the star table, the full review; the lab now reads them from core).
- **Migration 0024:** `templates`, `note_folders`, `notes`; `ensure_notebook`, `save_note`, `set_note_favorite`, `set_note_trashed`, `delete_note`, `empty_note_trash`, `save_note_folder`, `delete_note_folder`, `save_template`, `delete_template`. A note's body is checked in SQL in core's words (node and mark types, web and mail links only, 100,000 characters of text, nesting and node caps, the JSON at most 600,000 bytes). Undo import refuses to delete a trade you wrote a note on. `service_role` can no longer write `economic_events`. `supabase/tests/notebook_rls.sql` passes on PGlite, with a drift test of core against the SQL helpers.
- **Web:**
  - `/notebook` with folders (an ARIA tree, Add folder, rename and delete your own), the note list with search, and the open note: a trade note (figures, rating, View trade details, then your note), your own note (title, favourite, move, trash), Daily Journal (the day's plan, saved through 0022) and Sessions Recap (the Close review, read only); Trash with Restore, Delete for good and Empty trash (each asks first);
  - `/notebook/templates`: your templates (edit, delete), the London/NY FX ones to add in one click, each folder's default;
  - the rich-text editor (TipTap 3: bold, italic, underline, strikethrough, links, heading, lists, quote, Undo/Redo) with autosave (one save at a time, rev checked, a conflict stops saving until reload);
  - a trade note shows the stored grade (the Strategy tab's card) between its figures and your note;
  - the trade page has a Notes tab in the right pane, beside Running P&L, so Stats stays in view; Notebook is in the sidebar;
  - Today's plan now offers your own day template (the Daily Journal default, else your first), not the memo from core (non-negotiable 1);
  - lab: `/lab/app-shell/notebook/{trade,trade-empty,note,trash,day,recap,templates}` and `/lab/app-shell/trade/16-nov/notes`.
- **Reviews:** db-security (no blocker; fixed: the search text in document order, with a drift test against core `noteSearchText`; the JSON size checked first; empty text nodes, a doc inside a doc and content on a leaf refused; the Undo guard locks the note and counts a title; `save_note` locks the trade; the checks file covers B's attempts, policy roles, anon writes and an empty note), server-code (no high; fixed: autosave stops only on a real conflict, a trade note's first save no longer remounts the editor, a move saves the editor's latest text, edits don't reload the whole Notebook, the list reads only the first 2,000 characters, the trade page loads its note in parallel, bad ids and dates are not-found), rules (fixed: the day result uses the band your selected accounts share, a sample trade isn't called missed, W/BE/L says how many had R, the star table names SLQ and cites audit_rubric §1) and ui (fixed: the stored grade, the title as the heading, View trade details outline, View in Trades opens that day, day rows show net R, readable line length, Blank in the template picker, the recap link). The star table is now plain lines, not a pipe table. The ux-reviewer subagent isn't available on this machine.
- **Not done (minor):** the toolbar is 12 tab stops (no arrow keys); folder defaults use a native select; Favorites and Trash see only your newest 500 notes.
- **Decided (Ikram, 28 Nov):**
  - **Q151:** the offered "Trade review (full)" copy reads "Tags:" in place of audit_rubric §2's "TradeZella Tags:" (no TradeZella copy ships). It was the only TradeZella text in any template; a test now checks every offered template, and the doc test allows only that one change;
  - **Q152:** a journal day's summary (its row figure and its strip) uses the same accounts as Today and Progress: active, not backtest, whatever the header selects. Trade Notes still follow the header's selection.
- **Not yet:** attachments (4E-ii).
- **PR #56** opened (28 Nov).
- **0024 on staging (28 Nov, Ikram's go-ahead; prod untouched):**
  - only 0024 was pending; staging runs Postgres 17.11 (0024's `on delete set null (column)` needs 15 or later);
  - `notebook_rls.sql`, `calendar_rls.sql`, `journal_rls.sql`, `reviews_rls.sql`, `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED` and roll back (still 1 user, 0 notes, folders or templates), and all 33 allowlist checks pass;
  - `database.types.ts` is regenerated and matches the hand-written version, apart from order, relationships and the generated column's insert type;
  - the security advisor lists 37 user functions (the 27 before, plus 0024's 10), each for signed-in users only, plus Supabase's own `rls_auto_enable` and the leaked-password note (Google sign-in only, so it doesn't apply). 0024's helpers are not callable from outside.
  - db-security-auditor re-check on staging: no blocker or major. All 16 deployed function bodies match the file (md5); grants, RLS, policies, the Undo trigger, the `economic_events` revoke and the generated column are as designed. Minor, project-wide (not new in 0024): Supabase's default grants let `service_role` TRUNCATE every public table (skipping RLS and row triggers, so also past the Undo guard via `trades` cascade), and it keeps MAINTAIN on `economic_events`. Server-only key, never used by the app. **Before outside users (Q112 list):** one migration revoking `truncate, references, trigger, maintain` on public tables from `service_role` (and the default privileges for new tables).

## 4E-i merged (28 Nov)
- **Decided (Ikram):** Q151 ("Tags:" in the full-review template) and Q152 (the day summary on the Today/Progress accounts); see 4E-i above.
- **PR #56 merged** into `main` (`d98380b`) on Ikram's go-ahead, with CI green; `main`'s files match the tested head (`9a7d688`).
- **0024 on prod (28 Nov, Ikram's go-ahead)**, pushed from `main` so 0025 stayed behind:
  - pre-flight (read-only): `chartemis-prod`, 1 user, no trades, no Notebook tables, Postgres 17.11; only 0024 pending;
  - on prod, `notebook_rls.sql`, `calendar_rls.sql`, `journal_rls.sql`, `reviews_rls.sql`, `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED` and roll back (still 1 user, 0 notes, folders or templates), and all 33 allowlist checks pass;
  - the security advisor matches staging: 37 user functions (signed-in only), Supabase's own `rls_auto_enable`, and the leaked-password note (Google sign-in only, so it doesn't apply);
  - the CLI is linked back to staging. **4E-i is complete.**

## Done on 28 Nov (4E-ii so far, branch `phase-4e-ii-attachments`; 0025 not applied anywhere)
- **Core `attachments/`:** owner and file checks in 0025's words, the limits, the storage path.
- **Migration 0025:** the private `attachments` bucket (PNG/JPG, 10 MB) with own-folder Storage policies (add, read, remove; no overwrite); the `attachments` table (a trade, a day or a note); `register_attachment` (checks the stored file and its owner, 20 per owner, 900 MB per user) and `delete_attachment` (returns the path); Undo import refuses a trade with screenshots. `supabase/tests/attachments_rls.sql` passes on PGlite, with a Storage stub in the test harnesses and a drift test of the owner check.
- **Web:** one gallery (drop, paste, Choose files; open larger; Delete asks first; "N of 20") on the trade page's new Attachments tab, under Notebook trade notes, your own notes and day plans, on Today → Prepare, and in the grading panel (a pasted screenshot uploads at once). The browser uploads straight to your folder, then the server records it; a refused file is removed again. Deleting a trashed note for good removes its files too. Lab: `/lab/app-shell/trade/16-nov/attachments` and the Notebook pages, with sample pictures and nothing uploaded.
- **Reviews:**
  - db-security: no cross-user leak. Checked on staging first (read-only, plus one rolled-back probe): the migration owner reads `storage.objects` past RLS and can create its policies and the bucket; 0025 now refuses to install otherwise. Its major is fixed: an upload must be **reserved** (`reserve_attachment`, counted against both caps, an hour), Storage accepts a file only at a reserved path of yours, and a recorded file can't be removed around the app. Also fixed: `delete_note` and `empty_note_trash` return the deleted notes' screenshot paths from the same transaction (redefined in 0025), a note's owner row is share-locked, a trade's note can't take screenshots directly, and a user index for the 900 MB sum. The checks file covers reservations, B on A's real trade and file, the note paths and a user removed with screenshots still on a trade;
  - server-code: no high; fixed: a refused upload's file is always removed (unless already recorded), failed removals are logged, links renew when a picture fails or a tab returns after 45 minutes, an upload during the first load isn't lost, paste stops at the limit and says what was skipped;
  - ui: no blocker; fixed: the whole drop zone is the control (click, Enter, paste with focus), it shrinks to one line once screenshots exist, larger tiles, focus moves to a neighbour after Delete, a viewer with previous / next and "N of M", a loading shape, the client checks files by the server's rule, Attachments after Executions, "Trade screenshots" on trade notes, a Today capture.
- **Applied, to confirm (Ikram):** 20 per trade, day or note; 900 MB per user; images only; Undo refuses a trade with screenshots.
- **PR #57** opened (28 Nov).
- **0025 on staging (29 Nov, Ikram's go-ahead; prod untouched):**
  - only 0025 was pending;
  - `attachments_rls.sql`, `notebook_rls.sql`, `calendar_rls.sql`, `journal_rls.sql`, `reviews_rls.sql`, `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED` and roll back (still 1 user, 0 attachments, reservations or files; the bucket is private), and all 33 allowlist checks pass;
  - `database.types.ts` is regenerated and matches the hand-written version, apart from order, relationships and the two internal helpers (`attachment_owner`, `attachment_owner_problem`, not callable from outside);
  - the security advisor lists 40 user functions (the 37 before, plus `reserve_attachment`, `register_attachment` and `delete_attachment`), each for signed-in users only, plus Supabase's own `rls_auto_enable` and the leaked-password note (Google sign-in only, so it doesn't apply);
  - db-security-auditor re-check on staging: no blocker or major. All 8 function bodies match the file (md5); the bucket (private, 10 MB, PNG/JPG), the three Storage policies (no other on `storage.objects`, no update policy), table grants, RLS, constraints, indexes and the Undo trigger are as designed. One minor, **fixed in 0025**: `register_attachment` now locks the Storage row it checks (`for share`), so a delete racing the save can't leave a recorded row with no file; the function was re-created on staging from the file (grants unchanged), and the attachments, notebook and allowlist checks pass again. The other minor is the project-wide `service_role` TRUNCATE item, which now covers `attachments` and `attachment_uploads` too (Q112 list).
- **Before outside users (Q112 list):** remove a user's Storage files when the user is removed (`owner_id` is text, no cascade); a periodic sweep of files with no row and expired reservations; Storage checks the signed-in user only, not the allowlist; check image bytes, not just the declared type; tests of the actions with a mocked client.

## Phase 4E live (29 Nov)
- **Ikram tested 4E-ii** on the PR #57 preview. **PR #57 merged** into `main` (`df30e45`) on his go-ahead, with CI green; `main`'s files match the tested head (`fcb9be1`).
- **0025 on prod (29 Nov, Ikram's go-ahead)**, pushed from `main`:
  - pre-flight (read-only): `chartemis-prod`, 1 user, no trades or notes, no attachments bucket, table or `storage.objects` policy, Postgres 17.11; the migration owner bypasses RLS and can read and lock `storage.objects` (0025's install guard); only 0025 pending;
  - on prod, `attachments_rls.sql`, `notebook_rls.sql`, `calendar_rls.sql`, `journal_rls.sql`, `reviews_rls.sql`, `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED` and roll back (still 1 user, 0 attachments, reservations or files), and all 33 allowlist checks pass;
  - the bucket is private, 10 MB, PNG/JPG only; `storage.objects` has exactly 0025's three policies; `register_attachment` has the Storage row lock;
  - the security advisor matches staging: 40 user functions (signed-in only), Supabase's own `rls_auto_enable`, and the leaked-password note (Google sign-in only, so it doesn't apply);
  - the CLI is linked back to staging.
- **Phase 4 (4A–4E) is built and live.** The calendar fills once Ikram's setup below is done.

## 4E-ii live and Phase 5 planned (29 Nov)
- **PR #57 merged** into `main` (`df30e45`), and **0025 is on prod**. Checked read-only on 29 Nov: 0025 is in prod's migration list; the `attachments` bucket is private, 10 MB, PNG/JPG only; the three Storage policies; RLS on `attachments` and `attachment_uploads`; 1 user and 0 attachments. **Phase 4 is complete.**
- **Phase 5 plan approved by Ikram (29 Nov)** in plan mode. Spec in `docs/phases/phase-5.md` (branch `phase-5-spec`): six stacked sub-phases, 5A analytics core and filters, 5B the full Dashboard, 5C Reports part one, 5D Reports part two (0026 `recap_views`) and the new reports, 5E fill-based insights, 5F What-If, pivot grid, custom stats and export.
- **Decided (Ikram, 29 Nov):**
  - **Health score (Q9, Q12 closed):** the documented six metrics and weights. Drawdown % and consistency are clamped to 0–100. Below 1.8, profit factor and avg win / avg loss score linearly from 0 at 1.0 to 50 at 1.8. Greyed under 10 trades with R. The fixture month's Health values are added in 5B;
  - **What-If, pivot grid and custom stats** come last (5F);
  - **No price data in Phase 5:** the chart, MAE/MFE from prices, the running P&L from prices and price-path insights move to V2, with Q112;
  - **Q125 closed:** backtest accounts are left out of the Dashboard and Reports, as Q145 does for Today and Progress.

## Done on 29 Nov (5A so far, branch `phase-5a-analytics-core`, stacked on #59; no migration)
- **Spec approved by Ikram (29 Nov):** "Approve, start 5A".
- **Core `analytics/`** (filter, days, tags, groups, calendar, recaps, health) with nullable R. Core `stats/` gains `resultCounts` and a per-trade breakeven. Details are in phase-5.md "Done in 5A".
- **Lab:**
  - the reports data is an adapter over core; all 534 lab tests pass unchanged;
  - the Overview's gross average R is fixed;
  - `/lab/app-shell/with-trades` takes the live URL filters.
- **Live:**
  - the Dashboard and Trades headers have Filters and a Date range (presets and custom), kept in the URL, with chips;
  - the KPI row and the Trades views follow them;
  - backtest accounts are left out of the figures (Q125).
- **Search-param "hidden copy":** this is React's streaming swap, not a leftover bug (phase-5.md). An e2e test checks a single copy after a URL change.
- **Reviews:** rules-auditor, server-code-reviewer and ui-reviewer; their findings fixed (phase-5.md 5A). The ux-reviewer subagent isn't available on this machine.
- **PR #60** opened (29 Nov), stacked on #59.

## Decided on 29 Nov (5A; Ikram approved the PR #60 preview)
- **Discretionary trades count by default** on the Dashboard and the trade log, so equity and drawdown stay reconciled; leaving them out is a filter.
- **Q153:** consistency scores 0 when the period is net losing or flat, has fewer than two profitable days, or its best day is at least its net. Built in core `consistencyPct`.
- **Q154:** clean = graded, no Mistakes tag, no rule break and no hard rule missed (a discretionary trade that missed one is out, Ikram); mistake-free discretionary trades are in the baseline unless the Discretionary filter leaves them out. Built in core `tagReport`. No fixture figure changed.

## Phase 5A live (29 Nov)
- **PRs #59 (spec) and #60 (5A) merged** into `main` in order with merge commits, on Ikram's go-ahead: #59 (`4407e41`), then #60 (`886d952`), retargeted to `main` first. No migration.
- CI: #60 passed (14m55s, against the spec branch); `main`'s tree equals the tested #60 head (`8482520`). #59 (docs only) failed twice on **flaky marble-theme axe contrast checks** (different tests each run; dark-theme text on the light ground, so the theme switch races the check), and the e2e job is close to the 15-minute limit. To fix before 5B.
- **Phase 5A is complete.**

## Done on 29 Nov (5B-i, branch `phase-5b-dashboard`; lab only, no migration)
- **Plan approved by Ikram (29 Nov):** two stacked PRs, 5B-i (lab, Checkpoint A) then 5B-ii (live).
- **Decided (Ikram, 29 Nov):**
  - **Q30:** keep both bases, labelled (feature-parity "Health score" → "% view");
  - Health: recovery bands as written; an axis with no data is "—" and left out; a profit with no fall scores recovery factor 100;
  - realised drawdown is **fill by fill** on the Dashboard and in Health (the fixture month: −1.14% of peak, $1,182.73; −1.15R depth).
- **`lib/dashboard/figures.ts`:** series, days, balance from the opening balance, fill-level drawdown, scatter (trades with R only), recent trades, Health with each axis's value and score, pooled Discipline (rule-following trades only, discretionary counted apart), and `calendarMonth`. `month-param.ts`: `?month=YYYY-MM`, keeping the filters.
- **`DashboardGrid`** (rows 2–5) is shared by `/lab/dashboard` and the live twin `/lab/app-shell/with-trades`, which now shows the full grid on the URL's filters. The Health tab is computed (93 on the fixture month; `fixtures.md` Health table, closes Q9). The calendar has month links; recent trades link to their pages; no Open positions tab in the app (Q123).
- **Reviews:** rules-auditor (opening balance, % drawdown, no-R points and calendar days, radar axes with no data, Discipline counts) and ui-reviewer (the twin's Progress card, greying recolours text for AA, no empty row 5, link cues, our own wording) findings fixed.
- **Not done (to 5B-ii):** the live page; the dataset's fills, grades' snapshots and journal days; payouts and resets inside a period (the ledger's path); a 2200px-wide four-column layout and a 2560 capture; a capture of the Health tab; "This month" isn't marked current when it is.

## Done on 29 Nov (5B-ii, branch `phase-5b-ii-dashboard-live`, stacked on #63; no migration)
- **Checkpoint A (5B-i) approved by Ikram (29 Nov)** on the PR #63 preview.
- **Real Dashboard:** rows 2–5 under the KPI row and challenge cards, on the URL's filters and date range: Scores (Discipline from stored grades, Health), the Progress card (the Progress view's heat map, today's score and the perfect-day streak, with links), cumulative, daily, recent trades (linked), balance (the ledger's), the calendar (month links, journal marks) and drawdown, trade time and duration. The slogan shows once trades exist (Q92). Four columns from 2200px.
- **Data:** the dataset reads each graded trade's sections; the Dashboard reads the selected trades' legs (8 chunks at a time; a failed read counts each trade at its close and says so). Core `ledgerSteps` / `balanceAtStep` give the balance at any instant without a ledger per trade.
- **Reviews:** server-code (legs out of the shared dataset, bounded reads, ledger cap, filters and the balance line) and rules (payouts and resets inside a period, overlapping trades, offsetting partials, the app's fills path tested on the fixture month, labels) findings fixed; ui-reviewer on the new captures (Health tab, 2560px).
- **Decided (Ikram, 29 Nov):** once trades exist, the Today card and the challenge cards sit **below the charts** (the slim Today banner stays on top), so rows 2–3 are above the fold. design-direction §2.2 updated.
- **To confirm (Ikram):** with a filter other than dates, the balance line is hidden and drawdown % / Health read on the filtered trades from the account's opening balance (feature-parity "On the live Dashboard").
- **Not checked:** the real page with data (staging): the lab twin and the tests stand in until the PR preview.

## Decided on 30 Nov (5C plan; Ikram)
- **Q7:** breakeven trades stay out of profit factor (3.54).
- **Q45:** scratch = breakeven (±0.1R); the Overview row reads "Average hold, breakeven (±0.1R)".
- **Q77:** a mistake exactly level with the clean average reads "Same as clean trades (n = X). Execution is graded separately from outcome.", neutral, greyed under 10 trades. A rule exactly level reads "Same as when kept (n = X)".
- **Q43 closed:** Mistakes tags are only saved by grading (`trade_tags` is written by `save_review` alone, 0021), so mistake rows are graded trades by construction.
- **5C is two stacked PRs:** 5C-i (lab, Checkpoint A), then 5C-ii (live `/reports`).
- **Questions for Ikram:** Q155, Q156 (at Checkpoint A), Q157.

## Done on 30 Nov (5C-i so far, branch `phase-5c-reports`, stacked on #64; lab only, no migration)
- **`lib/reports/figures.ts`** (`reportsFigures`, `tagReportFigures`): Performance, Overview and the tag reports from any set of trades, nullable R throughout; the realised drawdown **fill by fill** (`realisedPoints`), as the Dashboard and Health read it.
- **`lib/reports/models.ts`** (`modelsReport`): per model (rule-following trades only, Q140; pooled Discipline, Q139) and per rule (follow rate, net / win rate / PF when kept, Q56; rule cost; retired rules, Q-D).
- **Components take data:** a `ReportsProvider` hands the figures, the base for % (null with mixed currencies: money and % read in R) and links to Performance, Overview, the metric chart and the tag report; `TagReport` and `ReportsNav` take their categories and paths; the lab page moved to `lab/reports-page.tsx`. `Table` takes an optional `scrollLabel` (a keyboard-reachable scroll region).
- **New lab route** `/lab/reports/models` (Reports ▾ → Models and rules).
- **Checkpoint A (for Ikram): the Reports drawdown, close-only → fill by fill:**

| | Before | After |
|---|---|---|
| Max drawdown | −1.11% ($1,147.90) | −1.14% ($1,182.73) |
| R depth | −1.15R | −1.18R |
| Peak → trough | 5 → 11 Nov | 5 → 12 Nov |
| Episodes | 4 | 5 |
| Average drawdown | −1.04% | −0.86% |
| Recovery factor | 9.19 | 8.92 |

  The entry half-commissions open small dips, so the trough moves to 12 Nov (its entry, before it won) and a fifth episode appears (Start → 2 Nov, −0.035%: only 2 Nov's entry commission). The R depth is now booked fill by fill too, each fill its share of the trade's R (money ÷ risk), so it agrees with the money fall: −1.18R. Before, each trade's whole R sat on its last fill, so a partial exit at a new peak followed by a loss could show a positive R "drawdown" (rules-auditor, 30 Nov). **This also changes the Dashboard and Health (5B): drawdown −1.15R → −1.18R on the fixture month.** `fixtures.md` keeps the earlier figures until you approve.
- **Reviews:** rules-auditor (recomputed every drawdown figure to the cent; fixed: R depth fill by fill, cost wording on the value as shown, commission and swap "—" with mixed currencies, the recovery factor after a reset uses the net since it, on Reports and in Health, a consistent month order, % rows masked in privacy) and ui-reviewer (fixed: notes that didn't wrap in table cells, a hero row on Models and rules, rules kept every time folded away, rule cost next to Followed and sorted worst first, "— none kept", W/BE/L, "— no losses", the Sharpe and Sortino rows removed, shorter daily-drawdown rows, the baseline card's wording). Noted for later: the daily drawdown leaves out swap (core `realisedPath`); a rule's win % when kept uses one breakeven band; the Export PDF button stays lab-only until 5F.
- **Tests:** the builder on the fixture month reproduces the Derived line and every approved Overview figure but the drawdown (`lab/reports-figures.test.ts`); boundary cases (`lib/reports/figures.test.ts`); e2e for the Models report, the drawdown and the Q45 label, axe in both themes.
- **Checkpoint A (5C-i) approved by Ikram (30 Nov)** on the PR #65 preview: the Reports pages, the Models and rules report and the drawdown fill by fill (−1.18R, 5 → 12 Nov, 5 episodes, average −0.86%, recovery factor 8.92; written into `fixtures.md`). Q155 (recovery factor on the net since a reset) and Q156 (every dip counts as an episode) kept as built.

## Done on 30 Nov (5C-ii so far, branch `phase-5c-ii-reports-live`, stacked on #65; no migration)
- **Live `/reports`** (Performance, Overview, Reports ▾ → Tags and Models and rules) on the URL's filters and date range, on the selected accounts less backtest ones (Q125), through the 5C-i builders. Compare, Calendar and Recaps stay hidden until 5D; no Export button (3R-iv). `/reports` opens Performance; Reports is in the sidebar. The slogan shows once trades exist (Q92).
- **Data:** `liveBalances` split out of `liveDashboardFigures` (opening balance, day starts, a reset inside the period, Q93); the dataset's grades carry R as graded and the grade time, and a rule needs its id, text and kind to be read; `lib/reports/live-figures.ts`, `live-categories.ts` (Model, your categories, Execution window, Session, then Mistakes; "No model / window / session" buckets) and `live.ts` (a head count of journal days in the range).
- **Lab twin:** `/lab/app-shell/reports/{performance,overview,models,empty}` and `/tags/<category>`, on the fixture month through the same live builders; a test shows the live path equals the approved lab figures to the cent.
- **Reviews fixed:**
  - server-code: a failed library read on a tag report no longer takes the page down; a note when the daily stop can't be read;
  - rules: the daily drawdown is left out with a filter other than dates (a day's start counts every trade that day), with a note; kept-rule win rate and PF use each trade's own breakeven band; an unreadable grade never counts as a clean trade, and the Mistakes report says so; the Q93 note on every tab;
  - ui: greying fades chart marks only, never control icons (Marble contrast; also the Dashboard); any set under 10 trades is greyed and says so, filtered or not (Reports only); the empty state shows the plain period and one action (Import trades, or Add an account with none).
- **Questions for Ikram:** Q158–Q160.
- **5C-ii approved by Ikram (30 Nov)** on PR #66. Q158–Q160 stay as built until he answers (combined daily drawdown; discretionary trades under their model in the Model tag report; the menu order). **5C is built and approved.**
- **Not done (minor, from the reviews):** a 2560 capture and wider Overview layout; Performance's cumulative chart has no Start point; the PF / avg win-loss sublines of the Dashboard; "Best/Lowest month" with one month; the Models report's model nets compete with the hero; one count format in the cross grid; an account missing from the ledger map still opens on its base balance (inherited from 5B-ii); Tags and Models build the summary figures they don't show. The docs-sync auditor and the full e2e suite weren't run (the affected specs were: 81 passed).

## Phase 5B and 5C live (30 Nov)
- **PRs #63–#66 merged** into `main` in order with merge commits, on Ikram's go-ahead ("merge when green"): #63 (`28b9daa`), #64 (`331ee4f`), #65 (`1a931e5`), #66 (`6708690`). Each stacked PR was retargeted to `main` first; CI was green on each before the retarget (the re-runs the retarget started for #65 and #66 were still pending at merge). `main`'s files equal the tested #66 head (`9b02e1f`). No migration.
- **Phase 5B and 5C are complete.** Next: 5D (Reports part two: Compare, Calendar, Recaps with 0026 `recap_views`, and the new reports, lab first).

## Done on 30 Nov (5D-i, branch `phase-5d-reports-2`; lab only, no migration)
- **Plan approved by Ikram (30 Nov):** two stacked PRs, 5D-i (lab, Checkpoint A), then 5D-ii (live, 0026 `recap_views`).
- **Core `analytics/buckets.ts`:** bucket reports with nullable R (`bucketBy`, `dayTimeBuckets`, `symbolBuckets`, `rBandOf`, `capBandOf`, `quartileBuckets`, `riskAdherence`, `daysPastStop`, `winsVsLosses`, `psychologyBuckets`).
- **Web builders** shared with 5D-ii: `lib/reports/{buckets,calendar,compare,recaps}.ts`. Compare keeps each group's filters and date range in the URL (`a.*`, `b.*`).
- **Components take data:** Compare, Calendar, Recaps and the new bucket reports. Lab routes `/lab/reports/{day-time,symbols,risk,wins-losses,psychology,psychology/sample}`; recap ids are now `weekly-2026-11-02` and `monthly-2026-11-01`.
- **Approved figures unchanged:** Compare, Calendar and Recaps match the old lab path cell by cell (`lab/reports-5d.test.ts`).
- **Also changed:** the month calendar (Dashboard too) colours a week's total by its sign as shown (Q76), not the ±0.1R band, and takes each day's result from its caller.
- **Reviews:** rules-auditor and ui-reviewer findings fixed (phase-5.md "Done in 5D-i"). The ux-reviewer isn't available on this machine.
- **For Checkpoint A (Ikram):** the proposals table in phase-5.md (Wins vs losses, the R, risk, lots, hold and score bands, the headline row, Compare's groups), and Q161–Q164.

## Done on 30 Nov (5D-ii so far, branch `phase-5d-ii-reports-live`, stacked on #68; 0026 on staging, prod untouched)
- **Checkpoint A (5D-i) approved by Ikram (30 Nov)** on the PR #68 preview: the proposals kept as built. Q161, Q162 and Q164 stay as built until he answers.
- **Migration 0026** `recap_views` and `mark_recap_viewed`, with `supabase/tests/recaps_rls.sql` (passes on PGlite).
- **Live Reports part two:** Compare, Calendar, Recaps (list and recap) and the five bucket reports at `/reports/*`, on the same builders as the lab. Details in phase-5.md "Done in 5D-ii".
- **Applied, to confirm (Ikram):** Compare and Recaps ignore the header's filters (each group and each period chooses its own trades); the Calendar ignores the date range (it shows its own month, and the header shows Filters only); a recap is marked viewed once it has drawn in the browser; Risk leads with your rules, not an R-band ranking.
- **Reviews:** db-security, server-code, rules and ui findings fixed (phase-5.md "Done in 5D-ii"). Questions for Ikram: Q165, Q166.
- **PR #69** opened (30 Nov), stacked on #68.
- **0026 on staging (30 Nov, Ikram's go-ahead; prod untouched):**
  - only 0026 was pending; this CLI (v3.1) needs `--remote` on `db push` and `db query`, or it targets a local stack (nothing was applied by the first try);
  - `recaps_rls.sql`, `attachments_rls.sql`, `notebook_rls.sql`, `calendar_rls.sql`, `journal_rls.sql`, `reviews_rls.sql`, `trades_rls.sql`, `accounts_rls.sql`, `models_rls.sql` and `settings_rls.sql` give `ALL_CHECKS_PASSED` and roll back (still 1 user, 0 recap views), and all 33 allowlist checks pass;
  - `database.types.ts` is regenerated and matches the hand-written version, apart from order;
  - the security advisor lists 41 user functions (the 40 before, plus `mark_recap_viewed`), each for signed-in users only, plus Supabase's own `rls_auto_enable` and the leaked-password note (Google sign-in only, so it doesn't apply);
  - db-security-auditor re-check on staging: no blocker or major. `mark_recap_viewed` matches the file (md5), definer with `search_path=''`, execute for signed-in users only; `recap_views` has RLS, its one SELECT policy, select-only grants, the four checks (the 2000 floor included), the key and the cascade; `journal_today` stays out of reach. Minor: the project-wide `service_role` TRUNCATE item now covers `recap_views` too (Q112 list). The CLI's banner calls staging "production" (its environment label): check the project ref before any push.
- **5D-ii approved by Ikram (30 Nov)** after his staging test on the PR #69 preview. Q165 and Q166 stay as built until he answers. **5D is built and approved.** Not yet: merging #68 and #69, and 0026 on prod (each on his go-ahead).

## Decided on 30 Nov (order)
- **Finish Phase 5 before Phase 6** (Ikram): 5E, then 5F, then the backtest ledger.

## Done on 30 Nov (5E-i, branch `phase-5e-insights`, stacked on #69; lab only, no migration)
- **Plan approved by Ikram (30 Nov):** two stacked PRs, 5E-i (core and lab, Checkpoint A) then 5E-ii (live).
- **Core `analytics/insights/`:** 11 trade and 15 day fill-based insights, computed on read; "your average" over your closed trades in the 60 days before the day (10 needed), never the filtered view. Price-path insights stay V2.
- **Lab:** the trade header's Insights button, the day-card owl, Insights in the Filters panel, the recap's Insights and weekly Edge scan, and `/lab/insights` (every insight, its proposed rule, a sample sentence, the fixture month's count).
- **Labels are our own plain words**, replacing TradeZella's names (ui-reviewer). The fixture month gives Closed in parts on 5, 12, 17 Nov and 11 perfect days (`fixtures.md` "Insights").
- **Reviews:** ui-reviewer and rules-auditor findings fixed (phase-5.md "Done in 5E-i").
- **For Checkpoint A (Ikram):** the labels and thresholds table in phase-5.md, and Q167–Q170.
- **Not done (minor):** no capture of the Filters panel on Insights; recap insight rows don't link to their trades yet (5E-ii).
- **PR #70** opened (30 Nov), stacked on #69.
- **Checkpoint A (5E-i) approved by Ikram (1 Dec)** on the PR #70 preview: the labels and thresholds kept as proposed; Q167, Q169 and Q170 kept as built. CI on #70 didn't run (GitHub Actions billing; Ikram expects it to reset on 1 Dec).

## Done on 1 Dec (5E-ii, branch `phase-5e-ii-insights-live`, stacked on #70; no migration)
- **Live insights** on the trade page (Insights button), the day cards (owl), recaps (Insights with links, edge scan) and the Insights filter (URL and Compare), from your closed live trades and their stored legs, computed on read. Details in phase-5.md "Done in 5E-ii".
- The live path gives exactly the approved lab insights on the fixture month (`lib/insights/build.test.ts`).
- **Reviews:** server-code, rules and ui findings fixed (phase-5.md). Questions for Ikram: Q168 (extended), Q171, Q172.
- **PR #71** opened (1 Dec), stacked on #70.
- **5E-ii approved by Ikram (1 Dec)** on PR #71; Q168, Q171 and Q172 kept as built. **5E is built and approved.**

## Done on 1 Dec (5F-i, branch `phase-5f-tools`, stacked on #71; lab only, no migration)
- **Plan approved by Ikram (1 Dec):** two stacked PRs, 5F-i (core and lab, Checkpoint A) then 5F-ii (live); custom stats in the URL, not saved (no 0027).
- **Core `analytics/tools/`:** What-If (target with price evidence, skip models, cut-off), the pivot grid, custom stats (five sequence conditions, from results known by each open).
- **Lab:** What-If, Pivot grid and Custom stats under Reports → Tools ▾, controls in the URL, all in R; Export PDF (browser print, privacy kept, "Your strategy, immortalized." on the printed page).
- **Fixture oracle** in `fixtures.md` "Tools". **Reviews:** rules-auditor and ui-reviewer findings fixed (phase-5.md "Done in 5F-i").
- **For Checkpoint A (Ikram):** the proposals table in phase-5.md, and Q173–Q176.
- **PR #72** opened (1 Dec), stacked on #71.
- **Checkpoint A (5F-i) approved by Ikram (1 Dec)** on the PR #72 preview; Q173–Q176 kept as built.

## Done on 1 Dec (5F-ii, branch `phase-5f-ii-tools-live`, stacked on #72; no migration)
- **Live tools:** What-If, Pivot grid and Custom stats on `/reports` (Tools ▾), on the header's filters and dates; What-If judges the target on each trade's stored exit prices and typed MFE (read only when a target is set, at most 5,000 trades). Export PDF on the live Reports nav.
- The live path gives the approved lab figures on the fixture month (`lab/reports-tools.test.ts`).
- **Phase 5 is built** (5A–5F). Next: Phase 6 (backtest ledger), after merging #68–#73 once CI runs.
- **PR #73** opened (1 Dec), stacked on #72.


## Decided on 1 Dec (Phase 6 spec, `docs/phases/phase-6.md`; Ikram)
- **Code gate:** no Phase 6 code until PRs #68–#73 are merged into `main` and 0026 is on prod. The spec branch `phase-6-spec` sits on the #73 head.
- **Two ways in:** a keyboard-first quick entry and grading loop (for TradingView Bar Replay, which saves nothing), and CSV import into a backtest session (cTrader now; FX Replay once its header is shared, Q179).
- **Dates:** a backtest trade keeps the replayed market times. The study date and tested range sit on `backtest_sessions` (0027), scoped to one model and one backtest account.
- **Cohorts by `rule_hash`:** a structural hash of each grade's snapshot, computed on read (no backfill); rule text is left out (Q177).
- **Live vs Backtest:**
  - curves by trade number (#1…#N);
  - adherence drift per rule, Δ = live − backtest;
  - friction in R per trade (Q178), on the backtest side only;
  - the live side defaults to the matching `rule_hash` (Q180).
- **Q181:** new backtest trades belong to a session; older ones group under "No session". **Q182:** firm rules don't apply to backtest accounts (challenge cards and buffers hidden).
- **Guardrails:**
  - quick-entry sizing falls back to a notional 10,000 balance, or 1.00 lot, so lots are never 0;
  - the curve order is `opened_at, closed_at, id`;
  - `save_backtest_session` refuses a model change once the session has trades.
- **Added by the docs-sync audit (2 Dec), approved by Ikram with the spec (2 Dec, PR #74):**
  - guardrail 4: a session's account is locked once it has trades, and an account with sessions can't stop being backtest;
  - guardrail 5 (Q181 on every path): `save_trade` and `import_trades` refuse a new backtest trade with no session; Add trade and plain Import ask for one;
  - guardrail 6: a session trade's model is the session's, set at save and enforced in `save_review`;
  - Q183: a backtest trade's risk cap is checked on the balance it was sized on, with no −5% drawdown cut;
  - `backtest_sessions` has no notes column (the session note is in the Notebook); 6B reads the session list and running strip from the session's own trades, before the dataset scope in 6C.
- **Sub-phases:** 6A core and lab (Checkpoint A), 6B sessions and recording (0027), 6C stats and comparison.
- master-plan §4–§5 and feature-parity "Backtest" updated.
- **Spec approved by Ikram (2 Dec)** on PR #74, with guardrails 4–6 and Q183. He chose to merge #69–#73 and apply 0026 to prod before any Phase 6 code (the code gate).

## Phase 5 live and the Phase 6 spec merged (2 Dec)
- **PRs #69–#73 merged** into `main` in order with merge commits, on Ikram's go-ahead (#68 was already in, `d5756cd`): #69 (`261fae2`), #70 (`4b71e6c`), #71 (`3b86c2d`), #72 (`62779c5`), #73 (`b6d224a`). Each stacked PR was retargeted to `main` first, with CI green; `main`'s files matched each tested head.
- **0026 on prod**, applied after #69 merged: only 0026 was pending; `recaps_rls.sql` and the other nine SQL checks give `ALL_CHECKS_PASSED` and roll back, all 33 allowlist checks pass, and the security advisor matches staging (41 user functions, signed-in only, plus Supabase's own `rls_auto_enable` and the leaked-password note). The CLI is linked back to staging.
- **PR #74 (Phase 6 spec) merged** (`1c37064`), retargeted to `main` first, CI green; `main`'s files equal its head. **Phase 5 is complete; the code gate is open.**

## Done on 2 Dec (6A so far, branch `phase-6a-backtest-core`; no migration)
- **Core `backtest/`:** `ruleHash` (Q177: model, pass mark, groups and rules by id with graded, kind and applies-to; text, results and order don't count; a pure-TS SHA-256; Info rules and Mistakes tags don't count either, Q184), `cohorts` / `currentCohort`, `sequenceOrder` (guardrail 2) and `sequenceCurve` (cumulative net R and its drawdown by trade number, friction per trade, Q178; no-R trades counted apart), `adherenceDrift` (Δ = live − backtest, over graded trades with R; greyed under 10 decided; retired rules marked, Q-D), `quickEntryForm` (guardrail 1: lots from the session's risk % on the account's balance, else a notional 10,000, else 1.00 lot; rounded down; 0.01 minimum; commission on the exit fill; Q115; `balanceUsed` for Q183). Hand-calculated tests.
- **rules-auditor:** fixed: a close before the open (or an unreadable time) is refused, not turned into a short with no R; the stop uses core `validateStop`; grade times compare as instants; retired rules are always marked. Spec wording fixed (order and Mistakes tags not in the hash; the fallbacks; callers leave out missed, sample and discretionary trades; Q183 is 6B's grading caller). **Decided (Ikram, 2 Dec):** Q185 save with a warning (`sizing.riskPct`, `aboveSessionRisk`); Q184 `rule_hash` covers only scored rules and graded sections (Info rules and Mistakes tags left out; an ungraded group with a hard rule still counts, since it can make a Rule break); Q186 discretionary trades apart (`cohorts(...).discretionary`, left out of drift); Q187 a session's risk % above your Risk per trade is allowed, with a warning (6B).
- **Lab (for Checkpoint A):** `/lab/backtest`, `/lab/backtest/session` and `/lab/backtest/compare` on sample SLQ backtest data; figures in `fixtures.md` "Backtest", tested. Details in phase-6.md "Done in 6A".
- **Reviews:** ui-reviewer (one hero per screen, the chart theme, a neutral side toggle, the current set shown once, ultrawide) and ux-reviewer (a keyboard-first entry row: focus in the row, HH:MM in your zone, B/S keys, one problem per field with focus moved there; Grade #N on ungraded trades; no sideways scroll at 1024–1280; friction kept on a bad value) findings fixed.
- **Q184 as built:** an ungraded group still counts in `rule_hash` when it holds a Check or Hard rule (a hard miss there makes a Rule break, and a model with no graded sections scores "% of rules followed"); only Info rules and Mistakes tags are left out.

## Done on 3 Dec (6B-i so far, branch `phase-6b-sessions`, stacked on #75; 0027 on staging, prod untouched)
- **6A approved by Ikram (2 Dec)** on PR #75; the 6B plan approved: two stacked PRs, 6B-i (data and sessions) then 6B-ii (the workbench).
- **Core:** `backtest/session.ts` (session payload, problems in 0027's words, the Q187 warning); `tradePayload` carries an optional `backtestSessionId`.
- **Migration 0027:** backtest sessions with Q181 and guardrails 3–6 on every save path, archived sessions (no new trades, imports or edits; their trades can still be graded), the Backtesting folder and one note per session. `supabase/tests/backtest_rls.sql` passes on PGlite; db-security-auditor findings fixed (no blocker, no cross-user leak).
- **Live:** `/backtest`, New session, a session's page and Edit; Add trade and Import ask for a session on a backtest account and take its model; the Notebook's Backtesting folder and Session note; challenge cards leave out backtest accounts (Q182). Lab twins under `/lab/app-shell/backtest` and `/lab/app-shell/notebook/session`. Details in phase-6.md "Done in 6B-i so far".
- **Reviews:** db-security, server-code and rules findings fixed; grading a session's trade applies Q183 (sized-on balance, no −5% cut, the session's model only).
- **Left (minor):** the session note's title doesn't follow a rename; no mocked-client action tests; no `save_review` call in `backtest_rls.sql` (guardrail 6 is checked through `review_problem`). Lab twins: `/lab/app-shell/backtest*` and `/lab/app-shell/notebook/session`.
- **Questions for Ikram:** Q188, Q189.
- **PR #76** opened (3 Dec), stacked on #75.
- **0027 on staging (3 Dec, Ikram's go-ahead; prod untouched):**
  - only 0027 was pending;
  - `backtest_rls.sql` and the other ten SQL checks give `ALL_CHECKS_PASSED` and roll back, and all 33 allowlist checks pass;
  - `database.types.ts` is regenerated and typechecks;
  - the security advisor lists 43 user functions (the 41 before, plus `save_backtest_session` and `set_backtest_session_archived`), each for signed-in users only, plus Supabase's own `rls_auto_enable` and the leaked-password note (Google sign-in only, so it doesn't apply);
  - db-security-auditor re-check on staging: no blocker or major. All 14 function bodies match the file (md5); grants, RLS, the one SELECT policy, keys, the session columns, the guard and Q188 triggers and the `backtest` folder kind are as designed. Minors, for a later migration: an index on `imports.backtest_session_id`; the session id check in `trade_owner_problem` and `import_trades` is case-sensitive (core sends lower case); the guard triggers run as invoker, safe while the tables stay select-only; the project-wide `service_role` TRUNCATE item now covers `backtest_sessions` (Q112 list).
- **6B-i approved by Ikram (3 Dec)** after his staging test on the PR #76 preview. Q188 and Q189 stay as built until he answers. Not yet: merging #75 and #76, and 0027 on prod (each on his go-ahead).

## Done on 3 Dec (6B-ii so far, branch `phase-6b-ii-workbench`, stacked on #76; no migration)
- **6B-i approved by Ikram (3 Dec)**; 6B-ii started on his "progress to the next step".
- **The session workbench:** quick entry on the session page saves into the session (`saveQuickTrade`), sized on the same balance grading checks (Q183), on the session's model. Enter saves and opens grading on `/backtest/<session>/grade/<id>`, which returns to the session; Esc saves to grade later; Undo archives the last Esc save while ungraded; N for a next-day close. Details in phase-6.md "Done in 6B-ii so far".
- **Lab twin** `/lab/app-shell/backtest/mar` (with a 2560 capture) and `e2e/lab-backtest.spec.ts`.
- **Reviews:** server-code, rules, ui, ux and docs-sync findings fixed (the ux blocker: a second Enter while grading opened could save a copy); minors listed in phase-6.md.
- **Questions for Ikram:** Q190–Q192.
- **PR #77** opened (3 Dec), stacked on #76. **6B-ii approved by Ikram (3 Dec)** on the PR #77 preview, with grading on its own page (not inline). Q190–Q192 stay as built until he answers. **6B is built and approved.** Not yet: merging #75–#77, and 0027 on prod (each on his go-ahead).

## Done on 3 Dec (6C-i so far, branch `phase-6c-stats`, stacked on #77; no migration)
- **6C plan approved by Ikram (3 Dec):** two stacked PRs, 6C-i (the dataset scope, the Stats tab, the `/backtest` rule sets) then 6C-ii (live Compare).
- **Dataset scope:** `loadDataset(pathname, scope)`, live by default (every Phase 5 screen unchanged); backtest reads every backtest account (optionally one session), never mixed with live trades (`lib/analytics/dataset-scope.ts`, separation tests).
- **Stats tab** (`lib/backtest/stats.ts`): a session's or a rule set's trades in R only, over rule-following graded trades (discretionary and ungraded apart): the figure row, the model's rules (follow rate, cost), Sessions, Execution windows, Day & Time. The lab sessions give fixtures.md "Backtest" exactly.
- **`/backtest` rule sets:** the current rule set of the model graded most recently is the hero; other sets are cards. Live now; their Stats links join with the live Stats pages.
- **Lab twins for Checkpoint A:** `/lab/app-shell/backtest/mar/stats`, `/lab/app-shell/backtest/stats`, and the twin home with View stats.
- **Details** (Q186 apart, Q139 pooled Discipline, Q-D retired rules) are in phase-6.md "Done in 6C-i so far".
- **Reviews:** rules-auditor (no blocker; fixed: a rule set is called "latest rules graded", not "current rules", since the model may have changed since its newest grade; a session graded on more than one rule set says so; the picker sorts models by first grade; no R reads "—", never 0R; the note says rule figures use R as graded), server-code (an empty session means every session), ui-reviewer (fixed: greyed bars fade their own colour and keep a full-colour outline, also on Reports; a section in one bucket joins an "All trades in one bucket" line; the cumulative R curve by trade number beside the hero; bucket cards two up from 2200px; Add trade and Import CSV only on the Trades tab; New session back to secondary; one View stats style; "Backtesting" back link on the rule-set page; the picker names the set), docs-sync (fixed), ux-reviewer (fixed: the session's header, actions and Trades · Stats tabs drawn once in a `[session]` layout, so focus stays on the tab and the actions never change between tabs; focus lands on the rule set shown after View stats; a stale or bad rule-set link says which set it shows instead; "latest rules (graded since …)"; Time of day in one bucket joins the line; "not graded yet" links to grading; the greying sentence only when something is greyed; "← Backtesting" everywhere; page titles name the session). Left (minor): no link between a session's Stats and its rule set; charts and Low sample chips are tab stops (shared with Reports); no empty-session lab twin.
- **Applied, to confirm at Checkpoint A (Ikram):** no headline row on the Stats tab; the rule-set page opens on the latest set graded; the `/backtest` hero is the latest rule set of the model graded most recently. Questions: Q193, Q194.
- **Checkpoint A (6C-i) approved by Ikram (3 Dec)** on the `phase-6c-stats` preview. Q193 and Q194 stay as built until he answers.
- **Live:** `/backtest/[session]/stats` and `/backtest/stats` on the backtest dataset; the session's header, actions and Trades · Stats tabs drawn once in a `(tabs)` layout; a session id that isn't a UUID, or isn't yours, is not-found before the read; the cap notes; the home links each rule set to its Stats. Details in phase-6.md "6C-i live".

## Decided on 3 Dec (Q195)
- **New session creates your backtest account** (Ikram): with none, New session makes "Backtest" (100,000 in your usual currency, editable later), so backtesting needs no Settings step. The account itself stays, since it keeps backtest trades out of live figures and gives sizing a balance, currency and breakeven band. Built in 6C-ii, with live Compare.

## 6A–6C-i live (4 Dec)
- **#78 approved by Ikram (4 Dec)** on its preview.
- **PRs #75–#78 merged** into `main` in order with merge commits, on Ikram's go-ahead: #75 (`191a28b`), #76 (`d7349bf`), #77 (`ffa4894`), #78 (`c72306e`). Each stacked PR was retargeted to `main` first; CI was green on each before the retarget, and after every merge `main`'s files matched the tested head.
- **0027 on prod**, applied right after #76 merged (its code):
  - pre-flight (read-only): 1 user, 0 accounts, 0 trades, no `backtest_sessions` table; only 0027 pending;
  - on prod, `backtest_rls.sql` and the other ten SQL checks give `ALL_CHECKS_PASSED` and roll back (still 1 user, 0 accounts, trades or sessions), and all 33 allowlist checks pass;
  - the security advisor matches staging: 43 user functions (signed-in only, `save_backtest_session` and `set_backtest_session_archived` among them), Supabase's own `rls_auto_enable`, and the leaked-password note (Google sign-in only, so it doesn't apply).
- The CLI is linked back to staging. **6A, 6B and 6C-i are complete.**

## Decided on 4 Dec (Q193, Q194; built in 6C-ii)
- **Q193:** the `/backtest` hero shows the model's **active rule set**: the `rule_hash` of its present rules, so the headline reflects the rules you trade now. Older rule sets are counted and linked from it. With no trade graded on the present rules yet, the hero says so.
- **Q194:** a session's Stats stay **pooled** over the whole session by default. When its trades were graded on more than one rule set, the page shows that and offers a rule-set filter.

## Done on 4 Dec (6C-ii-a, branch `phase-6c-ii-compare`; lab only, no migration)
- **Plan approved by Ikram (4 Dec):** two stacked PRs, 6C-ii-a (lab, Checkpoint A), then 6C-ii-b (live).
- **Core `presentRuleHash`** (Q193), with a drift test against `ruleHash`.
- **Shared builders:** Live vs Backtest Compare (`lib/backtest/compare.ts`), the Q193 hero (present rules, earlier sets listed, "nothing graded on your present rules yet" with one next step), the Q194 session rule-set filter (pooled by default), and the Q195 account New session makes (`lib/backtest/auto-account.ts`).
- **Lab twins** for Checkpoint A: `/lab/app-shell/backtest/compare`, `/lab/app-shell/backtest?rules=edited`, `/lab/app-shell/backtest/may/stats`, `/lab/app-shell/backtest/new?accounts=none`. Details in phase-6.md "Done in 6C-ii-a".
- **Reviews:** rules, ui and ux findings fixed. Locally: 1,625 unit tests, lint, typecheck, build, the backtest e2e (34) and `pnpm screens` pass.

## Done on 4 Dec (6C-ii-b, branch `phase-6c-ii-b-live`, stacked on #79; no migration)
- **Checkpoint A (6C-ii-a) approved by Ikram (4 Dec)** on the PR #79 preview.
- **Live:** `/backtest/compare` (the live side: graded, rule-following live trades on the models you backtest, every non-backtest account); the session Stats rule-set filter (Q194); New session makes your backtest account when you have none (Q195); the `/backtest` hero links Compare. Details in phase-6.md "Done in 6C-ii-b".
- **Reviews:** server-code and rules findings fixed. Locally: 1,626 unit tests, lint, typecheck, build and e2e (backtest and smoke) pass.
- **PR #80** opened (4 Dec), stacked on #79. **6C-ii-b approved by Ikram (4 Dec).**
- **Decided (Ikram, 4 Dec):**
  - **Q196:** Compare's live side reads every **active** live account, whatever the header selects (so it works with a backtest account selected and across a run of prop accounts); archived accounts are left out. The page names how many live accounts it read;
  - **Q197:** discretionary live trades are left out of Compare entirely, with no line of their own (no model rules or backtest set to compare);
  - **Q198:** the account New session makes starts on the session's studied-on day. Nothing warns about a backtest trade opened before an account's start date (none such check exists).

## Phase 6 live (4 Dec)
- **PRs #79 and #80 merged** into `main` in order with merge commits, on Ikram's go-ahead: #79 (`429331a`), then #80 (`7b90315`), retargeted to `main` first. CI was green on both before the retarget, and `main`'s files equal the tested #80 head (`dcb1e0e`). No migration.
- **Phase 6 (6A–6C) is complete.** Every phase of the master plan (1–6) is built and live; V2 comes next.

## V1.1 polish (4 Dec; `docs/research/v1-trader-review.md`)
- **Review written** (`docs/research/v1-trader-review.md`): a trader's audit of every screen, with a P0 / P1 / V2 plan.
- **Decided (Ikram, 4 Dec):**
  - palette **Midnight Brass** (option B): token values only, names kept; flat background; brass primary on Midnight, ink on Marble, moonlight focus on Marble;
  - text inputs and selects **keep their 3:1 borders** (P0-2);
  - with trades waiting and no plan yet, the Today banner's primary stays **Start today** (P0-3);
  - the slogan **"Trust the data. Execute the edge." leaves the Dashboard and Reports headers** (P0-5). It has no home now; master-plan §3 updated.
- **Merged into `main`, CI green:**
  - #82 P0-1 Midnight Brass tokens;
  - #83 P0-2 quieter controls (selected items carry a ≥3:1 ring; Met / Missed / N/A each with an icon; a hard miss on a discretionary trade is neutral);
  - #84 P0-3 one primary per screen (sidebar Add trade outline; Grade the trade page's primary; the Today banner's step the Dashboard's);
  - #85 P0-4 no count-up on KPI figures.
- **P0-5 copy pass built** (branch `v1-1-p0-copy`, PR to follow):
  - "how it's computed" sentences moved into (i) tips, which keep their text in the page for screen readers;
  - one Low sample pill per card (`LowSamplePill`), with greyed figures keeping their count and a screen-reader "(low sample)";
  - the header slogan and stale copy removed;
  - kept visible on purpose: the swap sign on Add trade ("+ charge, − credit"), steps to take, and the backtest strip's "Not in these figures".
  - ui-reviewer and ux-reviewer majors fixed. Left, for a later pass: some cards still explain greying in a sentence (Models report intro, model page, bucket wins vs losses, backtest stats, Tools, Progress); bucket rows have no screen-reader "(low sample)"; greyed figures stay tab stops; the Add trade executions table scrolls sideways at 1280 with the sidebar open.
- **P0-6 grade speed built** (branch `v1-1-p0-grade-speed`):
  - **Mark rest met** in each section header: one click marks that section's blank rules met;
  - **Mark all N met · A** beside Save & next for the whole trade. Both keep a rule already marked, and Ctrl+Z undoes them;
  - from 1024px the score, verdict and Save & next sit at the top of the sticky left rail; below 1024px the bottom bar stays;
  - the lab's empty screenshot zone is one line;
  - ui-reviewer and ux-reviewer findings fixed. The ux blocker was a double-click on Mark rest met saving the trade. The buttons now stay in place with a fixed width and read "All marked", and a Save click within 400 ms of a mark is ignored.
  - **Quick picks (Ikram, 5 Dec; branch `v1-1-p0-quick-tags`):** from 1024px the left rail lists the tag categories a trade needs (pick-one rows such as Setups and SLQ trend) and Emotion as pills, so a clean trade is Mark all met, two tag picks, an optional emotion, then Save, with no scrolling. They show once: from 1024px the right column hides its copies, and S and E move to the rail's rows. With no usable stop, the stop field comes first. The verdict and A+ share a line, and the problem line keeps its height, so Save never moves under the pointer. A tag pick is announced. The left column scrolls within the window. Screen capture skips sections hidden at its width.
  - **Left:** rail pills are one tab stop each (no arrow-key group). A needed pick-one category with a single tag (SMC 2.0 Setups) is not preselected: for Ikram.
- **P0-7 every limit on the Today card built** (branch `v1-1-p0-today-limits`, stacked on #88):
  - under "Your limits", one row each for Daily loss, Max loss, Your daily stop (from Settings → Risk, measured from the day's start balance; exactly on it is hit, Q64), Profit target (distance to go) and Trading days, each in money and R;
  - the tightest loss limit is the hero ("Can still lose today, before …"), and its row reads "Comes first: the figure above"; a hit limit reads "Limit hit" in crimson;
  - **Trades left** beside Risk: "N left · X of Y taken" from your Max trades per day and the live trades opened today on all active, non-backtest accounts (Q145); the rules list drops the lines the card now shows;
  - the challenge cards under the Today card no longer repeat the room and days lines;
  - code: `lib/today/today.ts` (`todayLimits`, `keyedRules`), `lib/accounts/challenge.ts` (`dayStartBalance`, `rToGoText`); unit tests for every limit and e2e on `/lab/app-shell/today`.
  - **rules-auditor fixes:** your own daily stop is read on **your** day (midnight in your zone, as Progress reads it; the ledger's new `ownDay`), not the firm's; a breach that later recovered still reads hit (the day's lowest realised balance); exactly −2.00% from summed nets is hit despite float error (Q64); accounts with no firm limit now reach Today, so your stop shows on them (the challenge cards still leave them out); "None · loss limit hit" names the accounts it covers.
  - **Left (minor, rules-auditor D5):** when one firm limit needs live equity, the account shows "needs live equity" and your own stop isn't shown for it; room under $1 reads "$0 left".
  - **Simplified (Ikram, 5 Dec 2026):** the card keeps one hero (what you can still lose today, before the tightest limit), an **All limits** fold-out (daily loss, max loss, your daily stop), one line per other account, Risk per trade with 1R, Trades left today, News today only when there is a release, and the to-grade link and next session in the header. The profit target and trading days are back on the challenge cards ("N more to go"); your rules stay in Settings → Risk (`rulesInForce` removed); the discretionary cap and the trades-taken count moved into (i) tips.
  - **Simplified card reviews:** ui-reviewer and ux-reviewer fixes:
    - two columns from `lg`;
    - whole-unit hero money;
    - 1R beside Risk per trade only with one account, otherwise on each account's line;
    - a hit account always leads;
    - other-account lines name their limit;
    - "No R: Risk per trade is off" once settings exist;
    - new lab route `/lab/app-shell/today/states`.
  - **Blocked sessions (Ikram, 5 Dec 2026):** a session your news rules block today is never offered as the next open; the header names it in ochre ("New York blocked today (FOMC)"), on the Dashboard and on Today → Prepare. The top-bar moon's tooltip still names the next session without news.
  - **Left (from the reviews):**
    - Trades left doesn't say when the room covers fewer full-risk trades;
    - % mode leads with money;
    - the (i) tip's text is read twice by screen readers (shared InfoTip);
    - All limits doesn't remember being open;
    - the hero is `type-kpi`, not `kpi-hero`, before the first trade.
  - **Questions for Ikram:** trades per day counted per trader (built) or per account? Should your own daily stop compete for "comes first" (built: yes)?
  - **Left (minor):** no privacy or 2560 captures; the hero keeps cents; the count isn't refreshed when the tab regains focus.
- **Merged (5 Dec):** #88 (`0e2fc6b`) and #89 (`7fec2e5`) into `main` with merge commits, on Ikram's go-ahead; CI green, `main`'s files equal the tested #89 head.
- **P0-8 mobile floor built** (branch `v1-1-p0-mobile`; read-mostly phone use at 375px, v1-trader-review §3.4):
  - below `md` the menu is a drawer (the hamburger opens it; Esc, the backdrop or a link closes it; the page is inert while it is open); the top bar stays on top; page padding 16px;
  - no sideways scroll: 57 responsive grids gained a base `grid-cols-1`, so a wide table no longer stretches its column (the cause of the 606px Dashboard);
  - the KPI row is two columns on a phone, Net across both, each visual under its figure;
  - Grade's footer on a phone is one bar: ring, score and verdict, one problem line, Mark all (icon) and Save & next;
  - `pnpm screens` captures Dashboard, Today, Trades, Trade, Grade and Progress at 375px (`*-w-375__*`); `e2e/mobile.spec.ts` checks no element overflows on 9 routes, and the drawer.
  - Desktop captures are unchanged apart from anti-aliasing and the live session label.
  - **ui-reviewer fixes:** the month calendar shows each day's date, colour and sign (+ − =) on a phone, with the figures kept for screen readers (the blocker: figures ran into the next cell; `mobile.spec.ts` now checks text stays in its cell or card); day and week trade tables show time, pair, Net and rating; lab Trades puts the month's result and calendar first; Grade puts Met / Missed / N/A under each rule, names "All met" in the bar, doesn't scroll on load and hides keyboard hints; the Progress heat map opens on the latest weeks; the page controls fold behind one **View** button on a phone; the drawer returns focus however it closes, keeps Tab inside, locks the page scroll and resets on widening; Today news and Prepare are captured at 375px.
  - **ux-reviewer fixes** (no blockers; grading a clean trade by touch is 5 taps): on a phone the Today card comes straight after the KPI row on the Dashboard and before the plan on Today → Prepare (visual order only: the tab order is unchanged); the Grade bar's two lines wrap instead of cutting off; tapping a traded calendar day shows its result under the grid; "All met" names its count for screen readers and reads "Marked" when done; the M and T key hints hide below `md`; Esc folds the View controls away.
  - **Left (minor, from the reviews):** the needed tag picks sit below every rule group on a phone (Save & next jumps there); Met / Missed / N/A and tag chips are 28px tall; the heat map's weekday labels scroll away; day cards are long before their trades; the View summary doesn't name the account; the lab grading panel has no file input for a screenshot; the lab Prepare calendar says "as if today were Wed 9 Dec". Not checked on a real phone or on signed-in pages.
- **P0-9 hide "Soon"** (branch `v1-1-p0-soon`): checked, nothing to hide. The live sidebar and Settings menu already list only built pages (3R-iv), and no live page prints "Soon"; the labels left are in the lab, which shows every screen on purpose. `e2e/no-soon.spec.ts` guards it (no "Soon", no disabled item, every item a link, rail collapsed too).

## V1.1 P1 built (5 Dec; branches `v1-1-p1-layout` → `v1-1-p1-entry` → `v1-1-p1-keys`, stacked, not pushed)
- **Checked first:** every P0 item (P0-1 to P0-8) is built and merged (#82–#90).
- **Decided (Ikram, 5 Dec):**
  - **P1-1 in full:** Cinzel only in the wordmark; sections by name, never Roman numerals (**reverses Q28**); the streak numeral and the sign-in headline in Inter (**reverses Q66**); mythos cut to the logo and the A+ marker (no bow, moon, owl, column or constellation);
  - the colour-blind P&L setting is kept **in this browser** (no account setting, no migration);
  - build all of P1, then review at the end.
- **Built:**
  - P1-2 layout: the Risk settings summary rail in money; trade screenshots in the right pane from `xl`; Progress KPI strip with today's rules beside the heat map; a compact Dashboard calendar beside the cumulative curve;
  - P1-3: a Reports left sub-nav and an Overview decision strip;
  - P1-4/P1-5: a position-size helper; Add trade takes the date once with `HH:MM` fills; Duplicate last trade;
  - P1-6: a command palette (Ctrl/⌘+K, `?`) and shortcuts: N add trade, I import, G then a letter to go, J/K older and newer on a trade (paused in fields, dialogs and pages with their own keys);
  - P1-7: Import says which trades have no stop and offers "Grade them now"; Grade lists them first, marked "Stop needed";
  - P1-8: Today's plan is a fill-in form from your day template (Edit as text to leave it), with one stepper;
  - P1-9: the backtest workbench: Save at the row's end, a one-line preview, the next market day, less used actions behind a menu;
  - P1-10: **auto-checked rules (migration 0028)**: a Check or Hard rule can be set to "Check for me" (stop set, risk within your cap, opened inside an execution window), which pre-fills Met or Missed on a first grade (and on a model change), and again when you toggle Discretionary or type a stop (a result you set yourself stays); 0028 refuses an Info rule and a rule of an archived model, group or rule; Duplicate model doesn't copy auto-checks (to confirm);
  - P1-11: **saved views (migration 0029)**: a Views menu beside Filters on the Dashboard, Trades and Reports saves the URL's filters and dates by name, at most 50 per screen;
  - P1-12: a stop-trading signal on the Today banner (your daily stop hit, under 1R left, or your trades taken: a warning, never a block); an import reminder once the last import is 2+ days old; Colour-blind gains and losses (account menu); Export CSV on the Trades table (the trades shown with their stored grades; privacy leaves money and size out); a "Rules costing you most" card on the Dashboard (this month's top three by rule cost on the header's filters with the dates set to this month, from the Models report's figures; its link opens that report with the same filters);
  - P1-1: the brand clean-up above. Ikram's own star table template keeps its I–V, since it is his text.
- **Migrations 0028 and 0029 are not applied anywhere.** `supabase/tests/polish_rls.sql` passes on PGlite with every migration. Staging needs Ikram's go-ahead.
- **Deferred (to confirm):**
  - F7, the weekly review page: a new screen that saves a note, so it needs its own lab round; the weekly recap covers most of it;
  - the commission prefill from Rules & Fees on Add trade (Rules & Fees is lab only);
  - the Settings summary rail is on Risk only;
  - no news-based auto-check; Duplicate model doesn't copy a rule's auto-check;
  - the old Gate D lab screen `/lab/start-my-day` keeps its five-stage layout (history).
- **Checks (5 Dec):** unit tests, lint (0 errors), typecheck, build, all 570 e2e and `pnpm screens` (400 captures) pass. db-security (no blocker; cap per screen, archived group, more tests), rules (auto-checks recompute on Discretionary and a typed stop; the size helper applies the drawdown cut, Q59, and never sizes from the base balance; rule cost on the header's filters; distinct radar labels) and server-code (no high; no write on the Dashboard render, optional reads rethrow Next control flow, a real clock for the stop signals) findings fixed. docs-sync fixes applied.
- **Left (minor, from the reviews):** your own daily stop raises no stop signal on an account whose firm limit needs live equity (P0-7 D5); no action tests with a mocked client for `setRuleAutoCheck`, `saveView`, `deleteView`.
- **ui-reviewer (no blocker) and ux-reviewer fixes:** a compact one-column Dashboard calendar beside the cumulative curve (short figures, the full ones read out) with no grid holes; the Today card lays out by its own width (container query); one "current" mark on the Today stepper; sub-lines in labels, not capitals; Overview's best and lowest month only with more than one month; the lab's models and grading share sample auto-checks on SLQ (window, risk), so "Checked for you" and the pre-fill can be reviewed; the backtest row keeps plain letters (shortcuts pause there); an unsaved Today plan is kept in this browser for the day and guarded on leave; Add trade names an exit timed before the entry ("Press +1d"); the KPI row is 3 + 2 below 1440px; focus stays on the view name after saving a view; the lab twins' palette stays in the lab; "Export CSV" leads the button's name and the CSV says "Gross pips"; "You've taken 5 trades today; your limit is 3".
- **Left (minor, from the ui and ux reviews):** the lab grade queue keeps 19 Nov before 12 Oct (approved 3R-iii order); Duplicate last trade doesn't carry commission, move focus or announce; the size helper's "Use" keeps a prefilled commission; no focus move to the page heading after a palette jump; Reports at 1024 is cramped with both navs; grading's typed stop counts on Enter or leaving the field; the lab top bar and Today card read different lab clocks; plan inputs cut long hints.
- **Question for Ikram:** the size helper sizes on your Risk per trade % only; the fixture month's sizing (17 Nov) was "the lesser of $1,000 and 1%". Should a money cap on risk be a setting?
- **Not yet:** pushing the three branches and their PRs; 0028 and 0029 on staging, then prod (each on Ikram's go-ahead).

## V1.2 P0-1: backtest trades out of live screens (6 Dec 2026; branch `v1-2-live-gate`; no migration)
- **From the backtest audit (6 Dec):** backtest trades (`trade_type = 'live'` on a backtest account) leaked into every screen that follows the header's account selection: the Trades views and Export CSV, a model's figures, the to-grade count and `/grade`, Notebook Trade Notes, the mixed-currency notice, a trade page's Older / Newer, and Getting started.
- **Decided (Ikram, 6 Dec 2026):**
  1. backtest accounts leave the header's account selector; backtest data is reached only under Backtesting;
  2. a backtest trade's Older / Newer (and J/K) stay within its session, in replay order (`opened_at, closed_at, id`), labelled "Older / Newer in this session", with "Back to the session";
  3. Trade Notes lists live trades only; a written backtest trade note stays under All notes and on its trade page;
  4. Getting started counts live accounts and live trades only: "Your first live account", "Your first live trade". The Dashboard's next-step card counts live accounts too.
- **Built:** `loadSelection` resolves over `liveAccountsOf` (fails closed on an unknown account type) and returns `liveAccounts`; `selectAccounts` refuses backtest ids; one `backtestTypeIds` helper replaces eight copies; `lib/trades/neighbours.ts` (`neighbourScope`). Tests: `lib/accounts/live-selection.test.ts`, and a guard `lib/trades/live-gate.test.ts` that lists every file reading trades, grades or fills with why it keeps live and backtest apart (a new reader fails until reviewed).
- **Docs:** design-direction §2.1 (the selector is live accounts only), phase-6.md guardrail 7 and its Context. Q125, Q145, Q152, Q171 and Q196 stand; their mentions of a backtest account "in the selection" are history.
- **Reviews:** server-code, rules, ux and docs-sync findings fixed. Left (minor): the trade page's sidebar marks Trades on a backtest trade; the guard doesn't scan `trade_tags`, `trade_rule_results` or embeds.
- **Checks:** typecheck, lint, 1,699 unit tests, build and e2e pass.
- **Not yet:** commit, PR, and Ikram's staging test (a session with graded and ungraded trades, "All accounts" selected: no backtest account in the selector or trade in Trades, Export CSV, Trade Notes, Models, the to-grade count or `/grade`; Older / Newer stay in the session).

## V1.2 P0-2 to P0-4: any market, its own costs, a session's rate (6 Dec 2026; branch `v1-2-markets-core`, stacked on #96; 0030 not applied anywhere)
- **Decided (Ikram, 6 Dec 2026):** extend the pip model (unit, price step name, size step, smallest size; Stock and Future); per-instrument costs (commission per unit up to 4 decimals, fee per trade, % of notional), the session's cost per unit kept as an override; a fixed rate per foreign currency on a backtest session, locked once it has trades; the instrument's words on single-trade screens. Spec: `docs/phases/v1-2.md`.
- **Confirmed (Ikram, 7 Dec 2026):** the London/NY FX template keeps no costs; with no risk %, quick entry sizes 1 unit (or the smallest size when larger).
- **Built (PR 1):** core `trade/costs.ts` and the spec on `Instrument`; rates through `pipValueFor`, `deriveEntry`, `positionSize` and quick entry; migration 0030; Settings → Instruments "Contract and costs". Live trades are unchanged (Q115).
- **Checks:** typecheck, lint, 1,753 unit tests, the PGlite SQL checks, build, e2e and `pnpm screens`. rules-auditor and db-security-auditor findings fixed or moved to PR 2 (listed in the spec).
- **PR #97** opened (6 Dec 2026), stacked on #96; UI review fixes in. **Not yet:** 0030 on staging (Ikram's go-ahead). PR 2: the workbench, sessions, Add trade, the trade page and the rate lock under a race.

## V1.2 P0-2 to P0-4, PR 2 (6 Dec 2026; branch `v1-2-markets-ui`, stacked on #97; 0031 not applied anywhere)
- **Migration 0031:** a typed session trade carries the rates it was costed on, compared with the session's under a share lock, so a rate change and a save never cross (the 0030 review's major); a rate on the account's own currency is refused.
- **Rates everywhere:** the session form has a rate per foreign currency ("1 USD = … GBP"), locked once the session has trades; quick entry, Add trade, grading and the trade page all use the session's rates.
- **The instrument's words** on the workbench row, Add trade and the trade page (contracts, ticks, points); Add trade can apply the instrument's own costs; Day and Week never add sizes or pips across units; Export CSV names each row's unit and step.
- **UI and UX review fixes:** money in the account's currency on Add trade; sizes and steps in the instrument's words everywhere; a rate reads a decimal comma as the decimal point and never as a thousands separator (core `readRate`); the workbench says up front when its pair has no rate, with an "Add a … rate" link to Edit session; Add trade flags costs applied for other sizes; a week mixing steps draws its bars in R. Lab: `/lab/app-shell/trade/19-nov-contracts`, `/lab/app-shell/trades/week-mixed`, `/lab/app-shell/backtest/apr`, `/lab/app-shell/backtest/new?accounts=gbp-locked`, `/lab/app-shell/backtest/add-trade/gbp`.
- **Left:** the Dashboard, KPI row and Reports in pips mode still add pips across steps; Reports' position-size bands mix units; the Notebook trade strip says "Lots". Full list in `docs/phases/v1-2.md`.
- **Confirmed (Ikram, 7 Dec 2026):** the London/NY FX template keeps no costs; with no risk %, quick entry sizes 1 unit (or the smallest size when larger).
- **PR #98** opened (6 Dec 2026), stacked on #97.
- **0030 and 0031 on staging (7 Dec 2026, Ikram's go-ahead; prod untouched):**
  - only 0030 and 0031 were pending;
  - all 12 `supabase/tests/*_rls.sql` checks give `ALL_CHECKS_PASSED` and roll back, and all 33 allowlist checks pass;
  - `database.types.ts` is regenerated and matches the hand-written version, apart from `NonNullable` on `fx_rates` and three internal helpers (`backtest_rates_ok`, `instrument_num_ok`, `instrument_values`), which neither anon nor signed-in users can execute;
  - the security advisor lists the same 46 user functions as before (signed-in only), Supabase's own `rls_auto_enable` and the leaked-password note (Google sign-in only, so it doesn't apply).
  - db-security-auditor re-check on staging: no blocker or major. All 11 function bodies match the files (md5); `trade_owner_problem` is volatile and takes the session `for share`, `save_backtest_session` takes it `for update` before checking for trades; grants (tables select-only), RLS, the new columns' checks and defaults, and the rates guard trigger are as designed; no staging session or instrument breaks the new rules. Minors: the own-currency rule relies on an account's currency never changing (Q90), so any future currency edit needs a guard on `accounts`; the two-transaction race itself is untested (each outcome is); the project-wide `service_role` TRUNCATE item now covers the new columns' tables too (Q112 list).
- **Questions for Ikram:** Q199, Q200.
- Ikram chose not to install the third-party "taste-skill" for this project (6 Dec 2026): it is built for marketing sites and clashes with design-direction.

## V1.2 P1 started (7 Dec 2026)
- **Ikram chose P1 over merging P0** ("Start V1.2 P1 instead"): #96–#98 stay open, prod untouched. **Decided (Ikram, 7 Dec 2026):** grading in a drawer on the session page (reverses 6B-ii); the exit reason stored (0032); partial exits by % and price; the TradingView import its own plan later. Three stacked PRs on #98 (spec: `docs/phases/v1-2.md` "P1").
- **PR A built** (branch `v1-2-p1-row`; migration 0032 not applied anywhere): T / L / E exit keys and the stored exit reason; Tab skips Next market day, Next day and Side; a short price completed from the last entry on that pair (only as many digits as its decimals); up to 5 partial exits; a screenshot pasted on the row, uploaded once the trade saves; Add instrument from the workbench; a chart time zone per session. Lab: `/lab/backtest/session/partials`.
- **0032:** `trades.exit_reason` (typed, taken trades only, a table check; an import never; null clears it; a trade turned missed drops it) and `backtest_sessions.chart_zone`. `chart_zone` is a required key of `save_backtest_session`, so **0032 and this code must go out together** (staging, then prod). 0032 builds on 0030 and 0031 (it calls their helpers and replaces their session functions), so it reaches prod only after #96–#98 merge and 0030–0031 are applied there.
- **Reviews:** db-security (no blocker or major; its main minor fixed), server-code (the chart zone a row was typed in is checked on save; exit reasons checked against the price), rules (fixed: completion only within the decimals and per pair, a partial on a hold over a day refused when its day is unclear, a too-small split named, a loss-side target never "at target") and ui (Save after the partials, the partial line tied to the exit, "—" for typed exits, Add instrument labels and steps per class).
- **ux-reviewer (blocker fixed):** a short price was completed silently, so a dropped point saved a trade hundreds of pips off. Now the completed price shows beside its label, and a likely typo (completed more than 1% from the last entry, an entry more than 3% from it, a stop, target or exit more than 5% from entry) makes Save ask once. Majors fixed: focus follows a new partial line, a removed one and a removed screenshot; Enter on "+ Partial exit" saves; partial problems show when a line is left and Save focuses them; Esc on a partial line drops the line instead of saving; Add instrument returns focus, shows each problem on its field (no "Instrument 1:") and opens blank; the chart zone sits under Dates with "TradingView shows UTC unless you changed it", and the row links to it. Also: D for next market day, T / L / E in the key hint, "Last exit" with partials, the placeholder on Entry only.
- **0032 on staging (7 Dec 2026, Ikram's go-ahead; prod untouched):**
  - only 0032 was pending; Ikram's preview test showed "Backtesting didn't load" until it was applied (the code reads its columns);
  - all 12 `supabase/tests/*_rls.sql` checks give `ALL_CHECKS_PASSED` and roll back, and all 33 allowlist checks pass;
  - `database.types.ts` regenerated with no diff from the hand-written version (line endings only);
  - the security advisor lists the same 46 user functions (signed-in only), Supabase's own `rls_auto_enable` and the leaked-password note;
  - db-security-auditor re-check on staging: no blocker or major. The four function bodies match the file (md5), modes, `search_path` and grants unchanged; the three new checks validated; no staging row breaks them; tables select-only. Its minor test gaps are fixed (`backtest_rls.sql` now checks that a trade turned missed drops its exit reason and an import never stores one; passes on PGlite and staging). Accepted: SQL checks the exit reason's value, not that it fits the prices (a direct call only misstates your own trade, as gross does; Q112 list); a chart zone later dropped from tzdata stays stored (the workbench falls back to your zone).
- **Left (minor):** partials don't check the instrument's minimum size above its size step; no mocked-client tests for `addInstrument`; grading and the trade page show times in your zone, the session list in the chart zone; an exit reason isn't re-checked if a future edit path changes the exit; the chart zone stays editable once a session has trades; typed and unrecorded exits both read "—" in the session list; Esc still saves the row elsewhere (Q191).

- **PR B built** (branch `v1-2-p1-grade`, PR #100, stacked on #99; no migration): grading in a drawer on the session page (Enter on the row, or Grade #N), Save closes it with focus back where you were, Esc steps back then closes (the trade stays to grade); an "All N logged, graded or not" line on the running strip and the Stats tab. server-code, ui, ux and rules findings fixed. Details in `docs/phases/v1-2.md` "PR B".
- **PR C built** (branch `v1-2-p1-stats`, PR #101, stacked on #100; no migration): a backtest Stats tab names where your edge is (best and weakest instrument, session, setup, side and exit), with new Instruments, Setups, Long vs short and Exit sections and an instrument × session grid. rules, ui and ux findings fixed. Details in `docs/phases/v1-2.md` "PR C".

## V1.1 P1 and V1.2 live (7 Dec 2026)
- **PRs #96–#101 merged** into `main` in order with merge commits, on Ikram's go-ahead: #96 (`b252797`), #97 (`6bacbf9`), #98 (`4b79522`), #99 (`f10f339`), #100 (`1fc4520`), #101 (`ac21429`). Each stacked PR was retargeted to `main` first; CI was green on each, and after every merge `main`'s files matched the tested head.
- **0028–0032 on prod** (Ikram's go-ahead; the pre-flight found 0028 and 0029 missing though their code was live since the V1.1 P1 merges): 0028–0029 applied from `main` before any V1.2 merge, 0030–0031 right after #98, 0032 right after #99.
  - pre-flight (read-only): 1 user, no trades, sessions, instruments or models;
  - on prod, all 12 `supabase/tests/*_rls.sql` checks give `ALL_CHECKS_PASSED` and roll back (still 1 user, 0 trades, 0 saved views), and all 33 allowlist checks pass;
  - the security advisor matches staging: 46 user functions (signed-in only), Supabase's own `rls_auto_enable`, and the leaked-password note (Google sign-in only, so it doesn't apply).
- The CLI is linked back to staging. **V1.1 P1 and V1.2 (P0 and P1) are live.**

## Backtest audit and warnings (7 Dec 2026; branch `claude/project-thread-x3z4qr`, PR #104; no migration)
- **Audit fixes:** a backtest trade's grade page leads back to its session (no queue chips, Save not Save & next); the grading drawer's Save; "Stop needed" in the queue clears once a usable stop is typed; the session list shows each trade's grade and exit, with Grade again.
- **Decided (Ikram, 7 Dec 2026):** warnings are foreground text with an ochre ⚠ (`text-warn`), never ochre words; ochre stays on icons, outlines and chips; amber chips are ink text on an ochre tint with an ochre edge (`chip-warn`); Marble ochre is #A85200. The Grade queue is a left rail beside the panel from 1280px (a chip row below). design-direction §2.3a and §5.1.

- **PR #104 merged** into `main` (`7aad56b`) on Ikram's approval (7 Dec 2026), CI green. No migration.

## Design refresh (7 Dec 2026; branch `claude/project-thread-8fv945`)
- **Audit and plan approved by Ikram (7 Dec):** D1–D5 yes (a brass "precision instrument" direction; brass in Marble; a Midnight shell in Marble; heat map, discipline and progress in brass; an Archivo trial for numerals and titles in Phase 2). Four phases: brand, hierarchy and type, charts, moments.
- **Phase 1 built:** the `brass` token and Marble stone ground (tokens.json, globals.css), the Midnight shell in both themes, the hunt line with its arrowhead (`components/charts/hunt-line-end.tsx`), brass for earned and selected states, sentence-case labels, the balance line in ink. ui-reviewer: no blockers; its majors fixed (balance line, a guard test that brass is never text). Not done: today-card's news "warning" lines stay moonlight (Q33 warnings are information).
- **Narrowed (Ikram, 7 Dec):** less brass, and no dark menu in Marble. Brass now marks only the hunt line and the active nav edge; the shell follows the theme; heat map, Discipline, score bars and selected controls are back to moonlight and ink.
- **Phase 1 approved by Ikram (7 Dec)**; Phase 2 started on his "proceed to next step".
- **Phase 2 built (same branch, PR #106):** three surface tiers (the Dashboard's net figure on the ground with the other four KPIs in one hairline strip; the trade page's net result and a backtest session's net R on the ground, the session's figures in a strip); panels at 16px (`radius-panel`), menus 12, controls 8, chips 6; the **Archivo trial**: a switch on `/lab` (kept in this browser, lab only, also `?figures=archivo`) sets KPI numerals in Archivo Semi-Condensed and titles in Archivo; captures `design/screens/*__archivo.png` for Dashboard, Grade, the 19 Nov trade and a backtest session. **For Ikram:** pick Inter or Archivo before it spreads to the app.
- **Phase 2 decided (Ikram, 8 Dec):** the tiers are dropped (he wants the hero in a card that stands out, and every KPI in its own card again); KPI and hero numerals in Archivo Semi-Condensed across the app, titles stay Inter; `kpi-hero` is 48/54. The lab switch and the `__archivo` captures are removed. Radius by role (16px panels) stays.
- **Figures back to Inter (Ikram, 8 Dec):** after seeing Archivo across the app he prefers Inter for figures; Archivo is removed, and the hero goes back to 40/46.
- **Phase 3 built (8 Dec, on Ikram's "proceed to next step"):** charts with character. Trade and Day win % are a W/BE/L split bar; Profit factor is a balance beam (won and lost R as weights); daily bars label only the best and worst day, with a firmer zero line; calendar days are tinted by size (16–40%, ink text, scale never under 2R); Discipline is one bar per section (Health keeps its radar). ui-reviewer: no blockers or majors; its minors fixed (tint floor and scale, sign on a rounded zero, the worst label's room, tiny segments, beam tilt and stand, section-bar track).
- **Phase 3 approved by Ikram (8 Dec).** **Phase 4 built (same branch):** one motion moment per screen (design-direction §5.5). The hunt line draws in left to right (600 ms) and its arrowhead settles; every other chart is still (recharts draw-in removed). Grade: Save stamps the verdict, the next trade slides in (fades on a phone), the queue row ticks; emptying the queue and closing a day with all three steps done pass one brass sweep that leaves no brass behind. All off under reduced motion; `e2e/motion.spec.ts`. ui-reviewer: no blockers. Fixed: no slide in a session's drawer. Left: the clip-path draw is unchecked in Safari (no WebKit here; if unsupported the line simply shows); the draw replays when a chart remounts; the moments use a 1.5 s window after a save, not a one-shot flag (the queue home swaps panels on commit, then the route opens the trade again).
- **Phase 4 approved by Ikram (8 Dec).** The design refresh (Phases 1–4) is built and approved; **PR #106 merged** into `main` (`c3495a0`) on his go-ahead, CI green, no migration.
- **KPI row (Ikram, 8 Dec):** Net R no longer sits alone. From 1024px to 1439px it is a tall card beside a 2×2 of the other four; from 1440px all five share one row; below 1024px Net spans the row above the 2×2 (`KPI_GRID`, shared by the lab, live and empty rows).
- **Page header toolbar (Ikram, 8 Dec):** one grouped toolbar (accounts and dates · filters and views · units · a Privacy eye toggle), sticky from `md` with a hairline once scrolled (design-direction §2.1). Next on his go-ahead: customisable Dashboard widgets with snapping drag and drop (dnd-kit; KPI row fixed; S/M/L on a 12-column grid; hide and re-add; keyboard moves; desktop only), the layout saved in his account (a migration, staging first).

## V1.2 P2-b and shortcuts hidden (8 Dec 2026; branch `claude/project-thread-x3z4qr`, PR #105; no migration)
- **Ikram (8 Dec):** keep keyboard shortcuts working but show none in the UI (no key chips, hints or "(B)" labels; `aria-keyshortcuts` stays); improve backtesting so it is effective and enjoyable.
- **Built:** the workbench row gains Exit at (Target · Stop · Entry) buttons and a visible "Save, grade later"; "Trade #N saved" in replay order; the next trade starts on the next market day (also on Add trade from a session); the running strip shows a sample-goal bar and the session's hunt line by trade number; "Open (zone)" in the trade list; "not recorded" for exits with no reason; partials and the rest must each reach the instrument's smallest size. Details in `docs/phases/v1-2.md` "P2-b built".
- **Reviews:** rules-auditor and server-code-reviewer: no blockers; minors fixed (rates refusal focus, a stable trade number after quick saves).

- **Session page fills the width (Ikram, 8 Dec):** the ticket's preview sits beside its fields under 1680px, and the ticket and trades sit side by side from 1680px. **P2-c (stats and copy)** built on his "proceed": shared bucket axes, cut long labels, Low sample pills in place of greying sentences, Add trade without sideways scroll, Duplicate last trade carries commission, "Room for N at full risk" on the Today card.
- **PR #105 merged** into `main` (`feec937`) on Ikram's go-ahead, CI green, no migration; `main`'s files equal the tested head (`55a6f56`). **V1.2 P2 (a–c) is live.**

## Audit P0 (9 Dec 2026; audit doc https://claude.ai/artifact/X9Vr7eJw8x3GdWr5hZpcck)
- **PR #110 merged** (`8ae54cb`) on Ikram's go-ahead, CI green, no migration: Edit a live trade you typed (`/trades/[id]/edit`, saved on the trade's rev through `save_trade`; account, taken/missed and a graded trade's model kept; refused if a typed MAE/MFE no longer reaches the new fills) and Remove with a confirm and Restore (`set_trade_archived`); the Dashboard's Today banner shows the room left today (the Today card's hero).
- **Q126 (Ikram, 9 Dec 2026):** a challenge's trading days count the firm day a trade **opened**, as FTMO does (core `accountLedger`, `LedgerTrade.openedAt`). A trade counts once closed. Day and Week views keep the close day.
- **Discipline streak (audit P2-1, Ikram 9 Dec 2026):** one streak replaces the perfect-day and journaling streaks (core `disciplineStreak`): Mon–Fri days closed in the journal with every rule kept extend it, journaled no-trade days included; a missed rule or an unjournaled trading day starts it again; today counts once closed. Best streak beside it and a quiet bronze laurel ("N-day mark") at 5, 10, 25 and 50. Progress hero, Dashboard card and empty state; fixture month: 13, best 13, the 10-day mark. No migration.
- **Rewarding end of day (audit P1-3, P2-2; Ikram's "Approved proceed", 9 Dec 2026; migration 0033, not applied anywhere):**
  - Close is a summary of the day from the stored grades: Discipline (pooled, Q139), rule breaks with their net R, within the rules, A+, the rules missed today with the net R of the trades that missed them, and the plan's bias beside what you traded. Discretionary trades stay apart (Q140).
  - Mood, sleep and confidence are 1–10 pill groups. A closed day reads as text until reopened.
  - **One thing for tomorrow** (`daily_entries.tomorrow`, one line, ≤ 280 characters) shows at the top of the next Prepare (the latest close in the past 7 days).
  - A sixth Progress rule, **Day closed** (Reflect, on by default): met only when the day was closed on Today → Close **that same day** (a later close never repairs it); open while today runs; missed on a past day with a trade or a plan; not recorded before your journal start (Q142). **So a journaled no-trade day is now a perfect day** (fixture month: 13 perfect days, 61 of 61 checks).
  - The All graded card reads "N of M within the rules · K A+" (this session's grades, discretionary left out and said so) and its primary is **Close the day**.
  - 0033 must reach staging before the preview works (the code sends `tomorrow`).
  - **0033 on staging (9 Dec 2026, Ikram's go-ahead; prod untouched):** only 0033 was pending. Applied through the Supabase connector (the CLI here isn't signed in) with its history row (`0033 close_day`); both function bodies match the file (md5), definer with `search_path=''`, signed-in execute only. The connector decodes `\u` escapes, so SQL with them goes in base64. `journal_rls.sql` (the branch copy) gives `ALL_CHECKS_PASSED` on staging (run by Ikram); the generated types match the hand-written `tomorrow`; the security advisor is unchanged (46 user functions, `rls_auto_enable`, the leaked-password note). The other SQL checks don't touch 0033's objects and weren't re-run on staging.
  - **PR #113 merged** into `main` (`d92fac0`) on Ikram's go-ahead, CI green. **0033 on prod (9 Dec 2026, his go-ahead)**, applied the same way right after: both function bodies match the file (md5), definer, signed-in execute only, anon none; history row `0033`; the security advisor matches staging (46 user functions, `rls_auto_enable`, the leaked-password note). `journal_rls.sql` on prod still to run (needs the CLI on Ikram's machine). **Audit items P0-1, P0-3, P1-3, P2-1, P2-2 and Q126 are live.**

## Decided on 9 Dec 2026 (Q124, Q127, Q190, Q199, Q200; Ikram)
- **Q124:** a reset restarts the account at its **base** balance (as built), so balance and limits always agree. feature-parity and phase-4.md updated.
- **Q127:** kept as built: on one date a payout counts before a reset; a day across accounts with different breakeven bands uses ±0.1R.
- **Q190:** each backtest session is sized on **its own running balance** (the account's starting balance plus that session's closed trades, in market order), and the balance used is **stored on the trade**, so grading checks the same figure (Q183) and other sessions never move it. Built 9 Dec (below).
- **Q199:** a cTrader import into a session uses the **session's fixed rates**, as a typed session trade does (0030–0031). A currency with no rate still imports with no R (Q115). Built 9 Dec (below).
- **Q200:** a session's **risk % and cost per unit lock** once it has trades or imports, as its rates do; to test other values, start a new session. Built 9 Dec (below).

## Built on 9 Dec 2026 (Q190, Q199, Q200; branch `claude/project-thread-ds83bl`, PR #116; 0034 not applied anywhere)
- **Migration 0034:** `trades.sized_balance` (session trades only, a table check; stored once by `trade_write`, so a merge, an edit or a retry keeps it); `trade_shape_ok` takes an optional `sizedBalance`; `trade_owner_problem` makes every new session trade name its rates, imports included (0031's check, widened for Q199); `save_backtest_session` refuses a change to risk % or cost per unit once the session has trades or imports (Q200, in core's words). `backtest_rls.sql` covers all of it and passes on PGlite.
- **Q190:** quick entry and its preview size on the session's own running balance (base balance plus the net of that session's trades closed before, `sessionEvents`); quick entry, Add trade into a session and import into a session store it. Grading checks the stored balance, else (a trade saved before 0034) the session balance worked out on read, so re-grading an older session trade can read a different risk % than before; saved grades don't change.
- **Q199:** an import into a session prices a foreign pip value on the session's rates (core `importPayload` `session`), and sends the rates and the balance.
- **Q200:** Edit session shows risk % and cost per unit as text once the session has trades.
- **Reviews:** db-security (no blocker or major), rules and server-code (no blocker or high). Fixed: quick entry sizes on the cent-rounded balance it stores; SQL needs at least a cent; an import skips a position with no fills; more SQL checks (an import stores the balance and a merge keeps it, Q200 on an import-only session, no balance on an older trade with no session).
- **Accepted:** SQL can't check the sized balance itself (as gross; Q112 list). A session with no trades can change its risk % while its first trade is saving (single user, first trade only); a session whose only import was undone stays locked, as its rates do. A merged position counts in the import's running balance with its whole new net, which is right because 0018 refuses a file that doesn't list every close already in. A backtest trade is never edited through Add trade, so its stored balance can't go stale that way.
- **0034 on staging (9 Dec 2026, Ikram's go-ahead; prod untouched):** only 0034 was pending. Applied through the Supabase connector (base64, as 0033) with its history row (`0034 session_balance`). The four function bodies match the file (md5); `save_backtest_session` stays definer and signed-in only, the three helpers stay out of reach of anon and signed-in users; `trades.sized_balance` and its check exist. The security advisor is unchanged (46 user functions, `rls_auto_enable`, the leaked-password note). `backtest_rls.sql`, `trades_rls.sql` and `reviews_rls.sql` give `ALL_CHECKS_PASSED` on staging and roll back (run by Ikram, 9 Dec).
- **PR #116 merged** into `main` (`299619d`) on Ikram's go-ahead, CI green. **0034 on prod (9 Dec 2026, his go-ahead)**, applied the same way right after: the four function bodies match the file (md5), `save_backtest_session` definer and signed-in only, the helpers out of reach of anon and signed-in users; `trades.sized_balance` and its check exist; history row `0034`; the security advisor matches staging (46 user functions, `rls_auto_enable`, the leaked-password note). `backtest_rls.sql`, `trades_rls.sql` and `reviews_rls.sql` on prod still to run (CLI on Ikram's machine). **Q190, Q199 and Q200 are live.**

## Open P&L for equity-based limits (audit P0-5, Ikram's "Approve as planned", 9 Dec 2026; no migration)
- A firm limit measured from equity (daily loss on day-start equity, higher of balance or equity, or trailing equity; max loss trailing the highest equity) no longer stops at "needs live equity". The Today card offers **Enter open P&L**: the floating P&L now, plus only the fields the account's rules need (equity at the firm's reset; highest equity since the reset; highest equity since the account started). Equity = balance + open P&L, and it moves every firm floor on that account. Your own daily stop stays realised (risk_management §3).
- Left empty, equity at the reset is the balance at the reset (the hint says to leave it empty only if nothing was open then). A trailed high that isn't typed is the most the balance and equity show, so the room reads **"up to"**. A typed high is never taken below what is already known. Exactly on a floor is hit (Q85).
- **Kept in this browser** (an httpOnly cookie per account holding the user id and the firm day) until the firm's next daily reset; an account with no daily limit uses midnight in your zone. Over 30 minutes old, the line says to update it. Change and Clear beside it. The challenge card shows the equity used and "Needs open P&L" until it is typed.
- Code: `lib/accounts/open-equity.ts` (asks, anchors, parsing, the cookie), `open-actions.ts` (`saveOpenPnl`, `clearOpenPnl`), `challengeView({ open })`, `components/accounts/open-pnl.tsx`. Lab: `/lab/app-shell/today/open-pnl`. Tests: `open-equity.test.ts`, `open-actions.test.ts`, `e2e/lab-open-pnl.spec.ts`.
- Reviews: rules, server and ui. Fixed: action tests, a future typed time refused, field labels with the currency and distinct hints, the control as an outline button on the account's line, "Needs open P&L" chips, the note before Save. Left as built: the form opens in place (the card grows while typing); one entry per browser (another device asks again); the highest equity since the start must be typed again each day.

## Weekly review (audit P1-2; 9 Dec 2026; lab on PR #121, branch `claude/project-thread-3k50jx`; no migration yet)
- **Plan approved by Ikram (9 Dec):** one page per Mon–Fri week. Left: the week from its recap and the Progress days. Right: Keep / Stop / Try (one line each, at most 280 characters) and ONE rule to watch next week (suggested: the costliest missed rule, else the most missed; active Check or Hard rules only). Save is explicit; a saved review reads as a note with Edit. The Today card shows a "Rule to watch" line with a mark per graded trade. The weekly recap has "Review this week". The Notebook gets a "Weekly reviews" folder (live trades only). No Progress rule for it.
- **Design pass approved by Ikram (9 Dec), all six:** Mon–Fri day tiles tinted like the calendar (journaled and "Progress rules kept" marks); the hunt line beside Net; streak, days on plan, journaled and Discipline as figures; rules missed as terracotta cost bars (2R scale floor) with kept/missed marks, no-cost misses on a "luck, not an edge" line; the rule to watch as a focus card with "Choose another" (radio list, models of the week's misses first); a "Last week you chose to watch X: kept k of n" banner; Keep/Stop/Try prompts with icons, the brass sweep on the first save; week chips (last 8 weeks, reviewed or not) in place of Previous/Next.
- **Built (lab; Checkpoint A approved 9 Dec):** builder `apps/web/src/lib/review/week.ts` (`weekReview`, `suggestWatchRule`, `ruleMarks`, `watchProgress`, `reviewProblems`, `latestReviewWeek`: Fri–Sun review this week, Mon–Thu last week); UI `components/review/week-review.tsx` and `rule-marks.tsx`; lab data `lab/review-data.ts`; routes `/lab/review`, `/lab/review/[week]`, `/lab/review/[week]/new`; the Today card's `watch` prop (`components/dashboard/today-card.tsx`); `EdgeScanSection` and a `reviewHref` on `RecapView`. Tests: `lib/review/week.test.ts`, `lab/review-data.test.ts`, `e2e/lab-review.spec.ts`. ui-reviewer and ux-reviewer findings fixed. Left (minor): Enter on Try saves the review (ux asked for it; ui would prefer Ctrl+Enter).
- **Next: PR 2, the live page** (a new branch stacked on `claude/project-thread-3k50jx`):
  1. **Migration 0035 `weekly_reviews`:** `user_id` (RLS `user_id = auth.uid()`, select only), `week_start` date (a Monday; unique per user), `keep`, `stop`, `try` text (one line, ≤ 280, line breaks refused as core `LINE_BREAK`), `watch_rule_id` (your own active, non-Info rule on an active model; nullable), `rev`, `created_at`, `updated_at`. One definer function `save_weekly_review(week_start, rev, payload)` (`search_path=''`, signed-in only) that refuses a non-Monday, a week after the latest reviewable one (`latestReviewWeek` in your zone), a stale rev, an empty review, and a rule that isn't yours or is archived or Info, in the words of `reviewProblems`. `supabase/tests/weekly_rls.sql` (isolation, no direct writes, each refusal, rev) passing on PGlite; add it to CLAUDE.md's command list.
  2. **Live page** `/review` (latest week) and `/review/[week]` on the real shell, through `weekReview`: the live weekly recap (`lib/reports/recaps.ts`), Progress days (`lib/journal/progress-days.ts`, the Today/Progress accounts: active, not backtest), the week's graded snapshots, the previous week's saved rule, the saved weeks for the chips. Server action `saveWeeklyReview` (check the user, rebuild the input, `reviewProblems`, map 0035's refusals to plain words), passed as `onSave`.
  3. **Elsewhere:** the live Today card's Rule to watch (this week's marks), the live recap's "Review this week", a Today banner link from Friday, the Notebook "Weekly reviews" folder (reads `weekly_reviews`, no copy), and an entry in the sidebar or Reports.
  4. Reviewers: the `supabase/tests` checks then db-security-auditor (migration), server-code-reviewer, `pnpm screens` then ui-reviewer and ux-reviewer. **0035 goes to staging only on Ikram's go-ahead**, prod after his staging test and merge.
- **PR 2 built (10 Dec 2026, branch `claude/weekly-review-live`; 0035 not applied anywhere):** migration 0035 `weekly_reviews` + `save_weekly_review` with `supabase/tests/weekly_rls.sql` (passes on PGlite); live `/review` and `/review/<monday>` (`lib/review/live.ts`, action `lib/review/actions.ts`) on a new dataset scope `JOURNAL_SCOPE` (every active live account, as Today and Progress); `liveWeekRecap` gives a week's recap figures before its recap is due; the Today card's Rule to watch (last week's pick, this week's marks) on the Dashboard and Today; a "Review this week" link on the Today banner Friday to Sunday while unsaved; "Review this week" on live weekly recaps; a virtual "Weekly reviews" Notebook folder (reads the reviews, opens each review page; lab `/lab/app-shell/notebook/weekly`); "Weekly review" in the sidebar. A rule deleted with its model leaves the review's lines (an all-empty row reads as not reviewed). db-security (no blocker or major) and server-code (no high) findings fixed.
- **0035 on staging (10 Dec 2026, Ikram's go-ahead; prod untouched):** only 0035 was pending. Applied through the Supabase connector (base64) with its history row (`0035 weekly_reviews`); the stored statement matches the file (md5); `save_weekly_review` is definer with `search_path=""`, signed-in execute only, anon none; `weekly_reviews` has RLS, one SELECT policy and no write grants. The security advisor lists 47 user functions (the 46 before plus `save_weekly_review`), `rls_auto_enable` and the leaked-password note. `weekly_rls.sql` on staging still to run (it deletes rows, so it runs from Ikram's CLI).
- **In a cloud container:** the repo's Playwright pins a browser the container lacks; use an uncommitted config with `launchOptions: { executablePath: "/opt/pw-browsers/chromium" }` (add it to `.git/info/exclude`), and set `NEXT_PUBLIC_SUPABASE_URL=https://placeholder.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=placeholder` for build and e2e. Run vitest from the repo root.

## Backtest polish from the 9 Dec audit (10 Dec 2026; branch `claude/project-thread-0xzvyg`; no migration)
- **Ikram chose (10 Dec):** the backtest polish batch next (audit P2-3, P2-4, P2-6, P2-7, P1-4).
- **P1-4:** Compare's gap hero shows the likely range of live − backtest expectancy (core `meanDiffRange`, proposed in feature-parity "Gap range on Compare") and a verdict in place of "differences may be noise"; each side's expectancy shows its own range.
- **P2-6 and P2-4:** the session list's Grade column is one compact mark (✓ Within, the A+ laurel, ✕ Rule break, – Discretionary), the full line for screen readers and as a tooltip; Grade again at half strength until its row is hovered or focused (full where there is no hover). A+ comes from the review's saved flag (`BacktestTrade.aPlus`). The Dashboard's Scores card shows the period's A+ count.
- **P2-3:** sample milestones at 30, 50 and 100 trades with R on the running strip, with Compare with live and one brass sweep (kept in this browser). Lab: `/lab/app-shell/backtest/mar/milestone` (a sample count; the session has 12).
- **P2-7:** the workbench preview shows only figures that have a number (one line when none); Exit at buttons are hidden until their price is typed.
- **Not done:** the screenshot thumbnail column (P2-6) needs signed links per row; left for later.
- **Reviews:** ui-reviewer (major fixed: Grade again stays visible) and rules-auditor (no blockers; wording softened, the milestone counts trades with R, the gap range documented).

## Letter grades (10 Dec 2026; branch `claude/project-thread-0xzvyg`; no migration)
- **Decided (Ikram, 10 Dec 2026):** trades are graded **A+, A, B or ✕** (✕ for a rule break, in place of C), in live and backtest. The bands follow each model's pass mark; no band setting. Definition in feature-parity "Letter grade".
- **Built:** core `letterGrade` (`models/letter.ts`); `LetterBadge`; letters in every star rating (tables, day cards, trade page, Notebook), the backtest session list, the grading panel (the letter it will save with) and the Dashboard Scores card (a count per letter); the analytics trade's `letter` and a Grade filter (`grade=`).
- **Reviews:** ui-reviewer (fixed: A+ is an A with the laurel, so the laurel is its one mark; 12px badge text; a 3:1 edge on B; the Scores card letters on their own row, an empty letter faded) and rules-auditor (fixed: one letter rule on every path, Q80 withholding A+ on a trade with no R, no letter on a grade not fully graded, a stored grade's letter from its saved score; a grade with nothing applicable is B). Left (minor): the lab fixture trade pages don't pass the risk-cap flag (the fixture month is within the cap throughout); no rule-break row in the lab backtest sample.
- **Kept quiet (Ikram, 10 Dec 2026):** plain letters, only ✕ in crimson; the Scores card's one muted line. **PR #125 merged** (`0a83447`).
- **Grade report and backtest letters (10 Dec 2026, on Ikram's "next"; no migration):** Reports → Grades (lab `/lab/reports/grades`, live `/reports/grades`); a "By grade" section on backtest Stats after Instruments; Compare's "Grades" and "A or better" rows. rules-auditor and ui-reviewer findings fixed (Q80 on `r_status` too, "Not graded" left off backtest Stats, B muted in the count line, a crimson ✕ in the Grades table). Left (minor): the chart axis and headline cards show "✕ Rule break" uncoloured; the Grades table's Lots column adds sizes across instruments (the V1.2 "Left" item); "A or better" isn't greyed under 10.

## UI polish from the 9 Dec audit (10 Dec 2026; branch `claude/project-thread-0xzvyg`; no migration)
- **Ikram chose (10 Dec):** P2-5, P2-8, P2-9 and P2-10 next. PR #126 (Grade report, backtest letters) merged first (`6e339eb`).
- **P2-5:** tags read in sentence case (`lib/tags/label.ts`: trading acronyms in capitals, place names capitalised, a tag typed with any capital kept as typed), and the model's name dropped from the front where the model is shown (grading pills, the trade page's Strategy tags: "London sweep Asia"). The stored value is in the tooltip ("Tag: …"). Also tag reports, backtest Setups, Filters and the risk-cap tag. Display only: filters, saves and the URL keep the stored value or id.
- **P2-8:** once trades exist the Dashboard has two labelled bands, **Your edge** (the charts) then **Your account today** (the Today card and the challenge cards), so the 29 Nov order stays; no headings before the first trade; on a phone the account band still comes first. Rules costing you most folds into the Scores card, one line a rule, when fewer than three rules cost R.
- **P2-9:** the Progress heat map starts on the Monday of your first journal week (this week before any), up to the 13 weeks read (live only; the lab fixture is unchanged).
- **P2-10:** on a phone, grading's bottom bar shows "Tags 0/2 · pick …" until the needed picks are made; it scrolls to and focuses the first one.
- **Reviews:** ui-reviewer (no blockers; fixed: readable band headings, a compact rule-cost fold, 44px Tags button, ordinary words left out of the acronym list).

- **Grades, clearer (Ikram, 10 Dec 2026):** the Scores card shows one figure, **% A or better** (A+ and A over the scored trades, e.g. 64% of 11), with the counts small and muted beneath (letters with trades only, ✕ crimson); no bar. The Dashboard's band labels ("Your edge", "Your account today") are quiet muted labels with no rule, and more space between the bands. **Discretionary trades are graded but get no letter** (Ikram's choice): core `letterGrade` returns null; lists show a "Disc." tag, the grading panel its verdict; the mix says "+ N discretionary, not scored"; Reports → Grades has a Discretionary bucket. Letter lines read out and copy as one plain line (the hidden "(Grade A+)" text no longer comes along when copied).

## Weekly review live (10 Dec 2026)
- **PR #123 merged** (`567c4e0`). **0035 on staging and prod (10 Dec 2026)**, applied through the Supabase connector with its history row; `save_weekly_review` matches the file (md5); the security advisor lists 47 user functions (the 46 before plus `save_weekly_review`), `rls_auto_enable` and the leaked-password note. `weekly_rls.sql` on staging and prod still to run (CLI on Ikram's machine).

## UI upgrade (10 Dec 2026; PRs #128–#131 merged; no migration)
- **#128 one consistent system:** one rating mark in tables and lists (letter + score, "B 4/5", sections in its tooltip; stars only on the trade page's grade card); plain labels (EUR/USD, Long/Short, 7–8am); four figure sizes (hero 40, KPI 28, figure 20, table 13); chart grid 4% Midnight, 6% Marble.
- **#129 Dashboard:** one Today strip at the top once trades exist (the Today card lives on Today); cards under the KPI row (cumulative R with Scores, calendar, daily R, recent trades, drawdown, balance); the scatter plots moved to Reports → Day & time; the discipline streak a small link in the top bar. Ikram kept the Progress card (design-direction §2.2).
- **#130 Grade, Trade page, Trades:** an all-met section folds to one line; the trade page's net result in its own card with Result, Risk and Timing cards; a summary bar over the Trades table.
- **#131 Reports, Progress:** Overview grouped under Result, Trades, Days, Risk ("Average realized R" dropped, the same as expectancy); the Reports nav folds other groups; one Discipline card on Progress with the 30-day average; quieter drawdown line, empty calendar days unfilled, challenge figures at 20px.
- **Not done:** today's discipline on the Today strip.

## Gemini P0 bug sweep (11 Dec 2026; PR #133, `218377e`; no migration)
- **Workflow (Ikram, 11 Dec 2026):** Gemini (Antigravity, local) owns design: it audits, proposes, builds; Claude reviews logic and data; Ikram merges. Gemini's audit is `docs/design-audit-gemini.md` (PR #132, open), with its **own P0 numbers**, not the 9 Dec audit's.
- **Built (its P0-1, P0-2, P0-5, P0-7):** Add trade and Edit trade keep each typed number as text, so "1.0", "-" and "." never jump or read NaN, and Save goes through the router; daily R bars label the best and worst day by day, not by Recharts's index (a no-trade day had shifted them; test added); the backtest row's toggles use `ring-input`; Settings time fields are 24-hour HH:MM text inputs; Grade shows prices with the instrument's decimals; the weekly review's warning no longer doubles its ⚠; Getting started's Dismiss waits for the 5 s Undo; Day / Week / Table keep the URL's filters; Today's Prepare and Close keep separate browser drafts and leave guards; the trade page keeps its tab across the `xl` breakpoint.
- **Privacy on Add trade (Ikram, 11 Dec 2026):** the size, commission, fee and swap inputs are no longer password fields; in privacy mode they are blurred at rest and clear while focused (Add trade and Edit trade), and readouts stay masked (Q49).
- Claude's review: CI green, no conflicts, no bugs found.

## Gemini currency and placeholders (11 Dec 2026; PR #135, `4f7dc37`; no migration)
- **Its P0-3:** money on the Dashboard and Reports shows the selected accounts' currency symbol (£, €), not always $ (`CurrencyProvider` from the header's selection); mixed currencies read in R (Q93).
- **Its P0-4:** a model's **Missed trades** tab is live (missed trades logged on the model: day, pair, side, entry, stop, target, planned R; the newest 100, kept out of figures); the model **Notes** tab is hidden in the app until model notes exist (`/models/<slug>/notes` is not found); the Progress rules editor says changes re-score the last 13 weeks while saved grades stay locked (Q143).
- **Its P1-11:** Settings, Progress edit and Today → Close show only the **Privacy** eye in place of the full unit switch (`PrivacyToggle`). It doesn't touch Add trade (blurred inputs there, see the #133 entry).
- Claude's review: CI green, no conflicts, no bugs found.

## Gemini responsive and accessibility floor (11 Dec 2026; PR #138, `7e7df1d`; no migration)
- **Its P0-6, mobile (375px) and tablet (1024px):** no sideways scroll on Filters, Settings → Instruments and News, the Models rules editor, the Notebook (list then note below `lg`, two columns at `lg`, three from `xl`), Grade, Trades Week and the weekly review; the folded mobile **View** button shows the URL's dates and filter count; only the title and toolbar stay sticky.
- **Its P1-9, accessibility:** `InfoTip` has a 24px target and pins open on tap; the six hand-built (i) tooltips use it. Touch targets reach 40px on a phone (mood pills, Grade controls, filter chips, View). The top bar is inert while the menu drawer is open.
- **Claude's fix before merge:** an (i) tip keeps its explanation in the page for screen readers (V1.1 P0-5), as before; only stat cards and Overview rows, whose label text sits in the figure, describe the button while the tip is open. The mobile InfoTip test waits for the tip before measuring it.
- The two unit tests that fail on Windows (`controls.test.ts` calls `grep`, `backtest-sql.test.ts` checks LF line endings) pass on Linux CI.

## Rules kept and process vs outcome (11 Dec 2026; branch `claude/project-thread-0xzvyg`; no migration)
- **Decided (Ikram, 11 Dec 2026):** letters (A+, A, B, ✕) leave the UI. A graded trade shows the **rules kept** ("4/5" sections or "9/10" rules), a crimson ✕ on a rule break and the A+ laurel, and a **process-vs-outcome** result worked out on read: Earned win, Good loss, Lucky win, Earned loss, or kept / broke rules at breakeven. Discretionary trades sit apart. Saved grades don't change (non-negotiable 3). Not decided: Entry / Management / Exit ratings (offered for later).
- **Built:** core `models/process-outcome.ts` (`processOutcome`, `keptRules`, `processTally`); `GradeMark`, `OutcomeChip` and `ProcessMix` (`components/grade-mark.tsx`, was `letter-grade.tsx`); the Dashboard Scores card (% within the rules, a 2×2 with net R); the trade page's outcome chip; Reports → Process vs outcome (path unchanged, `/reports/grades`); backtest Stats' section and Compare's Within the rules and Lucky wins rows; the `outcome=` filter (replaces `grade=`). Definition in feature-parity "Process vs outcome".

## Codex trader review approved (12 Dec 2026; `docs/reviews/2026-12-12-codex-trader-review.md`)
- **Codex (Astra) reviewed `main` at `0dc555e`** as a commercial FX trader: 77% (C+). **Ikram approved everything it suggests (12 Dec 2026), including every item marked CHALLENGES A DECISION.** The review is kept verbatim in `docs/reviews/`.
- **Decisions this reopens (Ikram, 12 Dec 2026):**
  - **Q196 reopened:** Compare can pick an account or a group of accounts; "all active live accounts" stays as an option.
  - **Q137 reopened:** grading drafts sync to the server, with explicit conflict handling, so a review started on desktop can finish on a phone.
  - **Q177 reopened:** a rule's wording change asks whether it clarifies the wording or changes the trading condition; a changed condition starts a new backtest cohort. Snapshots stay as saved.
  - **Q115 reopened:** live trades on an instrument valued in another currency are converted through a verifiable historical rate, so they get an R.
  - **Passing vs all kept (W3):** "All rules kept", "Passed model · 4/5", "Rule break", "Daily checks met" and "Journaled days" are shown apart; historical scores unchanged.
  - **Bulk marking (W2):** the next unanswered rule comes before Mark all on a phone; bulk marking stays secondary.
  - **Sample counts (W3, W4):** rule cost shows kept and missed counts and is qualified by the smaller group; comparison expectancy shows "trades with R of total" with the excluded reasons.
- **New work it adds:** stop provenance on imports (trader-confirmed, broker original, inferred from a closing row, unavailable; inferred stops labelled unconfirmed with a fix path; grades never change silently); the Today banner carries "up to" and "as of"; execution stars saved and reloaded (migration 0036), hidden on live screens until then; a results-hidden grading mode; a focused weekly review; evidence drill-down from every cost figure; onboarding with a contract check; resumable mobile review; a replay bookmark.
- **Who builds what (AGENTS.md):** Claude: the review in the repo, 0036 and the stars data path, stop provenance, the banner's estimate and freshness, per-account Compare data, server drafts, the wording check and live FX. Codex: sample-count labels, passed-vs-all-kept labels, next rule above bulk mark, P2-4 cost labels. Gemini: the focused weekly review, evidence drill-down, the results-hidden mode, onboarding with a contract check, mobile resume and the replay bookmark.

## Execution stars live (12 Dec 2026, PR #150 merged at `ae41acec`, 0036 on staging and production)
- **#157 merged into #150 (12 Dec 2026).** Execution ratings now show the actual R sample and mute results independently of rule adherence. No database change.
- **Migration 0036:** `trade_reviews.execution_stars` (smallint, null or 1–5) and `save_review` replaced with the same signature, reading an optional `executionStars` key (absent or null = not rated; anything but a whole number 1–5 refused in core's words, `EXECUTION_STARS_PROBLEM`). Grades saved before 0036 read as not rated. `reviews_rls.sql` covers 1, 5, 4.0, null, out of range, text and a list, and a re-grade with no stars clearing it; passes on PGlite.
- **Data path:** core `reviewPayload` / `reviewProblems` carry it; the grading draft keeps it (so it survives a reload and starts from the saved grade on a re-grade) and Save sends it; `StoredReview`, `LiveGrade`, `RatingView` and the analytics trade read it. Tables and day cards now show the stars (or "Not rated") with the laurel or ✕, as the approved lab does; the trade page's grade card shows them.
- **Filter:** `stars=` (Model → Execution stars: 5 … 1, Not rated = graded but unrated).
- **Report:** Reports → Rules vs results shows "Execution ratings vs results" once any graded, rule-following trade is rated (`lib/reports/execution-bias.ts`, shared with the lab; trades with no R count only in their row's trade count; discretionary left out, Q140).
- **Reviews:** db-security-auditor (no blocker or major; fixed: `4.0` cast through numeric, more edge cases) and rules-auditor (no blocker or major).
- **Migration 0036 verified on both projects.** The staging SQL matched Git (MD5 `eb868db1…`). With Ikram’s approval, the Supabase CLI applied only `0036_execution_stars.sql` to production before merge. Both projects have the same nullable smallint, 1–5 constraint, `save_review` body (MD5 `0b29bfa5…`) and grants. All 13 rollback suites passed on staging at 0039 and on production at 0036, including `reviews_rls.sql`.
- **Checks.** All eight GitHub checks passed on #150 after the sample count fix and handoff.

## Stop provenance (12 Dec 2026, PR #151 merged at `2dbf8dea`, production at 0037)
- **From the Codex trader review (W1, approved by Ikram 12 Dec 2026):** each trade's stop names where it came from.
- **Migration 0037.** `trades.stop_source` records a trader-confirmed stop (`typed`), a broker stop (`broker`, reserved for the cTrader API), an inferred stop (`inferred`) or no stop (`null`). An unchanged stop retains the stronger source. A historical hand edit could have changed only the target.
  - **#160 merged into #151 at `daec8118`.** Historical imported stops start unconfirmed. Trade-page confirmation checks the displayed revision, and import confirmation checks price and import membership. `confirm_trade_stops(p_stops, p_import)` changes no figures or revisions. A stale confirmation prompts a reload.
  - `set_trade_stop(p, rev)`: corrects an imported trade's stop. Risk and R from core `computeR` (net of every cost), planned R as grading computes it; SQL checks the side, R = net ÷ risk, the rev, an archived trade, account or session, and refuses a trade you typed (Edit covers those). Sets hand_edited, so later imports keep it and Undo stops for that import (as Q131).
  - **Saved grades never change:** `trade_reviews` is untouched; the trade page shows Q134 "changed since graded". Models and rule-cost figures keep R as graded for that trade.
- **Web:** the trade page's Stop row reads "Unconfirmed · from a closing row" (ochre ⚠, an (i) tip) with **Confirm stop** and **Correct** (`lib/trades/stop-actions.ts`), or "Confirmed by you" / "From the broker" on imported trades. A preview can confirm the typed price only if this import added a close to that position. The import preview labels file stops "From a closing row · unconfirmed". Lab: `/lab/app-shell/trade/17-nov`.
- **#160 checks.** Typecheck, lint, build, 2,060 unit tests and 36 browser tests passed. All eight PR checks passed.
- **Reviews:** db-security (no blocker; major fixed: a confirmed stop is kept on a re-import), rules (no blocker or major; confirm limited to usable stops on active accounts) and server-code (no high; action tests added, archived sessions refused, confirm limited to live trades). ui-reviewer not run (one row on the trade page).
- **Staging reconciliation (12 Dec 2026, approved by Ikram).** Staging remains at 0039 with the original 0037 history entry (`4603d575…`). `supabase/scripts/reconcile_0037_staging.sql` replaced the ID-only function without changing trades or migration history. The new body matches revised 0037 (`185ae6e3…`), with signed-in execution only and an empty search path. All 13 rollback suites passed, including the revised stop and FX checks.
- **Production 0037.** With Ikram’s approval, the Supabase CLI applied only revised `0037_stop_provenance.sql` before merge. All three function bodies match Git and staging. The grants match staging, the trigger is enabled and both constraints are validated. All 13 production rollback suites passed, including the revised stop confirmation tests.
- **Left (minor):** Undo of an import restores the stop but not its source (next `undo_import` replacement); SQL can't check that risk follows from the stop (Q112 list, as gross).

## Today banner, “up to” and “as of” (12 Dec 2026, #152 merged at `7db8e8fa`, no migration)
- **#163 merged into #152 at `ea91c420`.** The Today banner keeps the open P&L timestamp at zero or negative room and shows a stale warning from 30 minutes when the limit depends on that entry.
- **From the Codex trader review (W1, approved by Ikram 12 Dec 2026):** the Dashboard's Today banner carries the room's estimate and freshness, as the Today card already did.
- **"up to"** when the binding limit's floor trails a high that wasn't typed (P0-5's estimate). **"open P&L as of 10:42"** when the room rests on open P&L typed by hand (a firm limit measured from equity binds; never on your own daily stop, which is realised); from 30 minutes old it adds "N min old: update it on Today" with an ochre ⚠. The time is in your zone; the age uses the browser's clock after hydration.
- Code: `components/today/banner-room.tsx` (`openAsOf`, tested in `banner-room.test.ts`). Lab: `/lab/app-shell/today/open-pnl` shows a fresh and a 45-minute-old banner.

## Compare by account or group (12 Dec 2026, #153 merged at `75283d4e`, no migration)
- **From the Codex trader review (W4, Q196 reopened, approved by Ikram 12 Dec 2026).**
- **Live accounts:** Compare's live side reads every active live account by default, as before, or the account or group picked under **Live accounts** (`?accounts=`, the header's account picker, archived accounts behind "Show archived", so a passed challenge still counts). Never a backtest account; an unknown account type fails closed. The subtitle names what it read.
- **Copied trades:** a live trade is a copy when another account has a trade on the same model, pair and side opened at most 60 s before it (two trades on one account stay two decisions). **Copied trades count** offers Each execution (default, unchanged figures) or Once per decision (`?copies=once`, the first execution stands for the decision: its R and grade). It shows only when copies are found; the subtitle counts them. Pure code in `lib/backtest/live-scope.ts`, tested (one decision copied to three accounts, both views).
- **Confirmed by Ikram.** Keep the 60-second window, use the first execution for each decision and default to Each execution.
- **Not done:** instrument, session and date filters on the live side (W4's wider "comparable cohorts"); the lab twin has no account picker.

## Grading drafts on the server (12 Dec 2026; branch `claude/project-thread-0lnqij-drafts`, stacked on #153, PR #154; 0038 on staging, prod untouched)
- An unresolved conflict keeps the browser’s original revision across reloads. The other device’s revision is adopted only after a choice or when both drafts agree.
- **From the Codex trader review (W2, Q137 reopened, approved by Ikram 12 Dec 2026):** a grade started on one device can be finished on another.
- **Migration 0038:** `grading_drafts` (one per user and trade, the panel's draft as JSON ≤ 64 KB, select-only, RLS), `save_grading_draft(trade, body, rev)` (refuses a stale rev with "Changed elsewhere"; a live, not removed trade of yours) and `delete_grading_draft(trade, rev)` (only on the rev this device last synced, so another device's newer draft is kept). Revs come from one sequence, so a draft saved or discarded and started again never reuses a rev a stale device still holds. A saved grade (`save_review`) ends the draft by trigger. `reviews_rls.sql` covers it; passes on PGlite.
- **App:** the browser keeps its own copy (fast, offline) plus the server rev it last synced. On load it reconciles once (`lib/grading/server-drafts.ts` `reconcile`); each change is sent about 1.2 s later (`components/grading/use-draft-sync.ts`). When both devices changed the draft, the panel shows "This trade's draft changed on another device" with **Use the other device's** or **Keep this one**; nothing is overwritten before you choose. Discard drops it on the server too.
- **Reviews:** db-security (no blocker or major; fixed: rev-checked Discard, the trade held and live only, more checks) and server-code (fixed: no rev reuse, reconcile once per mount, a push landing after a save or Discard is removed, an unreadable stored draft never offered as finished, the size cap in bytes).
- **Accepted:** unsent edits on a device are dropped when the draft was saved or discarded on another (the saved grade wins); a failed Discard on the server can bring the draft back on the next load; no mocked-client action tests (Q112 list); the project-wide `service_role` TRUNCATE item now covers `grading_drafts`.
- **Deploy order:** 0038 must reach staging and prod before this code (the grading page reads the table).
- **0038 on staging (12 Dec 2026, Ikram's go-ahead; prod untouched):** only 0038 was pending. Applied through the Supabase connector (base64) with its history row (`0038 grading_drafts`); the stored statement matches the file (md5 `942467a9…`). `save_grading_draft` and `delete_grading_draft` are definer with `search_path=""`, signed-in execute only, anon none; the trigger function is executable by neither; `grading_drafts` has RLS and no write grants. The security advisor lists 51 user functions (the 49 before plus the two), `rls_auto_enable` and the leaked-password note. `reviews_rls.sql` on staging still to run (Ikram's CLI).

## Rule wording: clearer words or a different condition (12 Dec 2026; branch `claude/project-thread-0lnqij-wording`, stacked on #154; no migration)
- **From the Codex trader review (Q177 reopened, approved by Ikram 12 Dec 2026).** When you change the wording of a saved Check or Hard rule, the rules editor asks: **Same rule, clearer words** (saved on the same rule, so its history and backtest rule set carry on) or **A different condition** (a new rule takes its place with the same kind, scope, Mistakes tag and auto-check, and the old one is archived: its grades keep their history under its last wording, Q-D, and backtests start a new rule set because `rule_hash` covers rule ids). Cancel or Esc puts the old wording back. Info rules and a new rule's first words are saved without asking. One Undo reverses a replacement.
- Snapshots stay as saved (non-negotiable 3). No migration: the replacement is two existing ops (`rule.create`, `rule.archive`).
- Code: the store's `replaceRule` (`components/models-next/store.tsx`, one Undo entry for both ops), the question in `rules-editor.tsx`. Tests: `store.test.ts`, `e2e/lab-models.spec.ts`.

## Live FX on ECB rates (12 Dec 2026; branch `claude/project-thread-0lnqij-fx`, stacked on #155, PR #156; 0039 on staging, prod untouched)
- **From the Codex trader review (Q115 reopened, approved by Ikram 12 Dec 2026; ECB daily reference rates, his pick on a decision card).** A live trade on an instrument valued in another currency now gets an R: it converts at the ECB reference rate of the **last ECB day before the trade opened** (in Frankfurt), at most 7 days back, so a rate never looks ahead. The rate used is stored on the trade, so its figures and grade never move later.
- **Migration 0039:** `trades.fx` (`{from, rate, date, source: 'ecb'}`, live trades only, a table check). `trade_shape_ok` and `trade_write` replaced from 0034: `fx` is refused on a session trade, a missed trade or one with no pip value, from the account's own currency, from any currency but the instrument's pip value currency, or dated on or after the opening day. A save that sends no rate keeps the stored one only while it still fits (same account and pip currency), else drops it. `trades_rls.sql` covers it; passes on PGlite.
- **Core:** `fx/ecb.ts` (`parseEcbXml`, `ecbCross` through EUR, `ecbRateFor`, `ecbCovers`); `tradePayload` and `importPayload` carry `fx`.
- **Web:** `lib/fx/ecb.ts` reads the ECB's 90-day file (the full history for older trades), cached for hours with `"use cache"`; a failed read is never cached. Add trade previews on the latest rate and the server saves on the trade's own; with the ECB unreachable, Save says so and writes nothing. An import reads the rates once per file and waits (refuses) during an outage, so a merge never wipes an R; a currency the ECB doesn't publish still imports with no R. Grading and the trade page use the stored rate; the trade page shows "Converted at 1 USD = 0.79 GBP · ECB reference rate, <day>".
- **Reviews:** db-security (no blocker; fixed: a stale rate dropped, refusals on missed, no-pip-value and same-day rates, more checks) and server-code (no high; fixed: an outage can't change a stored R on import, the cache never keeps a failure).
- **Applied, to confirm (Ikram):** the rate is the last ECB day before the open; at most 7 days back; with the ECB unreachable Add trade and Import wait rather than save with no R.
- **Left (minor):** the Add trade preview uses the latest rate, so its R can differ slightly from the saved R; an edit fetches the rate again (an outage blocks even a note-only edit); `undo_import` doesn't restore `fx` (harmless: a merge never changes the open day; with `stop_source` at its next replacement); trades saved before 0039 keep no R until re-saved or re-imported.
- **Deploy order:** 0039 must reach staging and prod before this code (it sends `fx`).
- **0039 on staging (12 Dec 2026, Ikram's go-ahead; prod untouched):** only 0039 was pending. Applied through the Supabase connector (base64) with its history row (`0039 live_fx`); the stored statement matches the file (md5 `bf8ab2ac…`). `trades.fx` exists; `trade_fx_ok` and `trade_write` are executable by neither anon nor signed-in users (`trade_write` stays invoker, `search_path=""`); no trade has a rate yet. The security advisor is unchanged (51 user functions, `rls_auto_enable`, the leaked-password note). `trades_rls.sql` on staging still to run (Ikram's CLI).

## Next actions, in order
00. **Codex trader review (12 Dec).** Execution stars and stop provenance merged. Next, check #152’s timestamp and stale open P&L warning when the daily limit is reached. Then continue with Compare, drafts, wording and live FX. Production migrations 0038 and 0039 each need separate approval.
0. **Weekly review is live** (0035 on prod, 10 Dec); run `weekly_rls.sql` on staging and prod.
1. **V1.2 and its P2 polish are live** (8 Dec). Q191 and Q192 are built (PR to follow: Esc clears the row with Restore, Shift+Enter saves to grade later; Remove on a session's trades). Q190, Q199 and Q200 are live (9 Dec, PR #116, 0034 on prod; its three SQL checks on prod still to run). Still open: whether Duplicate model copies auto-checks. Next: the TradingView import (needs a real export's header row).
2. **Calendar setup (Ikram):** on prod and staging, set `calendar_writer`'s password and login (phase-4.md "calendar_writer login"); add `CRON_SECRET`, `CALENDAR_DB_URL` and `CALENDAR_CONTACT_EMAIL` in Vercel (Production, and Preview for staging); run the job once and check each source's report (BLS especially). Then check the role's timeouts through the pooler.
3. Ikram's look at Today and Progress on the live app.
4. Answer **Q131, Q132, Q149, Q150**.
5. Confirm the 4E-ii limits: 20 screenshots per trade, day or note; 900 MB per user; images only; Undo import refused for a trade with screenshots.
6. Look at the live Dashboard and Reports with your trades.
7. Answer Q188 and Q189. Q190, Q199 and Q200 are live. Share the FX Replay export's header row when you can (Q179).

## Open questions (ask Ikram when they matter)

| # | Question | Needed by |
|---|---|---|
| 4 | *(closed 26 Nov: USD/CAD keeps 0.0001 in the London/NY FX template, Ikram)* Pip size 0.0001 for USD/CAD is market convention, not in the trading docs. Add a line to risk_management §1? | — |
| 6 | *(closed 26 Nov: yes, widened, Ikram)* Excursion check: the doc rule passes a losing long whose MFE is below entry. Extend to "MFE ≥ max(entry, exit), MAE ≤ min(entry, exit)"? | Phase 4 |
| 7 | *(closed 30 Nov: breakevens left out of profit factor, 3.54, Ikram)* Profit factor in fixtures.md is 3.54 with the three breakeven trades left out; counting them in gross loss gives 3.41. Confirm BE trades are excluded from PF. | Phase 5 |
| 9 | *(closed 29 Nov: the fixture month gets its Health values in 5B, on the decided formula, Ikram)* Fixtures lack Health score values (prices, costs, balance and exit times were added on 17 Nov). | Phase 5 |
| 12 | *(closed 29 Nov: drawdown and consistency clamped to 0–100; PF and avg W/L linear from 0 at 1.0 to 50 at 1.8, Ikram)* Health score edge cases: PF bands jump from 50 to 20 below 1.8; recovery band jumps 69 → 70; drawdown % can exceed 100; consistency is unbounded. | Phase 5 spec |
| 22 | TradeZella shows amounts in British Pound (a display-currency selector) while the FTMO account is USD. Three sentences in design-direction §2.11 and §3 that describe TradeZella's screens now say $; reword as "shown in £ by TradeZella"? | Any time |
| 23 | Two files in `design/reference/tradezella/raw/` are not TradeZella (`0936b111`, a terminal window showing an email address; `24033b9d`, a Firebase console). Delete them? | Any time |
| 30 | *(closed 29 Nov: keep both, labelled; period figures on the base balance, Net ROI on the balance before the trade, Ikram)* The % view mode is net ÷ starting balance (Dashboard). The Trade page's Net ROI row is net ÷ balance before the trade, labelled so. One base for both, or keep both labelled? | Phase 5 |
| 37 | *(closed 28 Nov: information only, no session blocked, Ikram)* A CPI, NFP or FOMC release **before London opens**: does it block London, or nothing? The lab shows it as "not covered by the news rules" (moonlight, no ban). | Phase 4 |
| 38 | *(closed 28 Nov: the flag fires at the cancel time, Ikram)* Q35 confirm: cancel limits at the blocked session's start when that is earlier than release −15, and flag open positions "close before high impact". When does the flag fire: at the session start or at release −15? | Phase 4 |
| 39 | *(closed 28 Nov: euro-area figures only, Ikram)* Q33: does "euro-area CPI and jobs" include member-state releases (German, French, Spanish, Italian CPI and jobs), or only the euro-area figures? Today member-state CPI shows as a warning. | Phase 4 |
| 40 | *(closed 28 Nov: yes, audit_rubric v3.7 §3, Ikram)* Memo (audit_rubric §3): add a warnings slot to the News line, and change "no entries before X" to "no entries X–Y" to fit the ±15 min window? | Phase 4 |
| 41 | *(template doc question since 25 Nov: the docs are template sources only)* risk_management §4 was rewritten from your answers (wording by Claude Code): approve the wording, and is it now v4.1 (with the Q3 wording in §3)? | Any time |
| 42 | *(closed 28 Nov: confirmed, not CPI, Ikram)* The Cleveland Fed median CPI is treated as **not** CPI (it is its own release). Confirm. | Phase 4 |
| 43 | *(closed 30 Nov: Mistakes tags are only saved by grading, so mistake rows are graded trades by construction; clean = Q154)* Mistake cost baseline: trades with no mistake, **reviewed only** (applied; 19 Nov is unreviewed). Confirm, and should the mistake rows also be reviewed only? | Phase 5 |
| 45 | *(closed 30 Nov: yes, scratch = breakeven, Ikram)* Is "scratch" (Overview average hold) the same as breakeven (±0.1R)? Applied as yes. | Phase 5 |
| 77 | *(closed 30 Nov: "Same as clean trades (n = X). Execution is graded separately from outcome.", Ikram)* A mistake that exactly ties the clean average shows a neutral 0.00R with no note. What should it say? | Phase 5 |
| 81 | *(closed 26 Nov: payouts lower the balance, a reset restarts it at initial, fees never change it, Ikram)* Fees, resets and payouts are recorded but don't change balances or limits yet. Does a payout or a reset change the balance that limits use? | Phase 4 |
| 86 | *(closed 26 Nov: yes, a payout lowers the peak by the same amount, Ikram)* Do payouts and resets adjust the equity peak? A $6,000 payout on $108,000 would otherwise read as a −5.56% drawdown and cut risk. | Phase 4 |
| 87 | *(closed 27 Nov: realised equity in Phase 4, no prices; revisit with price data, Ikram)* Is the −5% drawdown rule measured on realised equity or floating equity? The function accepts either; an open-trade dip could cut risk under one and not the other. | Phase 4 |
| 88 | *(closed 28 Nov: accepted as written, no buffer, Ikram)* Past −10%, Q82 leaves no buffer at −5%: equity moving a few dollars around that line flips risk between 1% and 0.5%. Accept it, or add a buffer? Nothing acts on this until trades exist. | Phase 4 |
| 101 | *(closed 25 Nov: discretionary is a trade flag that may name the model it partly follows; verdict "Discretionary"; see the 3R spec)* How is a discretion trade graded? | — |
| 113 | *(closed 26 Nov: yes, a discretionary trade still misses Playbook match, whether or not it names a model)* Does a discretionary trade that names a model still miss Playbook match? | — |
| 114 | *(closed 26 Nov: northern pairs only. Anchoring is refused when either zone keeps summer time in January; those users write their times in their own zone.)* Sessions anchored to another zone take their "normal" gap from mid-January. That fits UK and New York; for a southern-hemisphere zone (Sydney anchored to New York) the times typed would be true only part of the year. Limit anchoring to northern-hemisphere pairs, or let users say which season their times are written in? | 3R-ii-a-2 |
| 115 | *(reopened 12 Dec by the Codex review, Ikram; see "Codex trader review approved") *(closed 26 Nov: a pip value names its currency, USD in the template; a trade on an account in another currency gets no R and a flag, Ikram)* Instruments are per user, but a pip value is in an account's currency. With accounts in different currencies (Q93), should pip values be set per account currency? (Buffers don't use pip values, so 3R-ii-b doesn't need it.) | Phase 4 |
| 116 | *(closed 28 Nov: confirmed, Ikram)* The cancel-pending-limits lead time also applies to "no entries near the release" windows (Retail Sales, Core PCE), as risk_management §4 says "the release". Confirm (relates to Q38). | Phase 4 |
| 117 | A type you add is always custom, so it can't be a prop type (no Promote; the prop blueprints can't pick it). Should Add type ask for the kind of account? | 3R-ii-b-3 staging test |
| 118 | Promote copies the old account's base balance. If a funded stage starts again at its nominal size, should the next stage take the initial balance instead? | 3R-ii-b-3 staging test |
| 119 | Promoting a Funded account keeps all its rules and names it "… · Next". Intended, or should Promote stop at Funded? | 3R-ii-b-3 staging test |
| 120 | *(closed 26 Nov: never blocks Save; a warning, and the verdict is Rule break, Discretionary kept on discretionary trades; the linked Mistakes tag is added)* Should a risk above the cap block Save? | — |
| 121 | *(closed 26 Nov: yes, `riskPct` and `r` in the snapshot beside `riskCapPct`)* Keep the trade's risk % and R in the snapshot? | — |
| 122 | *(closed 27 Nov: a signed Swap column, Ikram)* Add trade has Commission and Fee but no Swap, as TradeZella's form. An overnight trade typed by hand leaves out its swap unless it is typed as a fee, and a swap credit can't be entered. Add a signed Swap column, or keep overnight trades import-only? | 4B-iii |
| 123 | *(closed 27 Nov: accept joins-later; holding waits for the cTrader API, Ikram)* A history export lists closed deals only, so a position still partly open comes in with its closed lots, and its later closes join it on the next import. The 19 Nov decision was to hold such a position until fully closed, which needs cTrader's open-positions list. Accept the merge-later behaviour, add an optional "open positions" upload to Import, or wait for the cTrader API (V2)? | 4B-ii staging test |
| 124 | *(closed 9 Dec: the base balance, as built, Ikram)* Q81 says a reset returns to the **initial** balance; the ledger starts from the **base** balance (Q94/Q96), which a scaling plan can raise. Which one? | 4B-iii-a staging test |
| 125 | *(closed 29 Nov: left out of the Dashboard and Reports, as Q145, Ikram)* A Backtest account in the selection counts on the Dashboard like a live one. Leave backtest accounts out of the Dashboard now, or wait for Phase 6? | 4B-iii-a staging test |
| 126 | *(closed 9 Dec: the day a trade opened, as FTMO, Ikram)* Trading days are counted on the firm day a trade **closed**; FTMO counts days a trade was opened. Which for the minimum-days rule? | 4B-iii-a staging test |
| 127 | *(closed 9 Dec: both as built, Ikram)* On one date a payout counts before a reset (applied). Confirm; and with accounts on different breakeven bands, a day's result uses ±0.1R (applied). Confirm. | 4B-iii-a staging test |
| 128 | *(closed 27 Nov: block Save, Ikram)* A typed MAE/MFE that breaks Q6: **block Save** (built, recommended: the check is certain, and a saved flag would withhold the A+ laurel, Q80), or save it with the Data quality flag? | 4B-iii-b Checkpoint A |
| 129 | *(closed 27 Nov: every fill, Ikram)* Check MAE/MFE against **every fill** (built, recommended: an average exit may never have traded), or against the average exit? | 4B-iii-b Checkpoint A |
| 130 | *(closed 27 Nov: keep both, Ikram)* Running P&L starts at minus the **full** commission (money spent), while the realised drawdown path takes half at entry and half at the exits (Q47). Keep both, or start running P&L at half? | 4B-iii-b Checkpoint A |
| 131 | Typing MAE/MFE on a trade from the newest import ends Undo for that import, as a typed stop already does (the form now says so before Save). Keep that, or let Undo go ahead and delete the typed values with the trade (with a warning in Undo's confirm)? | 4B-iii-b staging test |
| 132 | A trade with no usable stop (No stop flag) can't be given its stop on the trade page; the stop is typed at import or on Add trade only. Add a "Set initial stop" edit to the trade page now, or with grading in 4C? | 4B-iii-b staging test |
| 139 | *(closed 27 Nov: pooled, Ikram)* Discipline is **pooled** (sections passed ÷ sections decided over graded trades). It equals the mean of the section pass rates when every section is decided (fixture month 91), but differs with sections that apply to winners or losers only, and weights models by their section count in a mixed week. Keep pooled, or the mean of per-section rates (and per model, or across all sections)? | 4C-ii staging test |
| 140 | *(closed 27 Nov: kept apart; a toggle later, Ikram)* Discretionary trades graded against a model are left out of its figures and of Discipline (Q101 "shown apart"). Keep, and add a toggle later? | 4C-ii staging test |
| 141 | *(closed 27 Nov: withhold A+ when unchecked, Ikram)* A+ is given when the risk couldn't be checked (no Risk per trade, or the balance unknown). design-direction §6 says A+ needs the risk checked and within the cap. Withhold A+ when unchecked? | 4C-ii staging test |
| 142 | *(closed 27 Nov: not recorded before your journal start, Ikram)* Past trading days with no journal entry score Journal by as **missed** (a trade with no plan). Should days before your first journal entry (or before 0022 went live) read "not recorded" instead? | 4D-i staging test |
| 143 | *(closed 27 Nov: re-scores; grades stay locked, Ikram)* Results are worked out on read, so changing the Journal by time, turning a rule off, or changing your risk cap or daily stop re-scores the last 13 weeks. Accept, or keep each day's rule settings? | 4D-i staging test |
| 144 | *(closed 27 Nov: doesn't end it, Ikram)* A weekend rule break doesn't end the perfect-day streak (Mon–Fri), but lowers the period score. Intended? | 4D-i staging test |
| 145 | *(closed 27 Nov: backtest accounts left out, Ikram)* Backtest accounts' trades are live, so they count in Today and Progress (relates to Q125). Leave backtest accounts out now? Archived accounts are left out (applied). | 4D-i staging test |
| 146 | *(closed 27 Nov: final close for Phase 4, Ikram)* Max loss per day books each trade's whole net at its final close (a partial close counts then); feature-parity's daily dip uses each fill. Accept for Phase 4, or build the fill-level path now? | 4D-i staging test |
| 147 | *(closed 27 Nov: refused, Ikram)* A plan can't be saved for tomorrow the evening before (a future day is refused). Intended, or allow tomorrow's plan to count as on time? | 4D-i staging test |
| 148 | *(closed 27 Nov: only today, Ikram)* Reopening a closed day is allowed for today only; a past day keeps its results. Confirm. | 4D-i staging test |
| 149 | Fed **staff** testimony (e.g. a division director) shows as a "Fed speech" warning, since the Fed Board calendar lists it under testimony. Keep it, or warn only for the Chair, Vice Chairs and Governors? | 4D-ii staging test |
| 150 | With no cancel lead set (Settings → News), "close open positions" falls back to the release time, not the blocked session's start. Should it be the session start? (Your template has 15 minutes, so you aren't affected.) | Before outside users |
| 151 | *(closed 28 Nov: "Tags:", Ikram)* The full-review template (audit_rubric §2, verbatim) has a heading "TradeZella Tags:". CLAUDE.md says never ship TradeZella copy. Change the offered copy to "Tags:" (no longer verbatim), or keep it as your own text? | 4E-i staging test |
| 152 | *(closed 28 Nov: the Today/Progress accounts, Ikram)* The Notebook's day strip follows the header's account selector, so a day shows different figures by selection and can include backtest accounts (Q145 leaves them out of Today and Progress). Use the Today/Progress set instead (active, not backtest, all accounts)? | 4E-i staging test |
| 153 | *(closed 29 Nov: 0 when net ≤ 0, fewer than two profitable days, or best day ≥ net; profits in money, Ikram)* Consistency (Health score) is defined as "0 if the average profit is below 0, else σ ÷ total profit". Read literally, a losing period scores 100 on that axis. Keep it as written, or score the axis 0 when the average day is negative (rules-auditor recommends 0)? And should "profits" be each trading day's net money (applied; it can't add accounts in different currencies, Q93) or net R? | 5B |
| 154 | *(closed 29 Nov: included, and clean also means no rule break; the Discretionary filter applies, Ikram)* Mistake cost's clean baseline is graded trades with no mistake. Should discretionary graded trades be left out of it, as they are from Discipline (Q140)? (Applied: included.) | 5C |
| 155 | *(closed 30 Nov: the net since the reset, kept as built, Ikram)* After a reset inside the period, the recovery factor now uses the net since the reset, to match its drawdown (applied on Reports and in Health). Keep that, or the period's whole net? | 5C-i Checkpoint A |
| 156 | *(closed 30 Nov: every dip counts, kept as built, Ikram)* Fill by fill, a dip made only of an entry's commission counts as a drawdown episode (Start → 2 Nov, −0.035%), so the average drawdown reads −0.86% (close-only −1.04%). Keep every dip, or count an episode only once an exit has closed in it? | 5C-i Checkpoint A |
| 157 | A rule's follow rate counts graded trades with an R only (as rule cost does). A graded trade can't lack R today, so it changes nothing yet. Count every graded trade for the follow rate? | Any time |
| 158 | With several accounts in one currency selected, the Reports daily drawdown is the combined balance's day. Should it be the worst single account's day, as Progress "Max loss per day" reads it? | 5C-ii staging test |
| 159 | The Model tag report counts a discretionary trade under the model it names; Models and rules leaves it out (Q140). Leave it out of the tag report too, or show it in its own row? | 5C-ii staging test |
| 160 | The live menu lists Model, your categories, Execution window, Session, then Mistakes (the lab followed TradeZella's order, Execution window after Setups). Keep this order? | 5C-ii staging test |
| 161 | Risk's "days past your daily stop" uses each day's worst realised dip fill by fill; Progress "Max loss per day" books each trade's net at its final close (Q146). One day can pass one and fail the other. Should they share one definition? | 5D-i Checkpoint A |
| 162 | The spec lists "position size, volume" for Risk; only lots bands are built. Is volume the same as position size? | 5D-i Checkpoint A |
| 163 | Mood, sleep and confidence are the day's: should a trade take them from the day it opened or the day it closed (relates to Q126)? | 5D-ii |
| 164 | The headline row ranks buckets even when all are under 10 trades (greyed, marked Low sample). Keep it, or hide the row until a bucket has 10 trades? | 5D-i Checkpoint A |
| 165 | A weekly recap covers Monday–Friday closes, so a trade closed at the weekend shows only in the monthly recap. Keep that, or count a weekend close in the week before? | 5D-ii staging test |
| 166 | Risk's "Above your risk cap" counts discretionary trades above their 0.5% cap, though their verdict stays "Discretionary" (Q120). Show them apart, as Q140 does elsewhere? | 5D-ii staging test |
| 167 | *(closed 1 Dec: kept as built, no insight, Ikram)* A day whose result swung (changed sign twice or more) and ended within ±0.1R gets no insight (neither "ended down" nor "ended up"). Keep that, or add "Result swung, ended flat"? | 5E-i Checkpoint A |
| 168 | *(closed 1 Dec: kept as built, combined accounts, balance before the first entry, Ikram)* "Near your daily stop" adds every selected account's trades on the day against one start balance (applied). Combined accounts, or the worst single account (ties to Q158)? And is the start the balance before the day's first entry (applied; for an overnight trade that is yesterday's balance) or the start of the day in your zone? | 5E-ii |
| 171 | *(closed 1 Dec: kept as built, the selected accounts, Ikram)* "Your average" and the previous trade read only the accounts selected in the header, so a trade's insights change when you pick other accounts. Keep that, or read every non-backtest account, as Today and Progress do (Q145, Q152)? | 5E-ii |
| 172 | *(closed 1 Dec: kept as built, Progress, Ikram)* Perfect day comes from Progress: all active non-backtest accounts, the last 13 weeks (older days are undecided), and trades on the day they **opened**, while insights use the day they **closed** (Q126). Should it follow the header's selection and the close day? | 5E-ii |
| 169 | *(closed 1 Dec: keep both, Ikram)* "Second loss soon after a loss" (on the trade) and "Larger trade soon after a loss" (on the day) can both fire on one trade. Keep both, or drop the first when the second fires? | 5E-i Checkpoint A |
| 170 | *(closed 1 Dec: approved as built, Ikram)* The insight labels are our own plain words, not TradeZella's (e.g. "Sized up after a win" for Overconfidence, "Several losses close together" for Tilt session). Approve them, or rename any? | 5E-i Checkpoint A |
| 173 | *(closed 1 Dec: kept as built, left out too, Ikram)* What-If "leave out a model": a discretionary trade that names that model is left out too (applied). Or should it go only with the Discretionary switch (Q140, "shown apart")? | 5F-i Checkpoint A |
| 174 | *(closed 1 Dec: kept as built, Ikram)* Custom stats "right after a rule break": yesterday's last trade counts for today's first (applied, across days). Keep that? And should a discretionary trade that missed a hard rule count as a rule break (today it doesn't, its verdict is Discretionary)? | 5F-i Checkpoint A |
| 175 | *(closed 1 Dec: kept as built, per account, Ikram)* "Trade N of the day" and "later the same day as a loss" are per account (applied). Or across all your accounts (your day as a trader)? | 5F-i Checkpoint A |
| 176 | *(closed 1 Dec: kept as built, at least N, Ikram)* "After N losses" means at least N in a row (applied), so "after 1 loss" includes trades after 3 losses. Keep, or exactly N? | 5F-i Checkpoint A |
| 177 | *(reopened 12 Dec by the Codex review, Ikram; see "Codex trader review approved") *(closed 1 Dec: no, Ikram)* Does rewording a rule's text start a new backtest cohort? `rule_hash` covers ids, kinds, applies-to, groups and pass mark only, scored rules only (Q184) | — |
| 178 | *(closed 1 Dec: R per trade, Ikram)* Compare's friction unit: R per trade, or pips? | — |
| 179 | FX Replay import: share its export's header row (no real rows), so its parser can be written. Until then only cTrader imports into a session | 6B |
| 180 | *(closed 1 Dec: the matching `rule_hash`, switchable to all live trades on the model, Ikram)* Compare's default live side? | — |
| 181 | *(closed 1 Dec: yes; older backtest trades under "No session", Ikram)* Must a new backtest trade belong to a session? Enforced on every save path (guardrail 5, approved 2 Dec) | — |
| 182 | *(closed 1 Dec: no; challenge cards and buffers hidden, Ikram)* Do firm rules apply to backtest accounts? | — |
| 183 | *(closed 2 Dec: yes, Ikram)* Grading a backtest trade: check the risk cap on the balance it was sized on (the ledger, else the notional 10,000), and skip the −5% drawdown cut on backtest accounts? | 6A Checkpoint A |
| 184 | *(closed 2 Dec: no, Info rules and Mistakes tags are left out of `rule_hash`, Ikram)* An Info rule never counts toward a grade, but adding, removing or changing one starts a new cohort (the spec's earlier wording). Leave Info rules out of `rule_hash`? And should changing a rule's Mistakes tag start one (today it doesn't)? | 6A Checkpoint A |
| 185 | *(closed 2 Dec: save with a warning, Ikram)* When even 0.01 lot is above the session's risk % (a very wide stop), or the 1.00-lot fallback (no risk %) is above your cap: block Save, or save with a warning and grade it a Rule break (built: saved, marked "minimum" / "fixed")? | 6A Checkpoint A |
| 186 | *(closed 2 Dec: shown apart, a "Discretionary" bucket on `/backtest`; out of model stats, cohorts and Compare, Ikram)* Discretionary backtest trades are left out of cohorts, curves and drift by the caller (Q140). Leave them out, or show them apart? | 6C |
| 187 | *(closed 2 Dec: no cap; a non-blocking warning, Ikram)* A session's risk % above your Risk per trade makes every trade in it a Rule break. Cap a session's risk % at your Risk per trade when it is saved (0027)? | 6B |
| 188 | 0027 refuses changing the type of an account **with trades** between live and backtest, either way (the spec only asked for "away from backtest on an account with sessions"), so backtest trades never turn live and live trades never turn backtest. Keep it? | 6B-i staging test |
| 189 | A cTrader position is matched by account and Position ID, so importing a file whose position is already in another session is refused. Do cTrader backtest exports restart Position IDs? (Check one real export; if so, match per session.) | 6B-ii |
| 190 | *(closed 9 Dec: each session on its own running balance, the balance used stored on the trade; built in 0034, Ikram)* A backtest trade is sized on its account's ledger in market time (every session's trades there, payouts and resets), recomputed when graded; an earlier trade added between saving and grading changes it (Q183). Size each session on its own running balance, and store the balance used on the trade (a migration)? | 6B-ii staging test |
| 191 | *(closed 8 Dec: Shift+Enter saves to grade later; Esc clears the row, with Restore, Ikram)* Esc saves the workbench row to grade later (the spec), while Esc cancels elsewhere in the app. Keep it, or Shift+Enter to save for later and Esc to clear the row? | 6B-ii staging test |
| 192 | *(closed 8 Dec: each session trade has Remove, with a confirm and Restore; a removed trade leaves every figure and the later trades are numbered again, Ikram)* A session trade saved with Enter (or graded) can't be removed: Undo covers only the last Esc save while ungraded, and no screen archives a trade yet. Add Remove to the session's trade list, now or in 6C? | 6B-ii staging test |
| 193 | *(closed 4 Dec: the active rule set, the present rules' `rule_hash`, with older sets linked, Ikram)* The `/backtest` hero is the rule set of the model's **newest grade** ("latest rules graded"). After a model edit with nothing graded on the new rules, it is still that older set. Keep it (labelled), or hash the model's present rules and say "No trades graded on your present rules yet" until one is? | 6C-i Checkpoint A |
| 194 | *(closed 4 Dec: pooled by default, with a rule-set filter when there is more than one, Ikram)* A session graded across a model edit pools its rule sets on its Stats tab, and says "graded on N rule sets" (each set has its own Stats). Keep pooled, or split the session's Stats by rule set? | 6C-i Checkpoint A |
| 195 | *(closed 3 Dec: New session creates the backtest account when you have none, Ikram)* Why must you add a backtest account before backtesting? | — |
| 196 | *(reopened 12 Dec by the Codex review, Ikram; see "Codex trader review approved") *(closed 4 Dec: every active live account, whatever the header selects; the count named on the page, Ikram)* Compare's live side reads every non-backtest account, archived ones too, and ignores the header's account selection (a finished challenge is still evidence for a model). Keep, or follow the header selection like the Dashboard and Reports? | 6C-ii-b staging test |
| 197 | *(closed 4 Dec: left out entirely, no own line, Ikram)* Discretionary live trades are left out of Compare and its drift (Q140, Q186). Give them their own line on Compare, as `/backtest` has? | 6C-ii-b staging test |
| 198 | *(closed 4 Dec: the studied-on day; replayed trades before it never warn, Ikram)* The account New session makes (Q195) starts on the session's studied-on day (no time zone needed; the ledger doesn't read a start date). Keep, or the day you save? | 6C-ii-b staging test |
| 199 | *(closed 9 Dec: yes, the session's rates, as a typed trade; built in 0034, Ikram)* Should a cTrader import into a session use the session's currency rates? Today an import keeps Q115: a trade on an instrument valued in another currency imports with no R, and grading then asks for a stop. Yet 0030 also locks the rates once a session has imports. | V1.2 PR 2 staging test |
| 200 | *(closed 9 Dec: yes, both lock once the session has trades or imports; built in 0034, Ikram)* Should a session's risk % and cost per unit lock once it has trades, as its currency rates now do? | V1.2 PR 2 staging test |
| 112 | Going commercial (see also the "before outside users" items under 4B, 4C, 4E-i and 4E-ii): Vercel Hobby forbids commercial use and Supabase Free pauses when idle; sign-in is Google + allowlist. When to move to Vercel Pro, a paid Supabase plan and open sign-up (email too?), and when billing comes in? | Before the first outside user |

## Model use
Claude Fable 5.2 is included in Pro until 07:59 UK, Tuesday 17 Nov (up to 50% of the weekly limit, one free reset under Settings → Usage). Use it for: the plan-mode review of these docs, the design system (1B), and the Dashboard and Trade page lab screens. Switch with `/model`. Use Opus/Sonnet for scaffolding and routine work.
