import { isValidTimeZone } from "../accounts/limits";
import { LINE_BREAK } from "../models/types";

/**
 * A backtest session (Phase 6B, migration 0027): one model on one backtest account, the market range
 * replayed, and the quick-entry cost model (risk %, an optional cost per unit, and fixed currency
 * rates, V1.2 P0-3/P0-4, 0030). `sessionProblems` gives the problems in `backtest_session_problem`'s
 * words and order (a drift test runs both).
 */

export interface BacktestSessionInput {
  readonly name: string;
  readonly accountId: string;
  readonly modelId: string;
  /** The day you studied (YYYY-MM-DD). */
  readonly studiedOn: string;
  /** The market dates replayed (YYYY-MM-DD). */
  readonly rangeFrom: string;
  readonly rangeTo: string;
  /** A default symbol for quick entry, or null. */
  readonly symbol: string | null;
  /** % of the balance risked per trade; null = no risk % (quick entry uses 1.00 lot, guardrail 1). */
  readonly riskPct: number | null;
  /** Round-turn cost per unit for every trade (an override); null = each instrument's own costs. */
  readonly commissionPerLot: number | null;
  /** Fixed rates from a foreign currency into the account's, e.g. { USD: 0.79 } (V1.2 P0-4). */
  readonly fxRates: Readonly<Record<string, number>>;
  /** The sample goal in trades, or null. */
  readonly targetTrades: number | null;
  /**
   * The time zone the chart shows (V1.2 P1, 0032): the workbench reads the row's times in it. Null =
   * your own time zone. Absent is read as null.
   */
  readonly chartZone?: string | null;
}

/** The row 0027 `save_backtest_session` takes (snake case, trimmed). */
export interface BacktestSessionPayload {
  readonly name: string;
  readonly account_id: string;
  readonly model_id: string;
  readonly studied_on: string;
  readonly range_from: string;
  readonly range_to: string;
  readonly symbol: string | null;
  readonly risk_pct: number | null;
  readonly commission_per_lot: number | null;
  readonly fx_rates: Readonly<Record<string, number>>;
  readonly target_trades: number | null;
  readonly chart_zone: string | null;
}

export function sessionPayload(input: BacktestSessionInput): BacktestSessionPayload {
  const symbol = input.symbol?.trim().toUpperCase() ?? "";
  return {
    name: input.name.trim(),
    account_id: input.accountId,
    model_id: input.modelId,
    studied_on: input.studiedOn,
    range_from: input.rangeFrom,
    range_to: input.rangeTo,
    symbol: symbol === "" ? null : symbol,
    risk_pct: input.riskPct,
    commission_per_lot: input.commissionPerLot,
    // Keys as given: a lower-case or doubled currency is the form's to refuse, never merged here (PR 2).
    fx_rates: { ...input.fxRates },
    target_trades: input.targetTrades,
    chart_zone: input.chartZone?.trim() ? input.chartZone.trim() : null,
  };
}

export const SESSION_PROBLEMS = {
  name: "Give the session a name of up to 80 characters, on one line.",
  account: "Choose a backtest account.",
  model: "Choose a model.",
  date: "Dates must be real days between 2000 and 2100.",
  range: "The market range must end on or after its start.",
  symbol: "A symbol is up to 20 letters or digits, with no spaces.",
  risk: "Risk per trade must be more than 0% and at most 100%, with at most 2 decimals.",
  cost: "Cost per unit must be from 0 to 1,000, with at most 4 decimals.",
  rates: "Each rate is a currency like USD and a number above 0, at most 1,000,000 with at most 6 decimals; at most 10 rates.",
  target: "The sample goal is a whole number of trades from 1 to 10,000.",
  /** 0032: the chart's time zone is a named zone ("America/New_York"), or blank for your own. */
  chartZone: "Pick the chart's time zone from the list, or leave it blank for your own.",
  /** 0031: a rate is from another currency into the account's, never the account's own. */
  ownCurrency: "A rate is for another currency than the account's.",
  /** 0030: once a session has trades or imports, its rates stay as they were. */
  ratesLocked: "A session with trades keeps its currency rates.",
  /** 0031: a typed trade costed on rates the session no longer has (they changed in between). */
  ratesChanged: "This session's currency rates changed. Reload the page.",
  /** 0034 (Q200): once a session has trades or imports, its risk per trade and cost per unit stay. */
  sizingLocked: "A session with trades keeps its risk per trade and cost per unit.",
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A real calendar day, written YYYY-MM-DD, from 2000-01-01 to 2100-12-31. */
export function isSessionDate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number) as [number, number, number];
  if (y < 2000 || y > 2100) return false;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** Exactly `d` decimals or fewer, as SQL reads the number (0.1 + 0.2 is not 0.3). */
const decimals = (v: number, d: number) => Number(v.toFixed(d)) === v;
const decimals2 = (v: number) => decimals(v, 2);

/** A named time zone as 0032 checks it (0006's pattern, up to 64 characters), one the runtime knows. */
export function chartZoneOk(z: unknown): boolean {
  return typeof z === "string" && z.length <= 64 && isValidTimeZone(z);
}

/** At most 10 rates, each a three-letter currency and a number in (0, 1,000,000] with 6 decimals at most. */
export function ratesOk(r: unknown): boolean {
  if (typeof r !== "object" || r === null || Array.isArray(r)) return false;
  const entries = Object.entries(r as Record<string, unknown>);
  return (
    entries.length <= 10 &&
    entries.every(([k, v]) => /^[A-Z]{3}$/.test(k) && typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 1_000_000 && decimals(v, 6))
  );
}

/**
 * Every problem, in 0027's order; the database raises the first. With the account's currency, a rate
 * keyed on it is refused too (0031's trigger, after the shape checks).
 */
export function sessionProblems(p: BacktestSessionPayload, accountCurrency?: string): string[] {
  const out: string[] = [];
  const name = typeof p.name === "string" ? p.name.trim() : "";
  if (name.length < 1 || [...name].length > 80 || LINE_BREAK.test(name)) out.push(SESSION_PROBLEMS.name);
  if (typeof p.account_id !== "string" || !UUID.test(p.account_id)) out.push(SESSION_PROBLEMS.account);
  if (typeof p.model_id !== "string" || !UUID.test(p.model_id)) out.push(SESSION_PROBLEMS.model);
  const dates = [p.studied_on, p.range_from, p.range_to];
  if (!dates.every(isSessionDate)) out.push(SESSION_PROBLEMS.date);
  else if (p.range_to < p.range_from) out.push(SESSION_PROBLEMS.range);
  if (p.symbol !== null && (typeof p.symbol !== "string" || !/^[A-Za-z0-9._-]{1,20}$/.test(p.symbol))) out.push(SESSION_PROBLEMS.symbol);
  if (p.risk_pct !== null && !(typeof p.risk_pct === "number" && Number.isFinite(p.risk_pct) && p.risk_pct > 0 && p.risk_pct <= 100 && decimals2(p.risk_pct))) out.push(SESSION_PROBLEMS.risk);
  const c = p.commission_per_lot;
  if (c !== null && !(typeof c === "number" && Number.isFinite(c) && c >= 0 && c <= 1000 && decimals(c, 4))) out.push(SESSION_PROBLEMS.cost);
  const rates = ratesOk(p.fx_rates);
  if (!rates) out.push(SESSION_PROBLEMS.rates);
  if (p.target_trades !== null && !(typeof p.target_trades === "number" && Number.isInteger(p.target_trades) && p.target_trades >= 1 && p.target_trades <= 10000)) out.push(SESSION_PROBLEMS.target);
  if (p.chart_zone !== null && !chartZoneOk(p.chart_zone)) out.push(SESSION_PROBLEMS.chartZone);
  if (rates && accountCurrency && Object.hasOwn(p.fx_rates, accountCurrency.trim().toUpperCase())) out.push(SESSION_PROBLEMS.ownCurrency);
  return out;
}

/**
 * The currencies a session needs a rate for: every pip value currency among the instruments that isn't
 * the account's (V1.2 P0-4), in A–Z order. None when every instrument is valued in the account's currency.
 */
export function ratesNeeded(instruments: readonly { readonly pipValue: { readonly currency?: string } }[], accountCurrency: string): string[] {
  const own = accountCurrency.trim().toUpperCase();
  const set = new Set(instruments.map((i) => (i.pipValue.currency ?? "USD").trim().toUpperCase()).filter((c) => c !== own));
  return [...set].sort();
}

/**
 * The session form's rates, one typed value per currency: blank leaves the currency out; anything else
 * must be a plain number (else NaN, which `sessionProblems` refuses). Keys upper-cased; two keys that
 * differ only by case give null (refused), never merged.
 */
/**
 * One typed rate: a dot or a single comma is the decimal point ("1,27" = 1.27, as the form reads its
 * other numbers). Never a thousands separator: "1,270.5" or "1.270,5" is unreadable (NaN), so a
 * decimal comma can never silently become a rate 100 times too big (ux-review V1.2 PR 2).
 */
export function readRate(typed: string): number {
  const v = typed.trim();
  return /^[0-9]*[.,]?[0-9]+$/.test(v) ? Number(v.replace(",", ".")) : Number.NaN;
}

export function readRates(typed: Readonly<Record<string, string>>): Record<string, number> | null {
  const out: Record<string, number> = {};
  for (const [k, raw] of Object.entries(typed)) {
    const key = k.trim().toUpperCase();
    const typedValue = raw.trim();
    if (typedValue === "") continue;
    if (Object.hasOwn(out, key)) return null;
    out[key] = readRate(typedValue);
  }
  return out;
}

/**
 * Q187: a session's risk % above your Risk per trade is allowed (to test other sizing), with this
 * warning; never a refusal. Null when within it, or when either is unset.
 */
export function sessionRiskWarning(sessionRiskPct: number | null, yourRiskPct: number | null): string | null {
  if (sessionRiskPct === null || yourRiskPct === null || sessionRiskPct <= yourRiskPct) return null;
  return `${sessionRiskPct}% is above your Risk per trade (${yourRiskPct}%). It saves, and this session's trades will grade as a Rule break.`;
}
