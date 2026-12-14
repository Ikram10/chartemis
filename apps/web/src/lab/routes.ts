import type { Route } from "next";

/** Every lab screen. The index page and the screenshot script (`pnpm screens`) read this list. */
/** `width`: a capture viewport other than 1440 (the ultrawide checks, and 375px for the mobile floor, V1.1 P0-8). */
export const LAB_ROUTES: readonly { path: Route; title: string; description: string; width?: number }[] = [
  {
    path: "/lab/system",
    title: "Design system",
    description: "Tokens, type, primitives and components in both themes.",
  },
  {
    path: "/lab/dashboard",
    title: "Dashboard",
    description: "App shell and the Dashboard with the fixture month; the view-mode switch drives every amount.",
  },
  {
    path: "/lab/dashboard?scores=health" as Route,
    title: "Dashboard, Health tab",
    description: "The Scores card on its Health tab: the computed Health score with each axis's value and score (5B).",
  },
  {
    path: "/lab/dashboard?scores=rules-vs-results" as Route,
    title: "Dashboard, Rules vs results tab",
    description: "The Scores card on its Rules vs results tab: true 2×2 matrix with expectancy gap headline (12 Dec 2026).",
  },
  {
    path: "/lab/dashboard?wide=2560" as Route,
    title: "Dashboard at 2560px",
    description: "The ultrawide layout: four columns from 2200px (5B-ii).",
    width: 2560,
  },
  {
    path: "/lab/dashboard?filters=open" as Route,
    title: "Dashboard, Filters open",
    description: "The Filters panel open over the Dashboard.",
  },
  {
    path: "/lab/collapsed",
    title: "Collapsed sidebar",
    description: "The shell with the sidebar collapsed to its icon rail.",
  },
  {
    path: "/lab/trade/19-nov",
    title: "Trade page, unreviewed",
    description: "19 Nov: Stats tab, chart placeholder with screenshots, notes.",
  },
  {
    path: "/lab/trade/16-nov?tab=strategy" as Route,
    title: "Trade page, reviewed with an automatic fail",
    description: "16 Nov: rubric 4/5 with the star II reason, no DXY confirmation, rule break; the review in Notes.",
  },
  {
    path: "/lab/trade/5-nov?tab=strategy" as Route,
    title: "Trade page, Traditional SMC strategy",
    description: "5 Nov: 5/5 within the rules, A+; Traditional SMC's two hard rules, both met.",
  },
  {
    path: "/lab/trade/16-nov?tab=executions&pane=notes" as Route,
    title: "Trade page, executions and review note",
    description: "16 Nov: the fills, and the structured review in the shape of the review note.",
  },
  {
    path: "/lab/trade/12-oct",
    title: "Trade page, data-integrity flags",
    description: "12 Oct: stop equals entry (No stop, no R), MFE below the exit, note levels that differ from the trade.",
  },
  {
    path: "/lab/trade/19-nov/excursion" as Route,
    title: "Trade page, MAE / MFE entry",
    description: "19 Nov: MAE and MFE typed by hand (no price data in Phase 4), checked against every fill; Save on.",
  },
  {
    path: "/lab/trade/19-nov/excursion/flag" as Route,
    title: "Trade page, MAE / MFE that breaks Q6",
    description: "19 Nov: MFE above the exit and MAE below the entry on a short; each problem names its fill and Save stays off.",
  },
  {
    path: "/lab/app-shell/trade/19-nov" as Route,
    title: "Real trade page",
    description: "The signed-in trade page (4B-iii-b) on 19 Nov: Stats with MAE / MFE entry, Executions, Running P&L. Grading, notes and attachments come later.",
  },
  {
    path: "/lab/app-shell/trade/19-nov-contracts" as Route,
    title: "Real trade page, in a future's words",
    description: "V1.2 P0-2: the 19 Nov trade labelled as a future (sample): Contracts traded, Gross ticks, Tick value, the executions' size column.",
  },
  {
    path: "/lab/app-shell/trade/16-nov/strategy" as Route,
    title: "Real trade page, Strategy, 16 Nov",
    description: "The stored grade from its snapshot: 4/5, a missed hard rule (rule break), each section's rules with reasons, the hard rules and tags (4C-ii).",
  },
  {
    path: "/lab/app-shell/trade/12-nov/strategy" as Route,
    title: "Real trade page, Strategy, 12 Nov",
    description: "An A+ grade read from its snapshot, with Grade again (4C-ii).",
  },
  {
    path: "/lab/app-shell/trade/13-nov/strategy" as Route,
    title: "Real trade page, Strategy, 13 Nov",
    description: "A grade made before new closes joined the trade: the Q134 warning above the stars (4C-ii).",
  },
  {
    path: "/lab/app-shell/trade/19-nov/strategy" as Route,
    title: "Real trade page, Strategy, 19 Nov",
    description: "Not graded yet: one next step, Grade (4C-ii).",
  },
  {
    path: "/lab/app-shell/trade/17-nov" as Route,
    title: "App shell: trade page with insights",
    description: "The real trade page on 17 Nov with the header's Insights button from the live path (5E-ii).",
  },
  {
    path: "/lab/app-shell/trade/12-oct" as Route,
    title: "Real trade page, no R",
    description: "12 Oct on the real trade page: stop at entry (No stop, money shown), a stored MAE / MFE that breaks Q6.",
  },
  {
    path: "/lab/trade/19-nov?pane=running-pnl" as Route,
    title: "Trade page, Running P&L",
    description: "19 Nov: running P&L from the fills only, until price data.",
  },
  {
    path: "/lab/app-shell/trade/16-nov/notes" as Route,
    title: "Real trade page, Notes",
    description: "4E-i: the trade's note beside Running P&L in the right pane, with Stats still in view; 16 Nov's sample note.",
  },
  {
    path: "/lab/app-shell/trade/16-nov/attachments" as Route,
    title: "Real trade page, Attachments",
    description: "4E-ii: 16 Nov's screenshots (two samples) with drop, paste and Choose files; each opens larger; Delete asks first. Nothing is uploaded in the lab.",
  },
  {
    path: "/lab/app-shell/notebook/trade" as Route,
    title: "Real Notebook, trade note",
    description: "4E-i: folders, the note list and 16 Nov's trade note (sample text) under its figures and rating; Trade Notes lists every trade.",
  },
  {
    path: "/lab/app-shell/notebook/trade-empty" as Route,
    title: "Real Notebook, trade note not written",
    description: "19 Nov with no note yet and no default template: Use a template, saved on the first keystroke.",
  },
  {
    path: "/lab/app-shell/notebook/note" as Route,
    title: "Real Notebook, your own note",
    description: "A sample note in a folder you made: title, editor, favourite, move and trash.",
  },
  {
    path: "/lab/app-shell/notebook/trash" as Route,
    title: "Real Notebook, a trashed note",
    description: "Read only, with Restore and Delete for good (asks first).",
  },
  {
    path: "/lab/app-shell/notebook/day" as Route,
    title: "Real Notebook, Daily Journal",
    description: "19 Nov's plan (the memo, unfilled; first saved 07:12), saved to the day journal as on Today.",
  },
  {
    path: "/lab/app-shell/notebook/recap" as Route,
    title: "Real Notebook, Sessions Recap",
    description: "18 Nov's Close review, read only; nothing recorded in the fixtures.",
  },
  {
    path: "/lab/app-shell/notebook/weekly" as Route,
    title: "Real Notebook, Weekly reviews",
    description: "The Weekly reviews folder: the two sample reviews (2 and 9 Nov), each opening its review page.",
  },
  {
    path: "/lab/app-shell/notebook/templates" as Route,
    title: "Real Notebook, Templates",
    description: "Your templates (two London/NY FX ones added), the full review offered to add, and each folder's default.",
  },
  {
    path: "/lab/app-shell/trades/day" as Route,
    title: "Real Trades, Day view",
    description: "4B-iii-b-2: day cards on the fixture month through the app's builder (close day, your zone), net over all time and the newest month's calendar.",
  },
  {
    path: "/lab/app-shell/trades/week" as Route,
    title: "Real Trades, Week view",
    description: "4B-iii-b-2: Monday-start week cards on the fixture month; the Discipline score joins with grading (4C).",
  },
  {
    path: "/lab/app-shell/trades/week-mixed" as Route,
    title: "Real Trades, Week view, mixed units",
    description: "V1.2 P0-2: 18 Nov reads as a future, so its week's volume and gross pips read \"—\" with the reason beside them (never summed across units or steps).",
  },
  {
    path: "/lab/app-shell/trades/table" as Route,
    title: "Real Trades, Table view",
    description: "V1.1 P1-12 (F13): the live trade table on the fixture month with Export CSV (the shown trades and their stored grades).",
  },
  {
    path: "/lab/trades/day",
    title: "Trades, Day view",
    description: "Day cards newest first, 19 Nov opened to its trades; running result and stats per day.",
  },
  {
    path: "/lab/trades/week",
    title: "Trades, Week view",
    description: "Monday-start week cards: Mon–Fri tiles and bars, stats and the week's Discipline score.",
  },
  {
    path: "/lab/trades/table",
    title: "Trades, Table view",
    description: "Summary strip and every trade in a dense table with selection and pagination.",
  },
  {
    path: "/lab/trades/table?columns=open" as Route,
    title: "Trades, column chooser",
    description: "The Table view with its column chooser open.",
  },
  {
    path: "/lab/start-my-day/plan",
    title: "Today, Prepare",
    description: "19 Nov: Prepare → Grade → Close with the bow and moon (1 of 3), the memo template, screenshots, the week's events with news rules applied.",
  },
  {
    path: "/lab/start-my-day/plan?templates=open" as Route,
    title: "Today, template picker",
    description: "The template list with a preview; the Pre-Market Bias Memo is the default.",
  },
  {
    path: "/lab/start-my-day/plan?import=pending" as Route,
    title: "Today, import pending",
    description: "The Import banner for a last trading day not yet imported (a sample state: 18 Nov is imported in the fixtures).",
  },
  {
    path: "/lab/start-my-day/news-rules",
    title: "Today, every news-rule state",
    description: "A sample week (lab only): CPI before London and in London, Retail Sales window, FOMC after the close, FOMC minutes, an ECB and a Canadian warning, no restriction.",
  },
  {
    path: "/lab/start-my-day/review",
    title: "Today, Close",
    description: "Today's result, win rate and session; the day's trade; 1–10 mood, sleep and confidence; Close day.",
  },
  {
    path: "/lab/reports/performance",
    title: "Reports, Performance",
    description: "Two metric charts with pickers and grouping; Summary, Days and Trades figures.",
  },
  {
    path: "/lab/reports/overview",
    title: "Reports, Overview",
    description: "Best and lowest month, the two-column stats table, cumulative and daily charts; gross only in $, % and pips.",
  },
  {
    path: "/lab/reports/tags/setups" as Route,
    title: "Reports, Tags: Setups",
    description: "Headline cards, two charts, the summary table and the tag × pair cross analysis; low samples greyed.",
  },
  {
    path: "/lab/reports/tags/mistakes" as Route,
    title: "Reports, Tags: Mistakes",
    description: "Mistakes ranked by their cost in R against the trades with no mistake (Ikram, 18 Nov).",
  },
  {
    path: "/lab/reports/tags/trend" as Route,
    title: "Reports, Tags: Trend",
    description: "An SMC-only category: only the SMC trades carry it.",
  },
  {
    path: "/lab/reports/models" as Route,
    title: "Reports: Models and rules",
    description: "Each model's figures over its rule-following trades, and each rule's follow rate, figures when kept and cost, from the stored grades (5C).",
  },
  {
    path: "/lab/reports/day-time" as Route,
    title: "Reports: Day & time",
    description: "Weekday (close day), time of day by open time with hour / 30 / 15 / 5-minute buckets, hold time, week and month; each bucket greyed under 10 trades (5D).",
  },
  {
    path: "/lab/reports/symbols" as Route,
    title: "Reports: Symbols",
    description: "One bucket per instrument, most traded first (5D).",
  },
  {
    path: "/lab/reports/grades" as Route,
    title: "Reports: Rules vs results",
    description: "Rules vs results breakdown plus Execution ratings vs results outcome-bias check (12 Dec 2026).",
  },
  {
    path: "/lab/reports/grades?bias=sample" as Route,
    title: "Reports: Rules vs results (outcome-bias warning sample)",
    description: "Sample high-count state (n >= 10 per side) showing the triggered outcome-bias warning.",
  },
  {
    path: "/lab/reports/risk" as Route,
    title: "Reports: Risk",
    description: "Your risk rules (above the cap, days past the daily stop), R-multiple bands and quartile bands of size and risk % (5D).",
  },
  {
    path: "/lab/reports/wins-losses" as Route,
    title: "Reports: Wins vs losses",
    description: "Winners, breakevens and losers side by side: averages, hold, size, planned R, session, window, model, weekday, mistakes (5D, proposed).",
  },
  {
    path: "/lab/reports/psychology" as Route,
    title: "Reports: Mood & psychology",
    description: "The empty state: the fixtures hold no mood, sleep, confidence or emotion (5D).",
  },
  {
    path: "/lab/reports/psychology/sample" as Route,
    title: "Reports: Mood & psychology, sample",
    description: "The populated report on sample scores and emotions, labelled as such (5D).",
  },
  {
    path: "/lab/reports/what-if?target=2" as Route,
    title: "Reports: What-If",
    description: "Target 2R on the fixture month: real and hypothetical side by side, the counts line, both curves (5F).",
  },
  {
    path: "/lab/reports/pivot" as Route,
    title: "Reports: Pivot grid",
    description: "Net R by model and weekday opened, each cell with its trade count, greyed under 10 (5F).",
  },
  {
    path: "/lab/reports/custom-stats?cond=after-losses&n=1" as Route,
    title: "Reports: Custom stats",
    description: "Trades after a loss against all other trades, and the matching trades listed (5F).",
  },
  {
    path: "/lab/app-shell/reports/what-if?target=2" as Route,
    title: "App shell: Reports What-If",
    description: "The live What-If on the fixture month through the live builders, with Export PDF on the nav (5F-ii).",
  },
  {
    path: "/lab/app-shell/reports/pivot" as Route,
    title: "App shell: Reports Pivot grid",
    description: "The live pivot grid on the fixture month (5F-ii).",
  },
  {
    path: "/lab/app-shell/reports/custom-stats?cond=after-losses&n=1" as Route,
    title: "App shell: Reports Custom stats",
    description: "The live custom stats on the fixture month, the trades linked to the twin's trade pages (5F-ii).",
  },
  {
    path: "/lab/insights" as Route,
    title: "Insights catalogue",
    description: "Every fill-based insight with its proposed threshold, a sample sentence and the fixture month's count (5E Checkpoint A).",
  },
  {
    path: "/lab/trade/17-nov?insights=open" as Route,
    title: "Trade page, Insights open",
    description: "The header's Insights list on 17 Nov: Closed in parts and the day's Perfect day (5E).",
  },
  {
    path: "/lab/reports/recaps/weekly-2026-11-09" as Route,
    title: "Recap with insights and edge scan",
    description: "The week of 9 Nov: the Insights section and the weekly edge scan (rule cost over the week's graded trades, 5E).",
  },
  {
    path: "/lab/backtest" as Route,
    title: "Backtesting",
    description: "Phase 6A: sessions with their rule-following figures and sample goal, SLQ by rule set (a rewording keeps its set, an edit starts one), discretionary trades apart (Q186).",
  },
  {
    path: "/lab/backtest/session" as Route,
    title: "Backtest workbench",
    description: "Phase 6A: the running strip, the quick-entry row with its live preview (lots from the session's risk %, R after costs, session and window), and the session's trades.",
  },
  {
    path: "/lab/backtest/session/partials" as Route,
    title: "Backtest row: partial exit",
    description: "V1.2 P1: the quick-entry row with half closed early and the rest at the target (T), the exit's reason beside it, and Partial exit, screenshot paste and the T / L / E keys.",
  },
  {
    path: "/lab/backtest/compare" as Route,
    title: "Live vs Backtest",
    description: "Phase 6A: SLQ's current rule set against live trades on the same rules: figures with the difference, curves by trade number and the rule-by-rule gaps.",
  },
  {
    path: "/lab/backtest?wide=2560" as Route,
    title: "Backtesting at 2560px",
    description: "Phase 6A: the sessions table and the earlier rule sets side by side from 2200px.",
    width: 2560,
  },
  {
    path: "/lab/backtest/compare?wide=2560" as Route,
    title: "Live vs Backtest at 2560px",
    description: "Phase 6A: figures beside the two charts, the charts side by side from 2200px.",
    width: 2560,
  },
  {
    path: "/lab/backtest/compare?friction=0.1" as Route,
    title: "Live vs Backtest, friction 0.10R",
    description: "Phase 6A: 0.10R of friction per backtest trade, with the line before friction dashed (Q178).",
  },
  {
    path: "/lab/backtest/compare?model=slq&cohort=77be7c77f7714bd3&live=all" as Route,
    title: "Live vs Backtest, earlier rule set",
    description: "Phase 6A: version 1 against all live SLQ trades; the archived rule is marked no longer in the model (Q-D).",
  },
  {
    path: "/lab/app-shell/backtest" as Route,
    title: "Backtesting (live)",
    description: "Phase 6B-i, 6C-i, 6C-ii: the live Backtesting home on the two sample sessions: SLQ's present rules (Q193) as the hero and the earlier set as a card (each with View stats and Compare with live), discretionary and ungraded trades apart.",
  },
  {
    path: "/lab/app-shell/backtest?rules=edited" as Route,
    title: "Backtesting (live), rules edited since the last grade",
    description: "Phase 6C-ii (Q193): nothing graded on SLQ's present rules yet: the hero says so with no figures, and both earlier sets are cards.",
  },
  {
    path: "/lab/app-shell/backtest/compare" as Route,
    title: "Live vs Backtest (live)",
    description: "Phase 6C-ii: the shared Compare builder: the active rule set against live trades on the same rules (Q180), model, backtest set, live side and friction from the URL.",
  },
  {
    path: "/lab/app-shell/backtest/compare?wide=2560" as Route,
    title: "Live vs Backtest (live) at 2560px",
    description: "Phase 6C-ii: Compare on an ultrawide screen.",
    width: 2560,
  },
  {
    path: "/lab/app-shell/backtest/compare?model=slq&cohort=77be7c77f7714bd3&live=all&friction=0.1" as Route,
    title: "Live vs Backtest (live), earlier set, all live trades, friction",
    description: "Phase 6C-ii: version 1 against every live SLQ trade with 0.10R of friction; the archived rule marked no longer in the model (Q-D).",
  },
  {
    path: "/lab/app-shell/backtest/new?accounts=none" as Route,
    title: "New session (live), no backtest account yet",
    description: "Phase 6C-ii (Q195): Save makes \"Backtest · 100,000 USD\" in place of the account picker.",
  },
  {
    path: "/lab/app-shell/backtest/new?accounts=gbp" as Route,
    title: "New session (live), account in another currency",
    description: "V1.2 P0-4: a GBP backtest account with instruments valued in USD, so the form asks for one USD rate (prefilled 0.79 from the last session).",
  },
  {
    path: "/lab/app-shell/backtest/new?accounts=gbp-locked" as Route,
    title: "Edit session (live), rates locked",
    description: "V1.2 P0-4: a session with trades keeps its rates: 1 USD = 0.79 GBP shown as text, with why.",
  },
  {
    path: "/lab/app-shell/backtest/apr" as Route,
    title: "Session (live), GBP account with no USD rate",
    description: "V1.2 P0-4: the workbench on a GBP account whose session has no USD rate; typing a EUR/USD row says how to add one.",
  },
  {
    path: "/lab/app-shell/backtest/may/stats" as Route,
    title: "Session Stats (live), two rule sets",
    description: "Phase 6C-ii (Q194): a session graded across a model edit: pooled by default, with All rule sets and each set as a filter.",
  },
  {
    path: "/lab/app-shell/backtest/may/stats?model=slq&cohort=77be7c77f7714bd3" as Route,
    title: "Session Stats (live), one rule set",
    description: "Phase 6C-ii (Q194): the same session filtered to its first rule set.",
  },
  {
    path: "/lab/app-shell/backtest/new" as Route,
    title: "New session (live)",
    description: "Phase 6B-i: the session form prefilled from the last session (model, account, sizing, goal); nothing is saved.",
  },
  {
    path: "/lab/app-shell/backtest/mar" as Route,
    title: "Session (live)",
    description: "Phase 6B-ii: a session's page with the workbench (quick entry, Enter to grade, Shift+Enter to grade later with Undo, Esc to clear the row), Remove a trade, Add trade, Import CSV, Edit, Session note and Archive, the running strip and its trades.",
  },
  {
    path: "/lab/app-shell/backtest/mar/milestone" as Route,
    title: "Session (live), sample milestone",
    description: "Audit P2-3: the running strip as it reads once 30 rule-following trades are graded: what the sample now means, Compare with live, and one brass sweep the first time (a sample count; the session has 12).",
  },
  {
    path: "/lab/app-shell/backtest/mar/grading" as Route,
    title: "Session: grading in place",
    description: "V1.2 P1: the grading panel in a drawer over the session page, as Enter on the row or Grade #N opens it; Save closes it and returns to the row, Esc leaves the trade to grade.",
  },
  {
    path: "/lab/app-shell/backtest/mar/grading?wide=2560" as Route,
    title: "Session: grading in place at 2560px",
    description: "V1.2 P1: the grading drawer on an ultrawide screen, the session readable beside it.",
    width: 2560,
  },
  {
    path: "/lab/app-shell/backtest-grade/mar" as Route,
    title: "Session: a trade's grade page",
    description: "Audit (7 Dec 2026): the twin of /backtest/<session>/grade/<id>; Backtesting active in the sidebar, Back to the session in place of the /grade queue, Save (not Save & next).",
  },
  {
    path: "/lab/app-shell/backtest/mar?wide=2560" as Route,
    title: "Session (live) at 2560px",
    description: "Phase 6B-ii: the session page and its workbench on an ultrawide screen.",
    width: 2560,
  },
  {
    path: "/lab/app-shell/backtest/mar/stats" as Route,
    title: "Session Stats (live)",
    description: "Phase 6C-i: a session's Stats tab in R only: net R and the figure row over rule-following graded trades, the model's rules with follow rate and cost, Sessions, Execution windows and Day & Time; discretionary and ungraded trades counted apart.",
  },
  {
    path: "/lab/app-shell/backtest/stats" as Route,
    title: "Rule set Stats (live)",
    description: "Phase 6C-i: SLQ's current rule set (cohort) across sessions, with the rule-set picker.",
  },
  {
    path: "/lab/app-shell/backtest/stats?wide=2560" as Route,
    title: "Rule set Stats (live) at 2560px",
    description: "Phase 6C-i: a rule set's Stats on an ultrawide screen.",
    width: 2560,
  },
  {
    path: "/lab/app-shell/backtest/add-trade" as Route,
    title: "Add trade on a backtest account",
    description: "Phase 6B-i (Q181): the required Session field; the model is set by the session.",
  },
  {
    path: "/lab/app-shell/backtest/add-trade/gbp" as Route,
    title: "Add trade on a GBP backtest session",
    description: "V1.2 P0-3, P0-4: money in £, the instrument's own costs converted at the session's 1 USD = 0.79 GBP rate.",
  },
  {
    path: "/lab/app-shell/notebook/session" as Route,
    title: "Notebook, a session note",
    description: "Phase 6B-i: the Backtesting folder and a session's note, linked to its session, with no Move.",
  },
  {
    path: "/lab/reports/compare",
    title: "Reports, Compare",
    description: "Two filter groups (sample: EUR/USD vs USD/CAD) and the generated comparison with both cumulative curves.",
  },
  {
    path: "/lab/reports/compare/empty",
    title: "Reports, Compare before generating",
    description: "The two filter groups and the empty state before Generate report.",
  },
  {
    path: "/lab/reports/calendar",
    title: "Reports, Calendar",
    description: "Year view with traded days, the November month with weekly results, cumulative chart, overall evaluation, statistics.",
  },
  {
    path: "/lab/reports/recaps",
    title: "Reports, Recaps & Insights",
    description: "The recap list: two weekly recaps due and the sample monthly recap.",
  },
  {
    path: "/lab/reports/recaps/weekly-2026-11-02" as Route,
    title: "Reports, a weekly recap",
    description: "Week of 2 Nov: headline figures, by model and setup, rule breaks, recurring mistakes, Fix this first.",
  },
  {
    path: "/lab/reports/recaps/monthly-2026-11-01" as Route,
    title: "Reports, the sample monthly recap",
    description: "November so far, marked as a sample: rule breaks 2 (−2.11R), Fix this first.",
  },
  {
    path: "/lab/review" as Route,
    title: "Weekly review, saved",
    description: "Audit P1-2: week of 9 Nov, reviewed (sample): week chips, last week's rule (Limit order) with its marks, the day strip and hunt line, rules missed as cost bars, and the review read as a note.",
  },
  {
    path: "/lab/review/2026-11-09/new" as Route,
    title: "Weekly review, not reviewed yet",
    description: "Week of 9 Nov before saving: Keep / Stop / Try prompts and the suggested rule as a focus card, with Choose another.",
  },
  {
    path: "/lab/review/2026-11-02" as Route,
    title: "Weekly review, a week with a rule break",
    description: "Week of 2 Nov, reviewed (sample): one rule break, Limit order missed at −1.99R.",
  },
  {
    path: "/lab/review/2026-10-26" as Route,
    title: "Weekly review, a quiet week",
    description: "A week with no trades (sample journal days): days journaled and the streak, nothing suggested.",
  },
  {
    path: "/lab/review/2026-11-09/new?w=375" as Route,
    title: "Weekly review at 375px",
    description: "The review on a phone: the week, then your review below it.",
    width: 375,
  },
  {
    path: "/lab/review/sample-full" as Route,
    title: "Weekly review, all 3 spotlight examples (sample)",
    description: "Sample week (issue 172): profitable rule break, disciplined loss (A+), in-week recurring mistake with note excerpts and screenshot counts, LastWatch misses, and rule filter.",
  },
  {
    path: "/lab/review/sample-full?w=375" as Route,
    title: "Weekly review, all 3 spotlight examples at 375px (sample)",
    description: "Sample full spotlight week on a 375px phone: 5-row weekday strip, mobile Net hero, and evidence links.",
    width: 375,
  },
  {
    path: "/lab/review/sample-incomplete" as Route,
    title: "Weekly review, incomplete grades & 4-week fallback (sample)",
    description: "Sample week (issue 172): 2 of 4 trades not graded yet without blocking review, Passed model 4/5 disciplined loss, and 4-week fallback recurring mistake.",
  },
  {
    path: "/lab/review/sample-incomplete?w=375" as Route,
    title: "Weekly review, incomplete grades at 375px (sample)",
    description: "Sample incomplete-grades week on a 375px phone.",
    width: 375,
  },
  {
    path: "/lab/add-trade",
    title: "Add trade, empty",
    description: "The executions table with stop, target, model and setup; required fields marked, Save disabled.",
  },
  {
    path: "/lab/add-trade/filled",
    title: "Add trade, 19 Nov entered",
    description: "The live preview: risk, planned 2.00R, net +1.95R after commission; window and session derived.",
  },
  {
    path: "/lab/add-trade/no-stop",
    title: "Add trade, stop on the wrong side",
    description: "The No stop flag in place of R; Save blocked until the stop is fixed or No stop is ticked.",
  },
  {
    path: "/lab/add-trade/missed",
    title: "Add trade, missed trade",
    description: "Planned entry, stop and target instead of fills.",
  },
  {
    path: "/lab/import",
    title: "Import, upload",
    description: "Time zone (cTrader server time), file currency and the drop zone.",
  },
  {
    path: "/lab/import/preview",
    title: "Import, preview",
    description: "The month's export again: 1 new, 11 already imported; the column mapping.",
  },
  {
    path: "/lab/import/first",
    title: "Import, first import",
    description: "12 new trades; 6 need their initial stop because the file shows a moved stop.",
  },
  {
    path: "/lab/import/done",
    title: "Import, done",
    description: "The count, Undo import and the way to the trades.",
  },
  {
    path: "/lab/import/first/done",
    title: "Import, first import done",
    description: "12 trades imported, 6 with the No stop flag; Undo import asks first.",
  },
  {
    path: "/lab/notebook",
    title: "Notebook, trade note",
    description: "Folders, note list and the 18 Nov trade note: stats strip, View trade details, the structured review.",
  },
  {
    path: "/lab/notebook/trade/16-nov",
    title: "Notebook, trade note with an automatic fail",
    description: "16 Nov: automatic fail and rule break in the review.",
  },
  {
    path: "/lab/notebook/trade/12-oct",
    title: "Notebook, 12 Oct trade note",
    description: "No stop; the old note's levels as a flagged legacy line; the strip falls back to $.",
  },
  {
    path: "/lab/notebook/trade/19-nov",
    title: "Notebook, empty trade note",
    description: "19 Nov is unreviewed: its note is listed and empty, with Use a template.",
  },
  {
    path: "/lab/notebook/trade/19-nov/templates",
    title: "Notebook, template picker",
    description: "The star table is the trade-note default; the full audit rubric §2 template is offered.",
  },
  {
    path: "/lab/notebook/day/18-nov",
    title: "Notebook, daily journal",
    description: "Day strip (summed net, W/BE/L, day result) with the unfilled memo and Session review, labelled as a sample.",
  },
  {
    path: "/lab/notebook/day/19-nov",
    title: "Notebook, today's journal",
    description: "19 Nov: plan done 07:12, day in progress, no recap yet.",
  },
  {
    path: "/lab/notebook/day/4-nov",
    title: "Notebook, journal with no trades",
    description: "4 Nov: a journaled day with no trades.",
  },
  {
    path: "/lab/notebook/recap/18-nov",
    title: "Notebook, session recap",
    description: "A sample Sessions Recap note: Session review, mood, sleep and confidence not recorded.",
  },
  {
    path: "/lab/notebook/my-notes",
    title: "Notebook, empty folder",
    description: "My notes with no notes: the empty state.",
  },
  {
    path: "/lab/progress",
    title: "Progress Tracker",
    description: "Streak, period score, today's rules by group, the day-score heat map and the current rules with follow rate.",
  },
  {
    path: "/lab/progress/edit",
    title: "Progress Tracker, edit rules",
    description: "The rules editor, look only.",
  },
  {
    path: "/lab/settings/accounts",
    title: "Settings, accounts",
    description: "Your accounts with each firm's rules, and your own rules for all accounts.",
  },
  {
    path: "/lab/settings/accounts/add",
    title: "Add account, step 1: blueprint",
    description: "Prop challenge, Prop funded, Personal broker, Demo and Backtest, plus My blueprints (3R-ii-b).",
  },
  {
    path: "/lab/settings/accounts/add/size" as Route,
    title: "Add account, step 2: size and basics",
    description: "Name, firm, type, currency, size chips and the start date, with the live preview.",
  },
  {
    path: "/lab/settings/accounts/add/rules" as Route,
    title: "Add account, step 3: rules",
    description: "The firm's rules as sentences, the breakeven band and Show advanced, with the live preview.",
  },
  {
    path: "/lab/settings/accounts/ftmo-100k",
    title: "Settings, FTMO account status",
    description: "The account opens on its status: what is left today in money and R, the rules as sentences, Edit, Save as blueprint and Promote.",
  },
  {
    path: "/lab/settings/accounts/ftmo-100k/edit" as Route,
    title: "Settings, FTMO account, edit",
    description: "The full account form behind Edit, with the limits entered from FTMO's terms.",
  },
  {
    path: "/lab/settings/accounts/ftmo-100k/promote" as Route,
    title: "Promote account, step 1: size and basics",
    description: "The next stage drafted from the account (D2).",
  },
  {
    path: "/lab/settings/accounts/ftmo-100k/promote/rules" as Route,
    title: "Promote account, step 2: rules",
    description: "The rules carried over; Create also archives the old account.",
  },
  {
    path: "/lab/settings/trading",
    title: "Settings, trading",
    description: "Forex only; breakeven threshold ±0.1R.",
  },
  { path: "/lab/settings/risk", title: "Settings, risk", description: "Your risk rules as sentences, each with its switch (3R-ii-a)." },
  { path: "/lab/settings/risk/empty", title: "Settings, risk, new user", description: "Every rule off until set; Start from London/NY FX." },
  { path: "/lab/settings/sessions", title: "Settings, sessions & windows", description: "Your clock, the day's sessions on a timeline, windows inside each." },
  { path: "/lab/settings/sessions/empty", title: "Settings, sessions, new user", description: "No sessions yet." },
  { path: "/lab/settings/sessions/problem", title: "Settings, sessions, a problem", description: "An overlapping session: shown beside it, nothing saved." },
  { path: "/lab/settings/news", title: "Settings, news", description: "The release list, each with its rule, and what they do to sample events." },
  { path: "/lab/settings/instruments", title: "Settings, instruments", description: "Your instruments with pip size and pip value; add, move, archive." },
  { path: "/lab/settings/instruments/open", title: "Settings, instruments, contract and costs", description: "Every instrument with its contract and costs open (V1.2 P0-2, P0-3)." },
  {
    path: "/lab/settings/rules-fees",
    title: "Settings, take profit / stop loss",
    description: "No default rules yet: they apply only to newly imported trades.",
  },
  {
    path: "/lab/settings/rules-fees/commissions",
    title: "Settings, commissions",
    description: "$5 per lot round turn on the FTMO account.",
  },
  {
    path: "/lab/settings/rules-fees/commissions/add",
    title: "Settings, add commission rule",
    description: "The Add rule dialog with its checks.",
  },
  {
    path: "/lab/settings/import-history",
    title: "Settings, import history",
    description: "The lab's two sample imports with Undo.",
  },
  {
    path: "/lab/app-shell" as Route,
    title: "Signed-in app, day one",
    description: "The real Dashboard with nothing set up: Getting started at 0 of 5 leads, the London/NY FX setup first; only built screens are in the sidebar.",
  },
  {
    path: "/lab/app-shell/with-account" as Route,
    title: "Signed-in app, first account",
    description: "Getting started at 1 of 5, and the Today card with what the account can still lose today (money only: no Risk per trade yet).",
  },
  {
    path: "/lab/app-shell/day" as Route,
    title: "Real Today, Prepare",
    description: "4D-i: the plan (first saved 07:12, late), the bow and moon at 1 of 3, one trade to grade, beside the Today card and (4D-ii) the event calendar: the week of 7 Dec from the sample schedules, FOMC and CPI blocking, the BoC as a warning.",
  },
  {
    path: "/lab/app-shell/today/news" as Route,
    title: "Signed-in app, news today",
    description: "4D-ii: the Dashboard's Today card on Wed 9 Dec with News today: the BoC decision as a warning, the FOMC statement and press conference blocking a session.",
  },
  {
    path: "/lab/app-shell/day/close" as Route,
    title: "Real Today, Close",
    description: "4D-i: today's result, mood, sleep and confidence as 1–10 pills, the day note, one line for tomorrow and Close day (secondary while a trade waits to be graded).",
  },
  {
    path: "/lab/app-shell/day/close/graded" as Route,
    title: "Real Today, Close with grades",
    description: "Audit P1-3: the day's summary from its stored grades (within the rules, A+, Discipline, rule breaks, the rules missed), the plan's bias beside the trades, and Close day as the primary.",
  },
  {
    path: "/lab/app-shell/today" as Route,
    title: "Signed-in app, set up",
    description: "The London/NY FX setup and the FTMO account, before any trade: Getting started is done, and the Today card shows what can still be lost today in money and R, risk per trade, trades left and the next session.",
  },
  {
    path: "/lab/app-shell/today/states" as Route,
    title: "Signed-in app, Today card states",
    description: "V1.1 P0-7: a hit hero with other accounts (one with no firm limit, one that needs live equity), All limits open, trades over the limit, and every limit hit.",
  },
  {
    path: "/lab/app-shell/today/open-pnl" as Route,
    title: "Signed-in app, open P&L for equity-based limits",
    description: "Audit P0-5: two prop accounts whose limits are measured from equity, one before open P&L is typed (Enter open P&L) and one after (room from balance + open P&L, \"up to\" where a trailed high is assumed), on the Today and challenge cards.",
  },
  {
    path: "/lab/app-shell/with-trades" as Route,
    title: "Signed-in app, with trades",
    description: "The fixture month through the live ledger and KPI maths: the KPI row, the challenge card and the Today card on real balances, buffers and trading days (4B-iii-a).",
  },
  {
    path: "/lab/app-shell/with-trades?symbol=EUR%2FUSD&side=short&range=custom&from=2026-11-02&to=2026-11-13" as Route,
    title: "Signed-in app, filtered",
    description: "The live Filters and Date range kept in the URL (5A): EUR/USD shorts, 2–13 Nov, with their chips, the scope line and the KPI row greyed under 10 trades.",
  },
  {
    path: "/lab/app-shell/with-trades?steps=mixed" as Route,
    title: "Signed-in app, trades in pips and points",
    description: "V1.2 P2-a: with trades in different price steps the pips view is off (its reason on the switch) and figures read in R, as money does with mixed currencies.",
  },
  {
    path: "/lab/app-shell/with-trades?steps=tick" as Route,
    title: "Signed-in app, every trade in ticks",
    description: "V1.2 P2-a: the pips option and its figures say ticks when every trade shares that step (choose ticks on the switch to see them).",
  },
  {
    path: "/lab/app-shell/with-trades?range=last-month" as Route,
    title: "Signed-in app, no trades match",
    description: "A date range with no trades (5A): the no-match state with Clear filters.",
  },
  {
    path: "/lab/app-shell/reports/performance" as Route,
    title: "Real Reports, Performance",
    description: "5C-ii: the live Reports page on the fixture month: Performance, Overview, Reports ▾ and Models and rules only (Compare, Calendar and Recaps wait for 5D), no Export button.",
  },
  {
    path: "/lab/app-shell/reports/overview" as Route,
    title: "Real Reports, Overview",
    description: "5C-ii: the full stat list through the live builders, drawdown fill by fill from the ledger's balances.",
  },
  {
    path: "/lab/app-shell/reports/models" as Route,
    title: "Real Reports, Models and rules",
    description: "5C-ii: each model and rule from the stored grades of the trades the URL selects.",
  },
  {
    path: "/lab/app-shell/reports/compare" as Route,
    title: "Real Reports, Compare before generating",
    description: "5D-ii: no groups in the URL; the header shows no filters (each group has its own).",
  },
  {
    path: "/lab/app-shell/reports/compare?a.symbol=EUR%2FUSD&b.symbol=USD%2FCAD" as Route,
    title: "Real Reports, Compare",
    description: "5D-ii: EUR/USD against USD/CAD from the URL, through the live builder.",
  },
  {
    path: "/lab/app-shell/reports/calendar" as Route,
    title: "Real Reports, Calendar",
    description: "5D-ii: November with month links; the statistics cover the month shown.",
  },
  {
    path: "/lab/app-shell/reports/recaps" as Route,
    title: "Real Reports, Recaps",
    description: "5D-ii: the two weekly recaps due on 19 Nov, one viewed.",
  },
  {
    path: "/lab/app-shell/reports/recaps/weekly-2026-11-02" as Route,
    title: "Real Reports, a weekly recap",
    description: "5D-ii: week of 2 Nov from the stored grades: Discipline pooled, rule-break reasons from the snapshots.",
  },
  {
    path: "/lab/app-shell/reports/day-time" as Route,
    title: "Real Reports, Day & time",
    description: "5D-ii: the bucket report through the live builder.",
  },
  {
    path: "/lab/app-shell/reports/risk" as Route,
    title: "Real Reports, Risk",
    description: "5D-ii: the cap and risk % as graded (Q121); days past the daily stop.",
  },
  {
    path: "/lab/app-shell/reports/wins-losses" as Route,
    title: "Real Reports, Wins vs losses",
    description: "5D-ii: with the models' names.",
  },
  {
    path: "/lab/app-shell/reports/tags/mistakes" as Route,
    title: "Real Reports, Mistakes",
    description: "5C-ii: a Mistakes category ranked by cost against clean graded trades.",
  },
  {
    path: "/lab/app-shell/reports/tags/session" as Route,
    title: "Real Reports, Session",
    description: "5C-ii: Session reported as a field, with its \"No session\" bucket when a trade has none.",
  },
  {
    path: "/lab/app-shell/reports/performance?symbol=EUR%2FUSD&side=short&range=custom&from=2026-11-02&to=2026-11-13" as Route,
    title: "Real Reports, filtered",
    description: "5C-ii: the URL's filters and date range on Reports, with the scope line and the figures greyed under 10 trades.",
  },
  {
    path: "/lab/app-shell/reports/empty" as Route,
    title: "Real Reports, no trades yet",
    description: "5C-ii: a brand-new account's Reports: one message and Import trades / Add trade.",
  },
  {
    path: "/lab/app-shell/all-archived" as Route,
    title: "Signed-in app, every account archived",
    description: "The real Dashboard when no account is active.",
  },
  {
    path: "/lab/app-shell/archived" as Route,
    title: "Archived account",
    description: "An archived account can be renamed or restored; everything else is read only.",
  },
  {
    path: "/lab/app-shell/accounts" as Route,
    title: "Signed-in Accounts",
    description: "The real Accounts page's archive and account-type controls on fixture data, with your risk rules.",
  },
  {
    path: "/lab/app-shell/accounts/new-user" as Route,
    title: "Signed-in Accounts, new user",
    description: "No accounts and no risk rules saved yet: the Your rules card points to Risk, and there is no session moon.",
  },
  {
    path: "/lab/app-shell/loading" as Route,
    title: "Signed-in Dashboard, loading",
    description: "The frame drawn at once, with placeholders the size of the selector, the challenge card and the next step.",
  },
  {
    path: "/lab/challenge" as Route,
    title: "Challenge widget",
    description: "The FTMO account's firm limits after the fixture month, on the signed-in Dashboard.",
  },
  {
    path: "/lab/challenge/states" as Route,
    title: "Challenge widget states",
    description: "Day one, Risk per trade off, the max loss binding today, a limit hit, needs live equity, and a fixed limit above the base, on sample accounts.",
  },
  {
    path: "/lab/app-shell/selector" as Route,
    title: "Account selector",
    description: "The selector open with a USD and a GBP account: the money view is off (Q93).",
  },
  {
    path: "/lab/sign-in" as Route,
    title: "Sign-in",
    description: "The wordmark, one plain line in Inter and one Google button on the Midnight ground (V1.1 P1-1: no constellation).",
  },
  {
    path: "/lab/sign-in/refused" as Route,
    title: "Sign-in, refused",
    description: "An account not on the allowlist: the reason in ochre.",
  },
  {
    path: "/lab/empty" as Route,
    title: "Empty states",
    description: "Index of the brand-new-account screens.",
  },
  {
    path: "/lab/empty/dashboard" as Route,
    title: "Empty, Dashboard",
    description: "No trades yet: KPIs show no data; Import trades.",
  },
  {
    path: "/lab/empty/trades" as Route,
    title: "Empty, Trades",
    description: "No trading days yet.",
  },
  {
    path: "/lab/empty/reports" as Route,
    title: "Empty, Reports",
    description: "Reports fill in after your first trades.",
  },
  {
    path: "/lab/empty/models" as Route,
    title: "Empty, Models",
    description: "First visit: the London/NY FX setup, templates, Start blank.",
  },
  {
    path: "/lab/empty/progress" as Route,
    title: "Empty, Progress Tracker",
    description: "Today's rules open or not applicable; no streak yet.",
  },
  {
    path: "/lab/empty/start-my-day" as Route,
    title: "Empty, Today",
    description: "0 of 3 done, no trades to grade.",
  },
  {
    path: "/lab/empty/loading" as Route,
    title: "Loading",
    description: "Loader and Dashboard skeletons.",
  },
  {
    path: "/lab/models" as Route,
    title: "Models",
    description: "Your models: drag to reorder, New model (blank, template, duplicate), archive and restore. Figures from the fixture month.",
  },
  {
    path: "/lab/models/empty" as Route,
    title: "Models, first visit",
    description: "A new user with no models: the London/NY FX setup, the template gallery and Start blank.",
  },
  {
    path: "/lab/models/new" as Route,
    title: "New model",
    description: "Start from the London/NY FX setup, a template (with a rule preview), blank, or a copy of one of your models.",
  },
  {
    path: "/lab/models/slq" as Route,
    title: "SLQ overview",
    description: "Model header (name as the title), figures, section pass rates.",
  },
  {
    path: "/lab/models/slq/rules" as Route,
    title: "SLQ rules editor",
    description: "Inline editing with autosave and Undo; graded sections, Check / Hard rule / Info, applies to, Mistakes tags, per-rule figures.",
  },
  {
    path: "/lab/models/traditional-smc/rules" as Route,
    title: "Traditional SMC rules editor",
    description: "No dual sweep rule, and its Mistakes tag isn't offered.",
  },
  {
    path: "/lab/models/slq/rules/failed" as Route,
    title: "Rules, save failed",
    description: "Autosave couldn't save: Retry.",
  },
  {
    path: "/lab/models/slq/rules/conflict" as Route,
    title: "Rules, changed in another tab",
    description: "Autosave conflict: show the latest.",
  },
  {
    path: "/lab/models/slq/trades" as Route,
    title: "SLQ graded trades",
    description: "The fixture month, each trade with the rules it was graded on: score and verdict.",
  },
  {
    path: "/lab/settings/tags" as Route,
    title: "Tag library",
    description: "One library: pick one, required and model scope per category, Undo and save status; archiving a linked Mistakes tag warns.",
  },
  {
    path: "/lab/grade" as Route,
    title: "Grade trades",
    description: "The grading queue (3R-iii): the next trade to grade in one panel, keyboard first, with the score and verdict live.",
  },
  {
    path: "/lab/grade/12-oct" as Route,
    title: "Grade a trade with no stop",
    description: "12 Oct: the stop is asked for in the panel; without it the trade has no R, so it can't be saved.",
  },
  {
    path: "/lab/grade/19-nov/rule-break" as Route,
    title: "Grade: a hard rule missed",
    description: "Sample state: a hard rule missed, with its reason; the verdict is Rule break.",
  },
  {
    path: "/lab/grade/19-nov/discretionary" as Route,
    title: "Grade: discretionary",
    description: "Sample state: Discretionary on; the verdict reads Discretionary and the risk is above the 0.5% discretionary cap.",
  },
  {
    path: "/lab/grade/19-nov/hidden" as Route,
    title: "Grade: results hidden (win)",
    description: "N02 (issue 174): 19 Nov with Hide results ON, veiled screenshots, masked queue and Hidden R/Net.",
  },
  {
    path: "/lab/grade/9-nov/hidden" as Route,
    title: "Grade: results hidden (loss)",
    description: "N02 (issue 174): 9 Nov loss with Hide results ON — visually identical to a win while hidden.",
  },
  {
    path: "/lab/grade/11-nov/hidden" as Route,
    title: "Grade: results hidden (breakeven)",
    description: "N02 (issue 174): 11 Nov breakeven with Hide results ON.",
  },
  {
    path: "/lab/grade/12-oct/hidden" as Route,
    title: "Grade: results hidden (no stop)",
    description: "N02 (issue 174): 12 Oct missing stop with Hide results ON; Net stays hidden and typing a stop never leaks R.",
  },
  {
    path: "/lab/grade/19-nov/hidden-scoped" as Route,
    title: "Grade: results hidden (outcome-scoped win)",
    description: "N02 (issue 174): sample model with winner/loser/breakeven rules deferred behind a neutral count until Reveal to finish.",
  },
  {
    path: "/lab/grade/11-nov/hidden-scoped" as Route,
    title: "Grade: results hidden (outcome-scoped breakeven)",
    description: "N02 (issue 174): breakeven trade on the sample outcome-scoped model, deferred until Reveal to finish.",
  },
  {
    path: "/lab/grade/19-nov/hidden?w=375" as Route,
    title: "Grade: results hidden at 375px",
    description: "N02 (issue 174): results-hidden grading on a phone with full-width queue chips and veiled screenshots.",
    width: 375,
  },
  {
    path: "/lab/grade/12-oct/hidden?w=375" as Route,
    title: "Grade: results hidden (no stop) at 375px",
    description: "N02 (issue 174): missing-stop trade with Hide results ON at 375px.",
    width: 375,
  },

  {
    path: "/lab/grade/done" as Route,
    title: "All graded",
    description: "The empty queue: a calm All graded state with one next step.",
  },
  // V1.1 P0-8, the mobile floor: the read-mostly screens at 375px (v1-trader-review §3.4).
  {
    path: "/lab/dashboard?w=375" as Route,
    title: "Dashboard at 375px",
    description: "The phone layout: the menu as a drawer, the KPI row in two columns, no sideways scroll.",
    width: 375,
  },
  {
    path: "/lab/app-shell/today?w=375" as Route,
    title: "Today at 375px",
    description: "The Today card on a phone: what you can still lose today, risk and trades left.",
    width: 375,
  },
  {
    path: "/lab/trades/day?w=375" as Route,
    title: "Trades, Day at 375px",
    description: "Day cards on a phone; the trade table scrolls inside its card.",
    width: 375,
  },
  {
    path: "/lab/trade/19-nov?w=375" as Route,
    title: "Trade page at 375px",
    description: "The trade page on a phone: Stats first, then the chart slot and notes.",
    width: 375,
  },
  {
    path: "/lab/app-shell/trade/19-nov?w=375" as Route,
    title: "Live trade page at 375px",
    description: "The live trade page on a phone (UI upgrade PR 3): the header's net result and grade, then Result, Risk and Timing.",
    width: 375,
  },
  {
    path: "/lab/grade?w=375" as Route,
    title: "Grade at 375px",
    description: "The grading panel on a phone, with the one-line score bar at the bottom.",
    width: 375,
  },
  {
    path: "/lab/progress?w=375" as Route,
    title: "Progress Tracker at 375px",
    description: "Progress on a phone: the streak, today's rules and the heat map.",
    width: 375,
  },
  {
    path: "/lab/app-shell/today/news?w=375" as Route,
    title: "Today card with news at 375px",
    description: "News today on a phone: the release, its rule and the blocked session.",
    width: 375,
  },
  {
    path: "/lab/app-shell/day?w=375" as Route,
    title: "Today, Prepare at 375px",
    description: "The plan, the Today card and the week's event calendar on a phone.",
    width: 375,
  },
  // PR 3 (Responsive & Accessibility Floor): 375px mobile & 1024px tablet verification captures.
  {
    path: "/lab/dashboard?filters=open&w=375" as Route,
    title: "Dashboard, Filters open at 375px",
    description: "The Filters panel stacked into horizontal category tabs and 1-column options on a phone.",
    width: 375,
  },
  {
    path: "/lab/settings/instruments?w=375" as Route,
    title: "Settings, Instruments at 375px",
    description: "Instruments card-stacked below xl with inline labels and no horizontal overflow.",
    width: 375,
  },
  {
    path: "/lab/settings/news?w=375" as Route,
    title: "Settings, News at 375px",
    description: "News release rows wrapping cleanly on a phone.",
    width: 375,
  },
  {
    path: "/lab/models/slq/rules?w=375" as Route,
    title: "SLQ rules editor at 375px",
    description: "Rules editor stacked cleanly below xl with no horizontal overflow.",
    width: 375,
  },
  {
    path: "/lab/app-shell/notebook/trade?w=375" as Route,
    title: "Notebook, trade note at 375px",
    description: "Master-detail mobile view showing Back to Trade Notes and the note immediately above the fold.",
    width: 375,
  },
  {
    path: "/lab/app-shell/trades/week?w=375" as Route,
    title: "Trades, Week at 375px",
    description: "Week cards with 2-column mobile day tiles and no sideways squeeze.",
    width: 375,
  },
  {
    path: "/lab/settings/instruments?w=1024" as Route,
    title: "Settings, Instruments at 1024px",
    description: "Instruments card-stacked on a tablet viewport with no overflow.",
    width: 1024,
  },
  {
    path: "/lab/models/slq/rules?w=1024" as Route,
    title: "SLQ rules editor at 1024px",
    description: "Rules editor stacked cleanly on a 1024px tablet viewport.",
    width: 1024,
  },
  {
    path: "/lab/app-shell/notebook/trade?w=1024" as Route,
    title: "Notebook, trade note at 1024px",
    description: "2-column tablet layout with compact folder bar and generous editor width.",
    width: 1024,
  },
  {
    path: "/lab/grade?w=1024" as Route,
    title: "Grade at 1024px",
    description: "Grade panel on a 1024px tablet with a widened left rail and non-colliding prices.",
    width: 1024,
  },
  {
    path: "/lab/import/onboarding" as Route,
    title: "Multi-market onboarding and contract check",
    description: "Platform, time zone, currency, symbol mapping, known cash movement check, and net R preview across FX, index futures, and gold CFD.",
  },
  {
    path: "/lab/import/onboarding?w=375" as Route,
    title: "Multi-market onboarding at 375px",
    description: "Mobile floor for multi-market onboarding and contract verification.",
    width: 375,
  },
];
