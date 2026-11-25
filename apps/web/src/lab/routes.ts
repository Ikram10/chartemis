import type { Route } from "next";

/** Every lab screen. The index page and the screenshot script (`pnpm screens`) read this list. */
export const LAB_ROUTES: readonly { path: Route; title: string; description: string }[] = [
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
    path: "/lab/trade/19-nov?pane=running-pnl" as Route,
    title: "Trade page, Running P&L",
    description: "19 Nov: running P&L from the fills only, until price data.",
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
    title: "Start My Day, Plan & Trade",
    description: "19 Nov: ritual stages with bow and moon, the memo template, screenshots, the week's events with news rules applied.",
  },
  {
    path: "/lab/start-my-day/plan?templates=open" as Route,
    title: "Start My Day, template picker",
    description: "The template list with a preview; the Pre-Market Bias Memo is the default.",
  },
  {
    path: "/lab/start-my-day/plan?import=pending" as Route,
    title: "Start My Day, import pending",
    description: "The Import banner for a last trading day not yet imported (a sample state: 18 Nov is imported in the fixtures).",
  },
  {
    path: "/lab/start-my-day/news-rules",
    title: "Start My Day, every news-rule state",
    description: "A sample week (lab only): CPI before London and in London, Retail Sales window, FOMC after the close, FOMC minutes, an ECB and a Canadian warning, no restriction.",
  },
  {
    path: "/lab/start-my-day/review",
    title: "Start My Day, Review your day",
    description: "Today's result, win rate and session; the day's trade; 1–10 mood, sleep and confidence; Finish my day.",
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
    path: "/lab/reports/recaps/week-2026-11-02" as Route,
    title: "Reports, a weekly recap",
    description: "Week of 2 Nov: headline figures, by model and setup, rule breaks, recurring mistakes, Fix this first.",
  },
  {
    path: "/lab/reports/recaps/month-2026-11" as Route,
    title: "Reports, the sample monthly recap",
    description: "November so far, marked as a sample: rule breaks 2 (−2.11R), Fix this first.",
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
    path: "/lab/strategies",
    title: "Models",
    description: "SLQ, Traditional SMC and SMC 2.0 as three rows, with headline cards comparing them.",
  },
  {
    path: "/lab/strategies/grid",
    title: "Models, card view",
    description: "The three models as cards.",
  },
  {
    path: "/lab/strategies/slq",
    title: "SLQ, overview",
    description: "Header with net result and stats; statistics, minimum reward, risk and setups.",
  },
  {
    path: "/lab/strategies/slq/rules",
    title: "SLQ, rules",
    description: "The SLQ rubric, one row per star with follow rate, then its automatic fails.",
  },
  {
    path: "/lab/strategies/traditional-smc/rules",
    title: "Traditional SMC, rules",
    description: "The Traditional SMC rubric; dual sweep is not one of its automatic fails.",
  },
  {
    path: "/lab/strategies/smc-2-0",
    title: "SMC 2.0, overview",
    description: "Two trades: every figure greyed with its count.",
  },
  {
    path: "/lab/strategies/slq/taxonomy",
    title: "SLQ, taxonomy",
    description: "The tag categories an SLQ trade carries (no Trend, POI or Premium/Discount).",
  },
  {
    path: "/lab/strategies/slq/trades",
    title: "SLQ, executed trades",
    description: "The SLQ trades in the trade table.",
  },
  {
    path: "/lab/strategies/slq/missed",
    title: "SLQ, missed trades",
    description: "Empty state until the trade type exists.",
  },
  {
    path: "/lab/strategies/slq/notes",
    title: "SLQ, notes",
    description: "An empty model note.",
  },
  {
    path: "/lab/strategies/slq/versions",
    title: "SLQ, versions",
    description: "The current version and the reviews graded on it.",
  },
  {
    path: "/lab/strategies/slq/edit",
    title: "SLQ, edit",
    description: "The draft editor with a sample draft: rubric, automatic fails, checklist.",
  },
  {
    path: "/lab/strategies/slq/edit/publish",
    title: "SLQ, publish",
    description: "The publish dialog: the diff, Copy for the docs and a change note.",
  },
  {
    path: "/lab/strategies/traditional-smc/edit",
    title: "Traditional SMC, edit",
    description: "An unchanged draft: dual sweep is not available, the checklist is empty.",
  },
  {
    path: "/lab/strategies/slq/versions/2",
    title: "SLQ, version 2",
    description: "A published version, read only, with its diff against version 1 (sample).",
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
    title: "Settings, add account",
    description: "The account form for any prop firm, with optional firm rules.",
  },
  {
    path: "/lab/settings/accounts/ftmo-100k",
    title: "Settings, FTMO account",
    description: "The FTMO account with its limits entered from FTMO's terms.",
  },
  {
    path: "/lab/settings/trading",
    title: "Settings, trading",
    description: "Forex only; breakeven threshold ±0.1R.",
  },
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
    path: "/lab/settings/tags",
    title: "Settings, tags",
    description: "Every tag with its playbook description and Used count.",
  },
  {
    path: "/lab/settings/tags/categories",
    title: "Settings, tag categories",
    description: "Each tag category with the models that carry it.",
  },
  {
    path: "/lab/settings/tags/draft-open",
    title: "Settings, tags with a draft",
    description: "The Tags tab while a taxonomy draft is open: Continue draft.",
  },
  {
    path: "/lab/settings/tags/versions",
    title: "Settings, tag versions",
    description: "Every taxonomy version with its change note; the sample version 2 is labelled.",
  },
  {
    path: "/lab/settings/tags/versions/2",
    title: "Settings, tag version 2",
    description: "A taxonomy version, read only, with its diff and Copy for the docs (sample).",
  },
  {
    path: "/lab/settings/tags/edit",
    title: "Settings, edit tags",
    description: "The taxonomy draft editor with a sample draft: a rename, an edited description, an added tag.",
  },
  {
    path: "/lab/settings/tags/edit/publish",
    title: "Settings, publish tags",
    description: "The publish dialog for the taxonomy: the diff, Copy for the docs and a change note.",
  },
  {
    path: "/lab/settings/tags/edit/refused",
    title: "Settings, tags refused",
    description: "A draft that narrows wrong trigger off Traditional SMC, which publishing refuses.",
  },
  {
    path: "/lab/settings/import-history",
    title: "Settings, import history",
    description: "The lab's two sample imports with Undo.",
  },
  {
    path: "/lab/app-shell" as Route,
    title: "Signed-in app, day one",
    description: "The real Dashboard with no account yet; screens not built yet are marked Soon.",
  },
  {
    path: "/lab/app-shell/with-account" as Route,
    title: "Signed-in app, first account",
    description: "The real Dashboard once an account exists and before any trade.",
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
    description: "The real Accounts page's archive and account-type controls on fixture data.",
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
    description: "Day one, a limit hit, needs live equity, and a fixed limit above the base, on sample accounts.",
  },
  {
    path: "/lab/app-shell/selector" as Route,
    title: "Account selector",
    description: "The selector open with a USD and a GBP account: the money view is off (Q93).",
  },
  {
    path: "/lab/app-shell/models" as Route,
    title: "Signed-in Models",
    description: "The real Models page right after the first visit: the three seeded models, no trades yet.",
  },
  {
    path: "/lab/app-shell/models/slq" as Route,
    title: "Signed-in model, overview",
    description: "SLQ's real page before any trade: every figure “—”, risk and setups from the saved model.",
  },
  {
    path: "/lab/app-shell/models/slq/rules" as Route,
    title: "Signed-in model, rules",
    description: "The saved rubric (audit_rubric v3.5) and automatic fails; follow rates wait for reviews.",
  },
  {
    path: "/lab/app-shell/models/traditional-smc/taxonomy" as Route,
    title: "Signed-in model, tags",
    description: "Traditional SMC's tags from the saved taxonomy.",
  },
  {
    path: "/lab/app-shell/models/slq/trades" as Route,
    title: "Signed-in model, no trades",
    description: "Executed trades before any trade: Import shown but not yet available.",
  },
  {
    path: "/lab/app-shell/models/slq/versions" as Route,
    title: "Signed-in model, versions",
    description: "Version 1, its publish date and the note saying where it was seeded from.",
  },
  {
    path: "/lab/sign-in" as Route,
    title: "Sign-in",
    description: "Night sky, the bow constellation, the Cinzel headline and one Google button.",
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
    description: "The three models with no trades.",
  },
  {
    path: "/lab/empty/progress" as Route,
    title: "Empty, Progress Tracker",
    description: "Today's rules open or not applicable; no streak yet.",
  },
  {
    path: "/lab/empty/start-my-day" as Route,
    title: "Empty, Start My Day",
    description: "0 of 5 stages, no trades to review.",
  },
  {
    path: "/lab/empty/loading" as Route,
    title: "Loading",
    description: "Loader and Dashboard skeletons.",
  },
  {
    path: "/lab/next/models" as Route,
    title: "3R · Models",
    description: "Your models: drag to reorder, New model (blank, template, duplicate), archive and restore. Figures from the fixture month.",
  },
  {
    path: "/lab/next/models/empty" as Route,
    title: "3R · Models, first visit",
    description: "A new user with no models: the template gallery and Start blank.",
  },
  {
    path: "/lab/next/models/new" as Route,
    title: "3R · New model",
    description: "Start from a template (with a rule preview), blank, or a copy of one of your models.",
  },
  {
    path: "/lab/next/models/slq" as Route,
    title: "3R · SLQ overview",
    description: "Model header (name as the title), figures, section pass rates.",
  },
  {
    path: "/lab/next/models/slq/rules" as Route,
    title: "3R · SLQ rules editor",
    description: "Inline editing with autosave and Undo; graded sections, Check / Hard rule / Info, applies to, Mistakes tags, per-rule figures.",
  },
  {
    path: "/lab/next/models/smc/rules" as Route,
    title: "3R · Traditional SMC rules editor",
    description: "No dual sweep rule, and its Mistakes tag isn't offered.",
  },
  {
    path: "/lab/next/models/slq/rules/failed" as Route,
    title: "3R · Rules, save failed",
    description: "Autosave couldn't save: Retry.",
  },
  {
    path: "/lab/next/models/slq/rules/conflict" as Route,
    title: "3R · Rules, changed in another tab",
    description: "Autosave conflict: reload the model.",
  },
  {
    path: "/lab/next/models/slq/trades" as Route,
    title: "3R · SLQ graded trades",
    description: "The fixture month graded with the current rules: score and verdict per trade.",
  },
  {
    path: "/lab/next/settings/tags" as Route,
    title: "3R · Tag library",
    description: "One library: pick one, required and model scope per category; archiving a linked Mistakes tag warns.",
  },
  {
    path: "/lab/next/decisions" as Route,
    title: "3R · Your eleven choices",
    description: "The choices the docs don't decide, each with where to see it.",
  },
];
