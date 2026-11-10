/** Plain-label navigation (spec: naming decisions). `phase` = when the screen arrives. */
export interface NavItem {
  path: string;
  label: string;
  phase: number;
  group: "Journal" | "Playbook" | "Analytics" | "Practice" | "System";
  summary: string;
}

export const NAV: readonly NavItem[] = [
  { path: "/", label: "Dashboard", phase: 1, group: "Journal", summary: "P&L calendar, equity curve, win rate, avg R, expectancy, profit factor." },
  { path: "/trades", label: "Trades", phase: 1, group: "Journal", summary: "Trade log with filters, trade detail, notes and screenshots." },
  { path: "/import", label: "Import", phase: 1, group: "Journal", summary: "CSV import from cTrader / FTMO with column mapping and de-duplication." },
  { path: "/memo", label: "Pre-Market Memo", phase: 2, group: "Playbook", summary: "Daily memo from your template, with eligible models per session." },
  { path: "/check", label: "Pre-Entry Check", phase: 2, group: "Playbook", summary: "GO / NO-GO in playbook order, stopping at the first failing item, with lot size." },
  { path: "/review", label: "Review", phase: 2, group: "Playbook", summary: "Trade Review: model first, model-specific 5 stars, automatic fails, tags." },
  { path: "/risk", label: "Risk", phase: 3, group: "Analytics", summary: "Live warnings: daily stop, trades per day, combined open risk, drawdown, FTMO limits." },
  { path: "/reports", label: "Reports", phase: 3, group: "Analytics", summary: "Stats by model, setup, session, window, tag, weekday and hour." },
  { path: "/weekly", label: "Weekly Review", phase: 3, group: "Analytics", summary: "Auto summary plus the one change with the biggest impact next week." },
  { path: "/replay", label: "Replay", phase: 5, group: "Practice", summary: "Bar-by-bar trade replay with sessions, HTF levels and the SMC Engine V1 overlay." },
  { path: "/backtest", label: "Backtest", phase: 6, group: "Practice", summary: "No-future-leak backtesting with limit-only fills and the same check and review." },
  { path: "/settings", label: "Settings", phase: 0, group: "System", summary: "Rules, taxonomy and account." },
];
