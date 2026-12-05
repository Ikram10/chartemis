/**
 * The command palette's list and the global keyboard shortcuts (V1.1 P1-6, v1-trader-review §4):
 * Ctrl+K (⌘K) opens the palette; N adds a trade, I imports, G then a letter goes to a screen, and
 * J / K step to the older / newer trade on a trade page. Pure data, so the shortcuts and the palette
 * can't disagree.
 */

export type CommandVariant = "lab" | "app";

export interface Command {
  readonly id: string;
  readonly label: string;
  readonly group: "Go to" | "Do" | "Settings";
  readonly href: string;
  /** Shown beside it: "N", "G D". */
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
  { id: "add-trade", label: "Add trade", group: "Do", app: "/add-trade", lab: "/lab/add-trade", keys: "N", words: "new log" },
  { id: "import", label: "Import trades", group: "Do", app: "/import", lab: "/lab/import", keys: "I", words: "ctrader csv upload" },
  { id: "today", label: "Today", group: "Go to", app: "/today", lab: "/lab/app-shell/today", keys: "G Y", words: "plan prepare close day journal" },
  { id: "dashboard", label: "Dashboard", group: "Go to", app: "/", lab: "/lab/dashboard", keys: "G D", words: "home" },
  { id: "trades", label: "Trades", group: "Go to", app: "/trades", lab: "/lab/trades/day", keys: "G T", words: "log table day week" },
  { id: "grade", label: "Grade", group: "Go to", app: "/grade", lab: "/lab/grade", keys: "G G", words: "queue review" },
  { id: "notebook", label: "Notebook", group: "Go to", app: "/notebook", lab: "/lab/notebook", keys: "G N", words: "notes journal" },
  { id: "reports", label: "Reports", group: "Go to", app: "/reports/performance", lab: "/lab/reports/performance", keys: "G R", words: "performance stats" },
  { id: "overview", label: "Reports: Overview", group: "Go to", app: "/reports/overview", lab: "/lab/reports/overview", words: "statistics expectancy" },
  { id: "calendar", label: "Reports: Calendar", group: "Go to", app: "/reports/calendar", lab: "/lab/reports/calendar", words: "month year" },
  { id: "rules-report", label: "Reports: Models and rules", group: "Go to", app: "/reports/models", lab: "/lab/reports/models", words: "rule cost discipline" },
  { id: "recaps", label: "Reports: Recaps & Insights", group: "Go to", app: "/reports/recaps", lab: "/lab/reports/recaps", words: "weekly monthly review" },
  { id: "models", label: "Models", group: "Go to", app: "/models", lab: "/lab/models", keys: "G M", words: "rules strategies playbook" },
  { id: "progress", label: "Progress Tracker", group: "Go to", app: "/progress", lab: "/lab/progress", keys: "G P", words: "streak habits" },
  { id: "backtest", label: "Backtesting", group: "Go to", app: "/backtest", lab: "/lab/backtest", keys: "G B", words: "sessions replay" },
  { id: "accounts", label: "Trading accounts", group: "Settings", app: "/settings/accounts", lab: "/lab/settings/accounts", keys: "G A", words: "prop firm challenge" },
  { id: "risk", label: "Risk", group: "Settings", app: "/settings/risk", lab: "/lab/settings/risk", words: "daily stop drawdown cap" },
  { id: "sessions", label: "Sessions & windows", group: "Settings", app: "/settings/sessions", lab: "/lab/settings/sessions", words: "london new york time zone" },
  { id: "news", label: "News rules", group: "Settings", app: "/settings/news", lab: "/lab/settings/news", words: "calendar cpi nfp fomc" },
  { id: "instruments", label: "Instruments", group: "Settings", app: "/settings/instruments", lab: "/lab/settings/instruments", words: "pairs pip value" },
  { id: "tags", label: "Tags", group: "Settings", app: "/settings/tags", lab: "/lab/settings/tags", words: "mistakes setups library" },
  { id: "import-history", label: "Import history", group: "Settings", app: "/settings/import-history", lab: "/lab/settings/import-history", words: "undo" },
];

export function commandsFor(variant: CommandVariant): Command[] {
  return DEFS.map(({ app, lab, ...rest }) => ({ ...rest, href: variant === "app" ? app : lab }));
}

/** Single keys that act at once. */
export const SINGLE_KEYS: Readonly<Record<string, string>> = { n: "add-trade", i: "import" };

/** G, then one of these. */
export const CHORD_KEYS: Readonly<Record<string, string>> = { y: "today", d: "dashboard", t: "trades", g: "grade", n: "notebook", r: "reports", m: "models", p: "progress", b: "backtest", a: "accounts" };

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
 * in a field, and never where the page has its own keys (the grading panel marks itself).
 */
export function shortcutAllowed(event: Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey" | "defaultPrevented">, target: EventTarget | null, pageHasOwnKeys: boolean): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented || pageHasOwnKeys) return false;
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== "function") return true;
  if (el.isContentEditable) return false;
  return !el.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='dialog'], [role='menu'], [role='listbox'], [role='combobox']");
}
