/**
 * Account blueprints (3R-ii-b, Q-A): a starting point for Add account. A blueprint fills in an
 * account's type category, size and firm rules, every value editable. The system blueprints are
 * product defaults, not anyone's trading rules: the prop ones carry **typical** values, always shown
 * as "Typical values — check your firm's terms" (Ikram, 25 Nov 2026). No firm is named.
 *
 * Users save their own blueprints from any account (0017 `account_blueprints`). Their rules are
 * checked here with the same limits and words as the account form (`validateAccount`), so a
 * blueprint that passes can always become an account.
 */

import { DAILY_LOSS_FORM_DEFAULTS, isValidTimeZone, type DailyLossBasis, type FirmLimit, type MaxLossTrailingBase } from "./limits";

/** What kind of account a type is (0017 `account_types.category`). */
export type AccountCategory = "prop_challenge" | "prop_funded" | "personal" | "demo" | "backtest" | "custom";
export const ACCOUNT_CATEGORIES: readonly AccountCategory[] = ["prop_challenge", "prop_funded", "personal", "demo", "backtest", "custom"];

const DAILY_BASES: readonly DailyLossBasis[] = ["start_of_day_balance", "start_of_day_equity", "higher_of_balance_or_equity", "trailing_equity"];
const TRAILING_BASES: readonly MaxLossTrailingBase[] = ["highest_balance", "highest_equity"];

/** A blueprint's firm rules: the shape of an `account_rules` row, every part optional. */
export interface BlueprintRules {
  readonly dailyLoss?: { readonly limit: FirmLimit; readonly basis: DailyLossBasis; readonly resetTime: string; readonly resetZone: string };
  readonly maxLoss?: { readonly limit: FirmLimit; readonly kind: "static" | "trailing"; readonly trailingBase?: MaxLossTrailingBase };
  readonly profitTarget?: FirmLimit;
  readonly weeklyTarget?: FirmLimit;
  readonly monthlyTarget?: FirmLimit;
  readonly minTradingDays?: number;
}

export interface SystemBlueprint {
  readonly key: Exclude<AccountCategory, "custom">;
  readonly label: string;
  readonly description: string;
  readonly category: Exclude<AccountCategory, "custom">;
  readonly rules: BlueprintRules;
  /** True when the rules are typical values to check against the firm's own terms. */
  readonly typical: boolean;
  readonly src: string;
}

/** The label every typical value carries (Q-A). */
export const TYPICAL_VALUES_LABEL = "Typical values — check your firm's terms";

/** Account sizes offered as chips; any other size can be typed. Proposed, to confirm at Checkpoint A (3R-ii-b). */
export const ACCOUNT_SIZES: readonly number[] = [10_000, 25_000, 50_000, 100_000, 200_000];

const TYPICAL_DAILY: BlueprintRules["dailyLoss"] = {
  limit: { kind: "pct", pct: DAILY_LOSS_FORM_DEFAULTS.pct },
  basis: DAILY_LOSS_FORM_DEFAULTS.basis,
  resetTime: DAILY_LOSS_FORM_DEFAULTS.resetTime,
  resetZone: DAILY_LOSS_FORM_DEFAULTS.resetZone,
};
const TYPICAL_MAX: BlueprintRules["maxLoss"] = { limit: { kind: "pct", pct: 10 }, kind: "static" };
const DAILY_SRC = "basis and reset: the Daily loss form defaults (Q71, 23 Nov 2026)";

export const SYSTEM_BLUEPRINTS: readonly SystemBlueprint[] = [
  {
    key: "prop_challenge",
    label: "Prop challenge",
    description: "An evaluation with a daily loss, a max loss, a profit target and minimum trading days.",
    category: "prop_challenge",
    rules: { dailyLoss: TYPICAL_DAILY, maxLoss: TYPICAL_MAX, profitTarget: { kind: "pct", pct: 10 }, minTradingDays: 4 },
    typical: true,
    src: `Q-A (Ikram, 25 Nov 2026): daily 5%, max 10% static, target 10%, at least 4 days; ${DAILY_SRC}`,
  },
  {
    key: "prop_funded",
    label: "Prop funded",
    description: "A funded account: the same loss limits, no target to reach.",
    category: "prop_funded",
    rules: { dailyLoss: TYPICAL_DAILY, maxLoss: TYPICAL_MAX },
    typical: true,
    src: `D1 (Ikram, 26 Nov 2026): the challenge's loss limits, no target and no minimum days; ${DAILY_SRC}`,
  },
  {
    key: "personal",
    label: "Personal broker",
    description: "Your own money: no firm rules. Your risk rules still apply.",
    category: "personal",
    rules: {},
    typical: false,
    src: "ux-review §6.2 (Q-A): no firm rules",
  },
  { key: "demo", label: "Demo", description: "Practice money: no firm rules.", category: "demo", rules: {}, typical: false, src: "ux-review §6.2 (Q-A): no firm rules" },
  {
    key: "backtest",
    label: "Backtest",
    description: "Trades replayed on past data, kept apart from live results.",
    category: "backtest",
    rules: {},
    typical: false,
    src: "ux-review §6.2 (Q-A): no firm rules",
  },
];

export const systemBlueprint = (key: SystemBlueprint["key"]): SystemBlueprint => {
  const b = SYSTEM_BLUEPRINTS.find((x) => x.key === key);
  if (!b) throw new RangeError(`No blueprint ${key}`);
  return b;
};

/**
 * The category of an existing account type (0017 backfill): a backtest type is always backtest,
 * whatever its name (backtests never mix with live, Phase 6); otherwise the seeded names map to
 * their category and anything else, a renamed seeded type included, is custom.
 */
export function categoryOfType(type: { readonly name: string; readonly isBacktest: boolean }): AccountCategory {
  if (type.isBacktest) return "backtest";
  switch (type.name.trim().toLowerCase()) {
    case "evaluation":
      return "prop_challenge";
    case "funded":
      return "prop_funded";
    case "personal":
      return "personal";
    case "demo":
      return "demo";
    default:
      return "custom";
  }
}

/** The account form's own ceilings (`apps/web/src/lib/accounts/model.ts`), so a blueprint always fits an account. */
export const ACCOUNT_LIMITS = { maxMoney: 999_999_999_999.99, maxDays: 2_147_483_647, nameLength: 80 } as const;
/** HH:MM, or Postgres's HH:MM:00 (as `tradingDay` accepts). */
const RESET_TIME = /^([01]\d|2[0-3]):[0-5]\d(?::00)?$/;
const hasDecimals = (value: number, places: number) => Number(value.toFixed(places)) !== value;

/** One limit, in the form's words. */
function limitProblem(label: string, limit: FirmLimit | undefined, lossSize?: number): string | null {
  if (!limit) return null;
  if (limit.kind !== "pct" && limit.kind !== "amount") return `${label}: unknown limit.`;
  const value = limit.kind === "pct" ? limit.pct : limit.amount;
  if (!(Number.isFinite(value) && value > 0)) return `${label} must be more than 0.`;
  if (limit.kind === "pct" && value > 100) return `${label} can't be more than 100%.`;
  if (limit.kind === "amount" && value > ACCOUNT_LIMITS.maxMoney) return `${label} is too large.`;
  if (hasDecimals(value, 2)) return `${label} can have at most 2 decimal places.`;
  // A loss limit in money can't be more than the size, which becomes the account's base balance.
  return limit.kind === "amount" && lossSize !== undefined && value > lossSize ? `${label} can't be more than the base balance.` : null;
}

/**
 * What makes a blueprint's rules unusable, in the account form's words. With `size`, a loss limit
 * in money above it is refused too (0017 `blueprint_rules_problem` gives the first of these).
 */
export function blueprintProblems(rules: BlueprintRules, size?: number): string[] {
  const out: string[] = [];
  const add = (p: string | null) => p && out.push(p);
  if (rules.dailyLoss) {
    add(limitProblem("Daily loss", rules.dailyLoss.limit, size));
    if (!DAILY_BASES.includes(rules.dailyLoss.basis)) out.push("Daily loss: unknown basis.");
    if (!RESET_TIME.test(rules.dailyLoss.resetTime)) out.push("Enter a reset time.");
    if (!isValidTimeZone(rules.dailyLoss.resetZone)) out.push("Choose a time zone.");
  }
  if (rules.maxLoss) {
    add(limitProblem("Max loss", rules.maxLoss.limit, size));
    const { kind, trailingBase } = rules.maxLoss;
    if (kind !== "static" && kind !== "trailing") out.push("Max loss: unknown kind.");
    else if (kind === "trailing" && !trailingBase) out.push("A trailing max loss needs what it trails: highest balance or highest equity.");
    else if (kind === "static" && trailingBase !== undefined) out.push("A static max loss doesn't trail.");
    if (trailingBase !== undefined && !TRAILING_BASES.includes(trailingBase)) out.push("Max loss: unknown trailing base.");
  }
  add(limitProblem("Profit target", rules.profitTarget));
  add(limitProblem("Weekly target", rules.weeklyTarget));
  add(limitProblem("Monthly target", rules.monthlyTarget));
  if (rules.minTradingDays !== undefined && !(Number.isInteger(rules.minTradingDays) && rules.minTradingDays >= 1 && rules.minTradingDays <= ACCOUNT_LIMITS.maxDays))
    out.push("Minimum trading days must be a whole number, 1 or more.");
  return out;
}

/** A funded account has no targets or minimum days (D1): only the loss limits carry over. */
const fundedRules = ({ dailyLoss, maxLoss }: BlueprintRules): BlueprintRules => ({ ...(dailyLoss && { dailyLoss }), ...(maxLoss && { maxLoss }) });

/** Fits the account name limit by cutting the start, never the stage at the end. */
function fit(base: string, suffix: string): string {
  return `${base.slice(0, Math.max(0, ACCOUNT_LIMITS.nameLength - suffix.length)).trimEnd()}${suffix}`;
}

/**
 * The next stage when an account is promoted (D2, Ikram, 26 Nov 2026): a starting point for the
 * prefilled Add account flow, all of it editable.
 * - "Phase 1" becomes "Phase 2"; a challenge stays a challenge and keeps its rules.
 * - "Phase 2" becomes "Funded"; a challenge becomes funded and keeps only its loss limits (D1).
 * - Any other name gets " · Next" (" · Next 2" the time after) and keeps its category and rules.
 * Names stay within the account name limit.
 */
export function promotionDraft(account: { readonly name: string; readonly category: AccountCategory; readonly rules: BlueprintRules }): {
  readonly name: string;
  readonly category: AccountCategory;
  readonly rules: BlueprintRules;
} {
  const name = account.name.trim();
  const phase = /\bphase\s*([12])(?![\d.])/i.exec(name);
  if (phase) {
    const stage = phase[1] === "1" ? "Phase 2" : "Funded";
    const before = name.slice(0, phase.index);
    const after = name.slice(phase.index + phase[0].length);
    const toFunded = phase[1] === "2" && account.category === "prop_challenge";
    const full = `${before}${stage}${after}`;
    return {
      name: full.length <= ACCOUNT_LIMITS.nameLength ? full : fit(before, `${stage}${after}`),
      category: toFunded ? "prop_funded" : account.category,
      rules: toFunded ? fundedRules(account.rules) : account.rules,
    };
  }
  const repeat = /^(.*) · Next(?: (\d+))?$/.exec(name);
  const base = repeat ? repeat[1]! : name;
  const suffix = repeat ? ` · Next ${repeat[2] ? Number(repeat[2]) + 1 : 2}` : " · Next";
  return { name: fit(base, suffix), category: account.category, rules: account.rules };
}
