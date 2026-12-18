/**
 * Settings lab data (design-direction §2.11; Ikram, 21 Nov 2026). Rows are shaped like the
 * master-plan §4 tables. Accounts are added by the user, each with its own firm and firm rules;
 * Chartemis ships no firm list. The FTMO account is the lab's example, its limits entered as data
 * from FTMO's terms, never as playbook rules. Your own risk rules come from risk_management.md
 * through core RULES and apply to every account.
 */

import { DEFAULT_BREAKEVEN_R } from "@chartemis/core";
import { FIXTURE_TAG_CATEGORIES } from "./fixture-tags";
import { emptyAccount, personalRules, type AccountForm, type AccountTypeOption, type FormIssue } from "@/lib/accounts/model";
import { LAB_SETTINGS } from "./trading-settings";
import { FIXTURE_TRADES, STARTING_BALANCE } from "./fixtures";
import { importedThrough18Nov, previewImport, sampleExport } from "./import-data";
import { LAB_USER_ID } from "./notebook-data";
import { TRADE_PAGES } from "./trade-page-data";

export { validateAccount } from "@/lib/accounts/model";
export type { AccountForm, FirmRules, FormIssue } from "@/lib/accounts/model";

/** Your own risk rules as the Accounts card lists them, on the lab's London/NY FX settings. */
export const PERSONAL_RULES = personalRules(LAB_SETTINGS.risk);

/* ------------------------------------------------------------------ accounts ------------------------------------------------------------------ */

export const ACCOUNT_TYPES = ["Evaluation", "Funded", "Personal", "Demo", "Backtest"] as const;

/** The lab's type picker: the five seeded types, each using its name as its id. */
export const LAB_ACCOUNT_TYPES: readonly AccountTypeOption[] = ACCOUNT_TYPES.map((name) => ({ id: name, name, isBacktest: name === "Backtest" }));

export const FTMO_SOURCE = "FTMO's terms (100k Challenge)";

/**
 * The lab's account. Limits: FTMO's published 100k Challenge figures (Ikram, 21 Nov 2026),
 * entered as account data with their source.
 */
export const FTMO_ACCOUNT: AccountForm = {
  id: "ftmo-100k",
  userId: LAB_USER_ID,
  name: "FTMO 100k · Challenge",
  typeId: "Evaluation",
  firm: "FTMO",
  stage: "Challenge",
  currency: "USD",
  initialBalance: STARTING_BALANCE,
  baseBalance: STARTING_BALANCE,
  startDate: "2026-11-02",
  status: "active",
  breakevenR: DEFAULT_BREAKEVEN_R,
  enforceNewsLockout: false,
  rules: {
    // 5% of the base balance, counted from the balance at the day's start, reset at midnight Prague time (Q67, Q71; FTMO's terms).
    dailyLoss: { mode: "pct", value: 5, basis: "start_of_day_balance", resetTime: "00:00", resetZone: "Europe/Prague" },
    maxLoss: { mode: "pct", value: 10, kind: "static" },
    profitTarget: { mode: "pct", value: 10 },
    minTradingDays: 4,
    source: FTMO_SOURCE,
  },
};

/** An empty form for Add account. */
export const EMPTY_ACCOUNT: AccountForm = emptyAccount(LAB_USER_ID, "Evaluation");

export const ACCOUNTS: readonly AccountForm[] = [FTMO_ACCOUNT];

/** Selector samples (Phase 2C): a GBP account and an archived attempt, so the mixed state and "Show archived" can be seen. */
export const LAB_GBP_ACCOUNT: AccountForm = {
  ...FTMO_ACCOUNT,
  id: "personal-gbp",
  name: "Personal · Sample",
  typeId: "Personal",
  firm: "",
  stage: "",
  currency: "GBP",
  initialBalance: 10_000,
  baseBalance: 10_000,
  rules: {},
};
export const LAB_ARCHIVED_ACCOUNT: AccountForm = { ...FTMO_ACCOUNT, id: "ftmo-100k-first", name: "FTMO 100k · First attempt", status: "archived" };

/** Maps an AccountForm fixture into SelectorAccount metadata (deduplicated at display time). */
export const toSelectorAccount = (a: AccountForm) => ({
  id: a.id,
  name: a.name,
  currency: a.currency,
  status: a.status,
  stage: a.stage,
  typeId: a.typeId,
  typeLabel: a.typeId,
  initialBalance: a.initialBalance,
  baseBalance: a.baseBalance,
});

export const LAB_SELECTOR_ACCOUNTS = [FTMO_ACCOUNT, LAB_GBP_ACCOUNT, LAB_ARCHIVED_ACCOUNT].map(toSelectorAccount);

/** Searchable (>8 accounts) lab fixture covering scaled baseBalance, long names, missing metadata, mixed currency and archived accounts. */
export const LAB_MANY_SELECTOR_ACCOUNTS = [
  toSelectorAccount(FTMO_ACCOUNT),
  toSelectorAccount(LAB_GBP_ACCOUNT),
  {
    id: "ftmo-funded-scaled",
    name: "FTMO Funded",
    currency: "USD" as const,
    status: "active" as const,
    stage: "Funded",
    typeId: "Funded",
    typeLabel: "Funded",
    initialBalance: 100_000,
    baseBalance: 125_000,
  },
  {
    id: "alpha-long-eval",
    name: "Alpha Capital Group 200k Swing Evaluation · Account #04",
    currency: "USD" as const,
    status: "active" as const,
    stage: "Phase 1",
    typeId: "Evaluation",
    typeLabel: "Evaluation",
    initialBalance: 200_000,
    baseBalance: 200_000,
  },
  {
    id: "minimal-eur",
    name: "Broker EUR",
    currency: "EUR" as const,
    status: "active" as const,
  },
  {
    id: "ftmo-50k",
    name: "FTMO 50k",
    currency: "USD" as const,
    status: "active" as const,
    stage: "Verification",
    typeId: "Evaluation",
    typeLabel: "Evaluation",
    initialBalance: 50_000,
    baseBalance: 50_000,
  },
  {
    id: "demo-fx",
    name: "Forward Test Demo",
    currency: "USD" as const,
    status: "active" as const,
    stage: "",
    typeId: "Demo",
    typeLabel: "Demo",
    initialBalance: 25_000,
    baseBalance: 25_000,
  },
  {
    id: "personal-usd",
    name: "Personal Swing",
    currency: "USD" as const,
    status: "active" as const,
    stage: "",
    typeId: "Personal",
    typeLabel: "Personal",
    initialBalance: 15_000,
    baseBalance: 15_000,
  },
  toSelectorAccount(LAB_ARCHIVED_ACCOUNT),
  {
    id: "archived-gbp-old",
    name: "Old GBP Evaluation",
    currency: "GBP" as const,
    status: "archived" as const,
    stage: "Challenge",
    typeId: "Evaluation",
    typeLabel: "Evaluation",
    initialBalance: 50_000,
    baseBalance: 50_000,
  },
];

/** A sample fee for the lab account's Fees and payouts. Labelled Sample on screen. */
export const LAB_PROP_TRANSACTIONS = [{ id: "sample-fee", kind: "fee" as const, amount: 540, occurredOn: "2026-11-02", note: "Challenge fee (sample)" }];

/** Balance now: the balance after the account's last fixture trade. */
export const currentBalance = (a: AccountForm) => (a.id === FTMO_ACCOUNT.id ? FIXTURE_TRADES.at(-1)!.balanceAfter : a.initialBalance);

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
  /** Trades carrying the tag, every account (Q69): the fixture month plus the 12 Oct trade. Null before trades exist (the app, until Phase 4). */
  readonly used: number | null;
  /** Execution Window and Session are derived from the open time, not tagged by hand. */
  readonly derived: boolean;
}

const DERIVED = new Set(["executionWindow", "session"]);

export const TAG_ROWS: readonly TagRow[] = FIXTURE_TAG_CATEGORIES.flatMap((c) =>
  c.tags.map((t) => ({
    category: c.id,
    categoryLabel: c.label,
    value: t.value,
    // The tag's own description; a category-wide note (Execution Window's DST note) is shown once, on the category.
    description: t.description ?? null,
    used: TRADE_PAGES.filter((p) => p.tags.some((x) => x.category === c.id && x.value === t.value)).length,
    derived: c.derived,
  })),
);

export interface CategoryRow {
  readonly id: string;
  readonly label: string;
  readonly tags: number;
  readonly description: string | null;
  readonly models: readonly string[] | null;
}

/** Rows for the Tags and Categories tabs from any taxonomy (the app's saved one): no trades yet, so no Used counts. */
export function tagRowsOf(content: { readonly categories: readonly { id: string; label: string; description?: string; models?: readonly string[]; tags: readonly { value: string; description?: string }[] }[] }): {
  tags: TagRow[];
  categories: CategoryRow[];
} {
  return {
    tags: content.categories.flatMap((c) => c.tags.map((t) => ({ category: c.id, categoryLabel: c.label, value: t.value, description: t.description ?? null, used: null, derived: DERIVED.has(c.id) }))),
    categories: content.categories.map((c) => ({ id: c.id, label: c.label, tags: c.tags.length, description: c.description ?? null, models: c.models ?? null })),
  };
}

export const TAG_CATEGORIES_ROWS: readonly CategoryRow[] = FIXTURE_TAG_CATEGORIES.map((c) => ({ id: c.id, label: c.label, tags: c.tags.length, description: c.description ?? null, models: c.models ?? null }));

export function searchTags(query: string, category: string | null, rows: readonly TagRow[] = TAG_ROWS): TagRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => (!category || r.category === category) && (!q || r.value.toLowerCase().includes(q) || (r.description ?? "").toLowerCase().includes(q)));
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
