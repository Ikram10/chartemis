/**
 * Settings lab data (design-direction §2.11; Ikram, 21 Nov 2026). Rows are shaped like the
 * master-plan §4 tables. Accounts are added by the user, each with its own firm and firm rules;
 * Chartemis ships no firm list. The FTMO account is the lab's example, its limits entered as data
 * from FTMO's terms, never as playbook rules. Your own risk rules come from risk_management.md
 * through core RULES and apply to every account.
 */

import { DEFAULT_BREAKEVEN_R, RULES, TAXONOMY } from "@chartemis/core";
import { FIXTURE_TRADES, STARTING_BALANCE } from "./fixtures";
import { importedThrough18Nov, previewImport, sampleExport } from "./import-data";
import { LAB_USER_ID } from "./notebook-data";
import { TRADE_PAGES } from "./trade-page-data";

/* ------------------------------------------------------------------ accounts ------------------------------------------------------------------ */

export const ACCOUNT_TYPES = ["Evaluation", "Funded", "Personal", "Demo", "Backtest"] as const;

export type LimitMode = "pct" | "usd";
/** What a % limit is a % of. */
export type LimitBase = "initial-balance" | "day-start-balance" | "day-start-equity";
export type TrailingBase = "highest-balance" | "highest-equity";
/** Where a daily loss is measured from (Q68): the day's starting balance, equity, or the higher of the two. */
export type MeasuredFrom = "day-start-balance" | "day-start-equity" | "day-start-higher";

/** An `account_rules` row: the firm's limits for one account, entered by the user. Every part is optional. */
export interface FirmRules {
  readonly dailyLoss?: {
    readonly mode: LimitMode;
    readonly value: number;
    /** What the % is a % of. */
    readonly base: LimitBase;
    /** Where the day's loss is counted from (Q68). */
    readonly measuredFrom: MeasuredFrom;
    readonly resetTime: string;
    readonly resetZone: string;
  };
  readonly maxLoss?: { readonly mode: LimitMode; readonly value: number; readonly kind: "static" | "trailing"; readonly trailingBase?: TrailingBase };
  readonly profitTarget?: { readonly mode: LimitMode; readonly value: number };
  readonly weeklyTarget?: { readonly mode: LimitMode; readonly value: number };
  readonly monthlyTarget?: { readonly mode: LimitMode; readonly value: number };
  readonly minTradingDays?: number;
  readonly payoutDates?: string;
  /** Where the figures come from, shown beside them. */
  readonly source?: string;
}

/** An `accounts` row with its firm rules. */
export interface AccountForm {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly type: string;
  readonly firm: string;
  readonly stage: string;
  readonly currency: "USD" | "GBP" | "EUR";
  readonly initialBalance: number;
  readonly startDate: string;
  readonly status: "active" | "archived";
  /** Breakeven threshold, ±R (master-plan §1, default 0.1). */
  readonly breakevenR: number;
  readonly rules: FirmRules;
}

export const FTMO_SOURCE = "FTMO's terms (100k Challenge)";

/**
 * The lab's account. Limits: FTMO's published 100k Challenge figures (Ikram, 21 Nov 2026),
 * entered as account data with their source.
 */
export const FTMO_ACCOUNT: AccountForm = {
  id: "ftmo-100k",
  userId: LAB_USER_ID,
  name: "FTMO 100k · Challenge",
  type: "Evaluation",
  firm: "FTMO",
  stage: "Challenge",
  currency: "USD",
  initialBalance: STARTING_BALANCE,
  startDate: "2026-11-02",
  status: "active",
  breakevenR: DEFAULT_BREAKEVEN_R,
  rules: {
    // 5% of the initial balance, counted from the balance at the day's start, reset at midnight Prague time (Q67, Q68; FTMO's terms).
    dailyLoss: { mode: "pct", value: 5, base: "initial-balance", measuredFrom: "day-start-balance", resetTime: "00:00", resetZone: "Europe/Prague" },
    maxLoss: { mode: "pct", value: 10, kind: "static" },
    profitTarget: { mode: "pct", value: 10 },
    minTradingDays: 4,
    source: FTMO_SOURCE,
  },
};

/** An empty form for Add account. */
export const EMPTY_ACCOUNT: AccountForm = {
  id: "new",
  userId: LAB_USER_ID,
  name: "",
  type: "Evaluation",
  firm: "",
  stage: "",
  currency: "USD",
  initialBalance: 0,
  startDate: "",
  status: "active",
  breakevenR: DEFAULT_BREAKEVEN_R,
  rules: {},
};

export const ACCOUNTS: readonly AccountForm[] = [FTMO_ACCOUNT];

/** Balance now: the balance after the account's last fixture trade. */
export const currentBalance = (a: AccountForm) => (a.id === FTMO_ACCOUNT.id ? FIXTURE_TRADES.at(-1)!.balanceAfter : a.initialBalance);

export interface FormIssue {
  readonly field: string;
  readonly level: "error" | "warning";
  readonly message: string;
}

const limitIssues = (field: string, label: string, limit: { mode: LimitMode; value: number } | undefined, balance: number): FormIssue[] => {
  if (!limit) return [];
  if (!(limit.value > 0)) return [{ field, level: "error", message: `${label} must be more than 0.` }];
  if (limit.mode === "pct" && limit.value > 100) return [{ field, level: "error", message: `${label} can't be more than 100%.` }];
  if (limit.mode === "usd" && balance > 0 && limit.value > balance) return [{ field, level: "warning", message: `${label} is more than the initial balance.` }];
  return [];
};

/** Checks an account form. Errors block saving; warnings only ask for a second look. */
export function validateAccount(form: AccountForm): FormIssue[] {
  const issues: FormIssue[] = [];
  if (!form.name.trim()) issues.push({ field: "name", level: "error", message: "Give the account a name." });
  if (!(form.initialBalance > 0)) issues.push({ field: "initialBalance", level: "error", message: "Initial balance must be more than 0." });
  if (!form.startDate) issues.push({ field: "startDate", level: "error", message: "Choose a start date." });
  // Input sanity only, not a trading rule: a threshold above 1R would call a full-stop loss breakeven.
  if (!(form.breakevenR >= 0) || form.breakevenR > 1) issues.push({ field: "breakevenR", level: "error", message: "Breakeven threshold must be between 0 and 1R." });
  const r = form.rules;
  issues.push(...limitIssues("dailyLoss", "Daily loss", r.dailyLoss, form.initialBalance));
  issues.push(...limitIssues("maxLoss", "Max loss", r.maxLoss, form.initialBalance));
  if (r.maxLoss?.kind === "trailing" && !r.maxLoss.trailingBase) issues.push({ field: "maxLossTrail", level: "error", message: "A trailing max loss needs what it trails: highest balance or highest equity." });
  issues.push(...limitIssues("profitTarget", "Profit target", r.profitTarget, form.initialBalance));
  issues.push(...limitIssues("weeklyTarget", "Weekly target", r.weeklyTarget, form.initialBalance));
  issues.push(...limitIssues("monthlyTarget", "Monthly target", r.monthlyTarget, form.initialBalance));
  if (r.minTradingDays !== undefined && !(Number.isInteger(r.minTradingDays) && r.minTradingDays >= 0)) {
    issues.push({ field: "minTradingDays", level: "error", message: "Minimum trading days must be a whole number." });
  }
  return issues;
}

const signed = (n: number) => `${n < 0 ? "−" : ""}${Math.abs(n)}`;

/** Your own rules (risk_management.md), for every account. Read only: they come from the trading docs. */
export const PERSONAL_RULES = [
  { label: "Risk per trade", value: `≤ ${RULES.risk.maxRiskPct.value}%`, src: RULES.risk.maxRiskPct.src },
  { label: "Discretion trades", value: `≤ ${RULES.risk.discretionRiskPct.value}%`, src: RULES.risk.discretionRiskPct.src },
  { label: "Daily stop", value: `${signed(RULES.risk.dailyStopPct.value)}% realised`, src: RULES.risk.dailyStopPct.src },
  { label: "Trades per day", value: `${RULES.risk.maxTradesPerDay.value} at most`, src: RULES.risk.maxTradesPerDay.src },
  { label: "Combined open risk", value: `≤ ${RULES.risk.maxCombinedOpenRiskPct.value}%`, src: RULES.risk.maxCombinedOpenRiskPct.src },
  {
    label: "Drawdown rule",
    value: `${RULES.risk.drawdown.value.reducedRiskPct}% risk after ${signed(RULES.risk.drawdown.value.triggerPct)}%; back to ${RULES.risk.maxRiskPct.value}% once ${RULES.risk.drawdown.value.restoreWhenRecoveredFraction === 0.5 ? "half" : `${RULES.risk.drawdown.value.restoreWhenRecoveredFraction * 100}%`} of the deepest drawdown is recovered and equity is better than ${signed(RULES.risk.drawdown.value.triggerPct)}%`,
    src: RULES.risk.drawdown.src,
  },
  { label: "Orders", value: "Limit orders only", src: RULES.risk.orderType.src },
  { label: "Stop", value: "Set with the order, never widened", src: RULES.risk.stopNeverWidened.src },
  { label: "Minimum reward", value: `SLQ ${RULES.minR.value.slq}R · Traditional SMC ${RULES.minR.value.smc}R · SMC 2.0 ${RULES.minR.value["smc 2.0"]}R`, src: RULES.minR.src },
] as const;

/* -------------------------------------------------------------- rules and fees -------------------------------------------------------------- */

/** A commission rule. Chartemis adds the per-lot mode (TradeZella has per execution only). */
export interface CommissionRule {
  readonly id: string;
  readonly userId: string;
  readonly accountId: string;
  /** null = all symbols. */
  readonly symbol: string | null;
  readonly mode: "per-lot" | "per-execution";
  /** Round turn, in the account currency. */
  readonly commission: number;
  readonly fee: number;
}

/** $5 per lot round turn, as in Ikram's cTrader export and the fixture costs (handoff, 19 Nov). */
export const COMMISSION_RULES: readonly CommissionRule[] = [
  { id: "ftmo-all", userId: LAB_USER_ID, accountId: FTMO_ACCOUNT.id, symbol: null, mode: "per-lot", commission: 5, fee: 0 },
];

/**
 * A trade's commission and fee under a rule. Per lot: × lots (round turn). Per execution: × the
 * number of fills. The fee is charged the same way as the commission.
 */
export const commissionFor = (rule: CommissionRule, lots: number, executions = 2) => {
  const units = rule.mode === "per-lot" ? lots : executions;
  return Math.round((rule.commission + rule.fee) * units * 100) / 100;
};

export interface CommissionDraft {
  readonly accountId: string;
  readonly symbol: string | null;
  readonly mode: "per-lot" | "per-execution" | "";
  readonly commission: number | null;
  readonly fee: number | null;
}

export function validateCommission(d: CommissionDraft): FormIssue[] {
  const issues: FormIssue[] = [];
  if (!d.accountId) issues.push({ field: "account", level: "error", message: "Choose an account." });
  if (!d.mode) issues.push({ field: "mode", level: "error", message: "Choose how the commission is charged." });
  if (d.commission === null || d.commission < 0) issues.push({ field: "commission", level: "error", message: "Enter a commission of 0 or more." });
  if (d.fee === null || d.fee < 0) issues.push({ field: "fee", level: "error", message: "Enter a fee of 0 or more." });
  return issues;
}

/* --------------------------------------------------------------------- tags --------------------------------------------------------------------- */

export interface TagRow {
  readonly category: string;
  readonly categoryLabel: string;
  readonly value: string;
  readonly description: string | null;
  /** Trades carrying the tag, every account (Q69): the fixture month plus the 12 Oct trade. */
  readonly used: number;
  /** Execution Window and Session are derived from the open time, not tagged by hand. */
  readonly derived: boolean;
}

const DERIVED = new Set(["executionWindow", "session"]);

export const TAG_ROWS: readonly TagRow[] = TAXONOMY.flatMap((c) =>
  c.tags.map((t) => ({
    category: c.id,
    categoryLabel: c.label,
    value: t.value,
    // The tag's own description; a category-wide note (Execution Window's DST note) is shown once, on the category.
    description: t.description ?? null,
    used: TRADE_PAGES.filter((p) => p.tags.some((x) => x.category === c.id && x.value === t.value)).length,
    derived: DERIVED.has(c.id),
  })),
);

export const TAG_CATEGORIES_ROWS = TAXONOMY.map((c) => ({ id: c.id, label: c.label, tags: c.tags.length, description: c.description ?? null, models: c.models ?? null }));

export function searchTags(query: string, category: string | null, rows: readonly TagRow[] = TAG_ROWS): TagRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => (!category || r.category === category) && (!q || r.value.includes(q) || (r.description ?? "").toLowerCase().includes(q)));
}

/* ---------------------------------------------------------------- import history ---------------------------------------------------------------- */

export interface ImportRow {
  readonly id: string;
  readonly userId: string;
  readonly file: string;
  readonly accountId: string;
  readonly covers: string;
  readonly added: number;
  readonly skipped: number;
  readonly needsStop: number;
  readonly status: "Sample";
}

/** The lab's two import samples (`/lab/import/first` and `/lab/import/preview`), labelled as samples. */
export function importHistory(): ImportRow[] {
  const first = previewImport(sampleExport(), new Set());
  const later = previewImport(sampleExport(), importedThrough18Nov());
  // Each batch covers the trades it added (the earliest and latest UK open dates of its new positions).
  const coversOf = (trades: readonly { openUk: string }[]) => {
    const dates = trades.map((t) => t.openUk.slice(0, 10)).sort();
    const label = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
    if (!dates.length) return "—";
    return dates[0] === dates.at(-1) ? label(dates[0]!) : `${label(dates[0]!)} – ${label(dates.at(-1)!)}`;
  };
  return [
    { id: "later", userId: LAB_USER_ID, file: "cTrader history (19 Nov)", accountId: FTMO_ACCOUNT.id, covers: coversOf(later.fresh), added: later.fresh.length, skipped: later.duplicates.length, needsStop: later.needsStop.length, status: "Sample" },
    { id: "first", userId: LAB_USER_ID, file: "cTrader history (first import)", accountId: FTMO_ACCOUNT.id, covers: coversOf(first.fresh), added: first.fresh.length, skipped: first.duplicates.length, needsStop: first.needsStop.length, status: "Sample" },
  ];
}
