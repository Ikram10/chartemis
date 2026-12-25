/**
 * The command palette's list and the global keyboard shortcuts (V1.1 P1-6):
 * Ctrl+K (⌘K) opens a search over every screen and action; N adds a trade, I imports, G then a
 * letter goes to a screen, J / K step to the older / newer trade or table row, and ? opens the
 * palette with the keys beside each item (the one place they show). Pure data, so shortcuts and palette never disagree.
 */

export type CommandVariant = "lab" | "app";

export interface Command {
  readonly id: string;
  readonly label: string;
  readonly group: "Go to" | "Do" | "Settings";
  readonly href: string;
  /** Shown beside it only when ? opened the palette: "N", "G D". */
  readonly keys?: string;
  /** Extra words it is found by. */
  readonly words?: string;
}

interface Def {
  readonly id: string;
  readonly label: string;
  readonly group: Command["group"];
  readonly app: string;
  readonly lab: string;
  readonly keys?: string;
  readonly words?: string;
}

const DEFS: readonly Def[] = [
  // Do
  { id: "add-trade", label: "Add trade", group: "Do", app: "/add-trade", lab: "/lab/add-trade", keys: "N", words: "new log" },
  { id: "import", label: "Import trades", group: "Do", app: "/import", lab: "/lab/import", keys: "I", words: "ctrader csv upload" },
  { id: "today-close", label: "Close the day", group: "Do", app: "/today/close", lab: "/lab/app-shell/day/close", words: "today end review mood" },
  { id: "new-model", label: "New model", group: "Do", app: "/models/new", lab: "/lab/models/new", words: "create strategy template" },
  { id: "new-backtest", label: "New backtest session", group: "Do", app: "/backtest/new", lab: "/lab/backtest/new", words: "create replay" },
  { id: "add-account", label: "Add trading account", group: "Do", app: "/settings/accounts/add", lab: "/lab/settings/accounts/add", words: "new prop firm challenge" },

  // Go to — Core workspace
  { id: "today", label: "Today", group: "Go to", app: "/today", lab: "/lab/app-shell/today", keys: "G Y", words: "plan prepare close day journal" },
  { id: "dashboard", label: "Dashboard", group: "Go to", app: "/", lab: "/lab/dashboard", keys: "G D", words: "home" },
  { id: "trades", label: "Trades", group: "Go to", app: "/trades", lab: "/lab/app-shell/trades/table", keys: "G T", words: "log table" },
  { id: "trades-day", label: "Trades: Day view", group: "Go to", app: "/trades/day", lab: "/lab/app-shell/trades/day", words: "daily cards" },
  { id: "trades-week", label: "Trades: Week view", group: "Go to", app: "/trades/week", lab: "/lab/app-shell/trades/week", words: "weekly cards" },
  { id: "grade", label: "Grade", group: "Go to", app: "/grade", lab: "/lab/grade", keys: "G G", words: "queue review rubric" },
  { id: "review", label: "Weekly review", group: "Go to", app: "/review", lab: "/lab/review", keys: "G W", words: "keep stop try watch rule" },
  { id: "notebook", label: "Notebook", group: "Go to", app: "/notebook", lab: "/lab/notebook", keys: "G N", words: "notes journal" },
  { id: "notebook-templates", label: "Notebook: Templates", group: "Go to", app: "/notebook/templates", lab: "/lab/notebook", words: "memo bias" },
  { id: "models", label: "Models", group: "Go to", app: "/models", lab: "/lab/models", keys: "G M", words: "rules strategies playbook" },
  { id: "progress", label: "Progress Tracker", group: "Go to", app: "/progress", lab: "/lab/progress", keys: "G P", words: "streak habits" },
  { id: "progress-edit", label: "Progress Tracker: Edit rules", group: "Go to", app: "/progress/edit", lab: "/lab/progress", words: "habits configure" },

  // Go to — Reports
  { id: "reports", label: "Reports", group: "Go to", app: "/reports/performance", lab: "/lab/reports/performance", keys: "G R", words: "performance stats" },
  { id: "overview", label: "Reports: Overview", group: "Go to", app: "/reports/overview", lab: "/lab/reports/overview", words: "statistics expectancy" },
  { id: "calendar", label: "Reports: Calendar", group: "Go to", app: "/reports/calendar", lab: "/lab/reports/calendar", words: "month year" },
  { id: "rules-report", label: "Reports: Models and rules", group: "Go to", app: "/reports/models", lab: "/lab/reports/models", words: "rule cost discipline" },
  { id: "tags-report", label: "Reports: Tags", group: "Go to", app: "/reports/tags", lab: "/lab/reports/tags", words: "setups mistakes categories" },
  { id: "day-time", label: "Reports: Day & time", group: "Go to", app: "/reports/day-time", lab: "/lab/reports/day-time", words: "weekday hour duration scatter" },
  { id: "symbols-report", label: "Reports: Symbols", group: "Go to", app: "/reports/symbols", lab: "/lab/reports/symbols", words: "pairs instruments" },
  { id: "grades-report", label: "Reports: Grades", group: "Go to", app: "/reports/grades", lab: "/lab/reports/grades", words: "letter a+ b rule break" },
  { id: "risk-report", label: "Reports: Risk", group: "Go to", app: "/reports/risk", lab: "/lab/reports/risk", words: "adherence r bands size exposure" },
  { id: "wins-losses", label: "Reports: Wins vs losses", group: "Go to", app: "/reports/wins-losses", lab: "/lab/reports/wins-losses", words: "winners losers breakevens" },
  { id: "psychology", label: "Reports: Mood & psychology", group: "Go to", app: "/reports/psychology", lab: "/lab/reports/psychology", words: "emotions sleep confidence" },
  { id: "recaps", label: "Reports: Recaps & Insights", group: "Go to", app: "/reports/recaps", lab: "/lab/reports/recaps", words: "weekly monthly review" },
  { id: "compare", label: "Reports: Compare", group: "Go to", app: "/reports/compare", lab: "/lab/reports/compare", words: "side by side groups" },
  { id: "what-if", label: "Reports: What-If", group: "Go to", app: "/reports/what-if", lab: "/lab/reports/what-if", words: "simulate target stop tool" },
  { id: "pivot", label: "Reports: Pivot grid", group: "Go to", app: "/reports/pivot", lab: "/lab/reports/pivot", words: "matrix cross tab tool" },
  { id: "custom-stats", label: "Reports: Custom stats", group: "Go to", app: "/reports/custom-stats", lab: "/lab/reports/custom-stats", words: "builder tool" },

  // Go to — Backtesting
  { id: "backtest", label: "Backtesting", group: "Go to", app: "/backtest", lab: "/lab/backtest", keys: "G B", words: "sessions replay" },
  { id: "backtest-compare", label: "Backtesting: Compare with live", group: "Go to", app: "/backtest/compare", lab: "/lab/app-shell/backtest/compare", words: "drift live vs backtest" },
  { id: "backtest-stats", label: "Backtesting: Rule set stats", group: "Go to", app: "/backtest/stats", lab: "/lab/backtest", words: "edge cohort" },

  // Settings
  { id: "accounts", label: "Trading accounts", group: "Settings", app: "/settings/accounts", lab: "/lab/settings/accounts", keys: "G A", words: "prop firm challenge" },
  { id: "risk", label: "Risk", group: "Settings", app: "/settings/risk", lab: "/lab/settings/risk", words: "daily stop drawdown cap" },
  { id: "sessions", label: "Sessions & windows", group: "Settings", app: "/settings/sessions", lab: "/lab/settings/sessions", words: "london new york time zone" },
  { id: "news", label: "News rules", group: "Settings", app: "/settings/news", lab: "/lab/settings/news", words: "calendar cpi nfp fomc" },
  { id: "instruments", label: "Instruments", group: "Settings", app: "/settings/instruments", lab: "/lab/settings/instruments", words: "pairs pip value futures" },
  { id: "tags", label: "Tags", group: "Settings", app: "/settings/tags", lab: "/lab/settings/tags", words: "mistakes setups library" },
  { id: "import-history", label: "Import history", group: "Settings", app: "/settings/import-history", lab: "/lab/settings/import-history", words: "undo" },
  { id: "backup", label: "Backup", group: "Settings", app: "/settings/backup", lab: "/lab/settings/backup", words: "download export copy restore" },
];

export function commandsFor(variant: CommandVariant): Command[] {
  return DEFS.map(({ app, lab, ...rest }) => ({ ...rest, href: variant === "app" ? app : lab }));
}

/** Single keys that act at once. */
export const SINGLE_KEYS: Readonly<Record<string, string>> = { n: "add-trade", i: "import" };

/** G, then one of these. */
export const CHORD_KEYS: Readonly<Record<string, string>> = {
  y: "today",
  d: "dashboard",
  t: "trades",
  g: "grade",
  w: "review",
  n: "notebook",
  r: "reports",
  m: "models",
  p: "progress",
  b: "backtest",
  a: "accounts",
};

/** Words in the query, all found in the label or its extra words, in any order. */
export function matchCommands(list: readonly Command[], query: string): Command[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...list];
  return list.filter((c) => {
    const hay = `${c.label} ${c.words ?? ""} ${c.group}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/**
 * Whether a key press may run a plain-letter shortcut: never with a modifier, never while typing
 * in a field, and never where the page has its own keys (the grading panel and backtest row mark themselves).
 */
export function shortcutAllowed(event: Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey" | "defaultPrevented">, target: EventTarget | null, pageHasOwnKeys: boolean): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented || pageHasOwnKeys) return false;
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== "function") return true;
  if (el.isContentEditable) return false;
  return !el.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='dialog'], [role='menu'], [role='listbox'], [role='combobox']");
}
