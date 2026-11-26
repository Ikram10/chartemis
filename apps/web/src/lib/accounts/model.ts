/**
 * The account form's model, shared by the real Settings pages and the lab (Phase 2, Ikram,
 * 23 Nov 2026). A firm's limits are the account's own data, never trading rules. Your own risk
 * rules are your trading settings (Settings → Risk, 3R-ii-a), shown beside them for every account.
 */

import { DAILY_LOSS_FORM_DEFAULTS, DEFAULT_BREAKEVEN_R, isValidTimeZone, type DailyLossBasis, type MaxLossTrailingBase, type RiskSettings, type AccountCategory } from "@chartemis/core";

export const CURRENCIES = ["USD", "GBP", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];
export const CURRENCY_SYMBOL: Readonly<Record<Currency, string>> = { USD: "$", GBP: "£", EUR: "€" };

export type LimitMode = "pct" | "amount";
export interface FirmLimitForm {
  readonly mode: LimitMode;
  readonly value: number;
}

export const DAILY_LOSS_BASES: readonly { readonly value: DailyLossBasis; readonly label: string }[] = [
  { value: "start_of_day_balance", label: "Balance at day start" },
  { value: "start_of_day_equity", label: "Equity at day start" },
  { value: "higher_of_balance_or_equity", label: "Higher of balance or equity at day start" },
  { value: "trailing_equity", label: "Highest equity today (trailing)" },
];

/** Exact zone names: Intl ignores case but the database doesn't, so zones are picked, not typed. */
export const RESET_ZONES = [
  "UTC",
  "Europe/London",
  "Europe/Prague",
  "Europe/Athens",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "America/Toronto",
] as const;

export interface DailyLossForm extends FirmLimitForm {
  readonly basis: DailyLossBasis;
  readonly resetTime: string;
  readonly resetZone: string;
}

export interface MaxLossForm extends FirmLimitForm {
  readonly kind: "static" | "trailing";
  readonly trailingBase?: MaxLossTrailingBase;
}

/** An `account_rules` row: the firm's limits for one account. Every part is optional. */
export interface FirmRules {
  readonly dailyLoss?: DailyLossForm;
  readonly maxLoss?: MaxLossForm;
  readonly profitTarget?: FirmLimitForm;
  readonly weeklyTarget?: FirmLimitForm;
  readonly monthlyTarget?: FirmLimitForm;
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
  readonly typeId: string;
  readonly firm: string;
  readonly stage: string;
  readonly currency: Currency;
  readonly initialBalance: number;
  /** What every % firm limit is a % of. A scaling plan raises it; the initial balance stays. */
  readonly baseBalance: number;
  readonly startDate: string;
  readonly status: "active" | "archived";
  /** Breakeven threshold, ±R (master-plan §1, default 0.1). */
  readonly breakevenR: number;
  /** A firm's news restriction warning only. Your own news rules apply to every account. */
  readonly enforceNewsLockout: boolean;
  readonly rules: FirmRules;
}

export interface AccountTypeOption {
  readonly id: string;
  readonly name: string;
  readonly isBacktest: boolean;
  /** Stored from 0017 (3R-ii-b); until then worked out from the name and backtest flag. */
  readonly category?: AccountCategory;
}

export const NEW_ACCOUNT_ID = "new";

export const emptyAccount = (userId: string, typeId: string): AccountForm => ({
  id: NEW_ACCOUNT_ID,
  userId,
  name: "",
  typeId,
  firm: "",
  stage: "",
  currency: "USD",
  initialBalance: 0,
  baseBalance: 0,
  startDate: "",
  status: "active",
  breakevenR: DEFAULT_BREAKEVEN_R,
  enforceNewsLockout: false,
  rules: {},
});

/** What turning on Daily loss starts with. All editable; no firm is implied. */
export const newDailyLoss = (): DailyLossForm => ({
  mode: "pct",
  value: DAILY_LOSS_FORM_DEFAULTS.pct,
  basis: DAILY_LOSS_FORM_DEFAULTS.basis,
  resetTime: DAILY_LOSS_FORM_DEFAULTS.resetTime,
  resetZone: DAILY_LOSS_FORM_DEFAULTS.resetZone,
});

export interface FormIssue {
  readonly field: string;
  readonly level: "error" | "warning";
  readonly message: string;
}

const MAX_MONEY = 999_999_999_999.99;
const MAX_DAYS = 2_147_483_647;
const hasDecimals = (value: number, places: number) => Number(value.toFixed(places)) !== value;

/**
 * A plain decimal as typed. Anything else (hex, exponents, a sign) is NaN. Commas are allowed only
 * in money, and only as thousands groups, so a decimal comma such as "2,5" is refused, not read as 25.
 */
export function parseDecimal(text: string, { thousands = false }: { thousands?: boolean } = {}): number {
  const trimmed = text.trim();
  if (thousands && trimmed.includes(",")) {
    return /^\d{1,3}(,\d{3})+(\.\d*)?$/.test(trimmed) ? Number(trimmed.replace(/,/g, "")) : NaN;
  }
  return /^(\d+(\.\d*)?|\.\d+)$/.test(trimmed) ? Number(trimmed) : NaN;
}

/** Postgres text can't hold a NUL character. */
export const isCleanText = (value: string) => !value.includes("\u0000");

const moneyIssues = (field: string, label: string, value: number): FormIssue[] => {
  if (value > MAX_MONEY) return [{ field, level: "error", message: `${label} is too large.` }];
  if (hasDecimals(value, 2)) return [{ field, level: "error", message: `${label} can have at most 2 decimal places.` }];
  return [];
};

const limitIssues = (field: string, label: string, limit: FirmLimitForm | undefined, baseBalance: number, isLoss: boolean): FormIssue[] => {
  if (!limit) return [];
  if (!(limit.value > 0)) return [{ field, level: "error", message: `${label} must be more than 0.` }];
  if (limit.mode === "pct") {
    if (limit.value > 100) return [{ field, level: "error", message: `${label} can't be more than 100%.` }];
    return hasDecimals(limit.value, 2) ? [{ field, level: "error", message: `${label} can have at most 2 decimal places.` }] : [];
  }
  const money = moneyIssues(field, label, limit.value);
  if (money.length) return money;
  if (baseBalance > 0 && limit.value > baseBalance) {
    return isLoss
      ? [{ field, level: "error", message: `${label} can't be more than the base balance.` }]
      : [{ field, level: "warning", message: `${label} is more than the base balance.` }];
  }
  return [];
};

const isRealDate = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(`${iso}T00:00:00Z`);
  return iso >= "0001-01-01" && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
};

const tooLong = (field: string, label: string, value: string | undefined, max: number): FormIssue[] => {
  if (value === undefined) return [];
  if (!isCleanText(value)) return [{ field, level: "error", message: `${label} contains a character that can't be saved.` }];
  return value.trim().length > max ? [{ field, level: "error", message: `${label} can be at most ${max} characters.` }] : [];
};

/** Checks an account form. Errors block saving; warnings ask for a second look. */
export function validateAccount(form: AccountForm): FormIssue[] {
  const issues: FormIssue[] = [];
  if (!form.name.trim()) issues.push({ field: "name", level: "error", message: "Give the account a name." });
  issues.push(...tooLong("name", "Name", form.name.trim(), 80));
  issues.push(...tooLong("firm", "Firm", form.firm.trim(), 80));
  issues.push(...tooLong("stage", "Stage", form.stage.trim(), 80));
  if (!form.typeId) issues.push({ field: "type", level: "error", message: "Choose an account type." });
  if (!(form.initialBalance > 0)) issues.push({ field: "initialBalance", level: "error", message: "Initial balance must be more than 0." });
  else issues.push(...moneyIssues("initialBalance", "Initial balance", form.initialBalance));
  if (form.initialBalance > 0) {
    if (!(form.baseBalance > 0)) issues.push({ field: "baseBalance", level: "error", message: "Base balance must be more than 0." });
    else {
      issues.push(...moneyIssues("baseBalance", "Base balance", form.baseBalance));
      // Q83: allowed, because a firm may scale an account down.
      if (form.baseBalance < form.initialBalance) issues.push({ field: "baseBalance", level: "warning", message: "Base balance is below the initial balance, so every % limit shrinks." });
    }
  }
  if (!form.startDate) issues.push({ field: "startDate", level: "error", message: "Choose a start date." });
  else if (!isRealDate(form.startDate)) issues.push({ field: "startDate", level: "error", message: "Enter a real date." });
  // Input sanity only, not a trading rule: a threshold above 1R would call a full-stop loss breakeven.
  if (!(form.breakevenR >= 0) || form.breakevenR > 1 || hasDecimals(form.breakevenR, 3)) {
    issues.push({ field: "breakevenR", level: "error", message: "Breakeven threshold must be between 0 and 1R, with at most 3 decimals." });
  }
  const r = form.rules;
  const base = form.baseBalance > 0 ? form.baseBalance : form.initialBalance;
  issues.push(...limitIssues("dailyLoss", "Daily loss", r.dailyLoss, base, true));
  if (r.dailyLoss) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.dailyLoss.resetTime)) issues.push({ field: "dailyReset", level: "error", message: "Enter a reset time." });
    if (!isValidTimeZone(r.dailyLoss.resetZone)) issues.push({ field: "dailyZone", level: "error", message: "Choose a time zone." });
  }
  issues.push(...limitIssues("maxLoss", "Max loss", r.maxLoss, base, true));
  if (r.maxLoss?.kind === "trailing" && !r.maxLoss.trailingBase) issues.push({ field: "maxLossTrail", level: "error", message: "A trailing max loss needs what it trails: highest balance or highest equity." });
  issues.push(...limitIssues("profitTarget", "Profit target", r.profitTarget, base, false));
  issues.push(...limitIssues("weeklyTarget", "Weekly target", r.weeklyTarget, base, false));
  issues.push(...limitIssues("monthlyTarget", "Monthly target", r.monthlyTarget, base, false));
  if (r.minTradingDays !== undefined && !(Number.isInteger(r.minTradingDays) && r.minTradingDays >= 1 && r.minTradingDays <= MAX_DAYS)) {
    issues.push({ field: "minTradingDays", level: "error", message: "Minimum trading days must be a whole number, 1 or more." });
  }
  issues.push(...tooLong("payoutDates", "Payout dates", r.payoutDates, 200));
  issues.push(...tooLong("source", "Source", r.source, 200));
  return issues;
}

const signed = (n: number) => `${n < 0 ? "−" : ""}${Math.abs(n)}`;

export interface PersonalRule {
  readonly label: string;
  readonly value: string;
}

const fractionText = (f: number) => (f === 0.5 ? "half" : `${Math.round(f * 1000) / 10}%`);

/**
 * Your own risk rules as plain lines, for every account (Settings → Risk). Only the rules that are
 * on; none on gives an empty list.
 */
export function personalRules(r: RiskSettings): PersonalRule[] {
  const rules: PersonalRule[] = [];
  if (r.maxRiskPct !== null) rules.push({ label: "Risk per trade", value: `≤ ${r.maxRiskPct}%` });
  if (r.discretionRiskPct !== null) rules.push({ label: "Discretionary trades", value: `≤ ${r.discretionRiskPct}%` });
  if (r.dailyStopPct !== null) rules.push({ label: "Daily stop", value: `${signed(r.dailyStopPct)}% realised` });
  if (r.maxTradesPerDay !== null) rules.push({ label: "Trades per day", value: `${r.maxTradesPerDay} at most` });
  if (r.maxOpenRiskPct !== null) rules.push({ label: "Open risk", value: `≤ ${r.maxOpenRiskPct}%` });
  if (r.orderType === "limit") rules.push({ label: "Orders", value: "Limit orders only" });
  if (r.stopNeverWidened) rules.push({ label: "Stop", value: "Set with the order, never widened" });
  const dd = r.drawdown;
  if (dd)
    rules.push({
      label: "Drawdown rule",
      value: `${dd.reducedRiskPct}% risk after ${signed(dd.triggerPct)}%; back to ${r.maxRiskPct === null ? "full risk" : `${r.maxRiskPct}%`} once ${fractionText(dd.restoreFraction)} of the deepest drawdown is recovered and equity is better than ${signed(dd.triggerPct)}%`,
    });
  return rules;
}
