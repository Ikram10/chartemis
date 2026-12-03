import { sessionPayload, type BacktestSessionPayload } from "@chartemis/core";
import { isUuid } from "@/lib/trades/input";

/**
 * The New session form as the browser sends it: every field a string (numbers as typed). Rebuilt here
 * field by field; anything not a string is unreadable (null). Blank optional numbers are null; a
 * number that doesn't read stays NaN, so core `sessionProblems` names the field.
 */
export interface SessionFormValues {
  readonly name: string;
  readonly accountId: string;
  readonly modelId: string;
  readonly studiedOn: string;
  readonly rangeFrom: string;
  readonly rangeTo: string;
  readonly symbol: string;
  readonly riskPct: string;
  readonly commissionPerLot: string;
  readonly targetTrades: string;
}

const KEYS: readonly (keyof SessionFormValues)[] = ["name", "accountId", "modelId", "studiedOn", "rangeFrom", "rangeTo", "symbol", "riskPct", "commissionPerLot", "targetTrades"];

/** A number as typed: blank = null; a comma reads as a decimal point; anything else NaN. */
export const readNumber = (s: string): number | null => {
  const t = s.trim().replace(",", ".");
  if (t === "") return null;
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
};

export function parseSessionForm(v: unknown): SessionFormValues | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!KEYS.every((k) => typeof o[k] === "string" && (o[k] as string).length <= 200)) return null;
  return Object.fromEntries(KEYS.map((k) => [k, o[k]])) as unknown as SessionFormValues;
}

/** The payload 0027 takes, from the form. Cost per lot blank = 0. */
export function sessionPayloadOf(f: SessionFormValues): BacktestSessionPayload {
  return sessionPayload({
    name: f.name,
    accountId: f.accountId,
    modelId: f.modelId,
    studiedOn: f.studiedOn.trim(),
    rangeFrom: f.rangeFrom.trim(),
    rangeTo: f.rangeTo.trim(),
    symbol: f.symbol,
    riskPct: readNumber(f.riskPct),
    commissionPerLot: readNumber(f.commissionPerLot) ?? 0,
    targetTrades: readNumber(f.targetTrades),
  });
}

export { isUuid };

/** A backtest account type: the one test used everywhere (0017 keeps `is_backtest` and the category in step). */
export const isBacktestType = (t: { readonly isBacktest: boolean; readonly category?: string | null }): boolean => t.isBacktest || t.category === "backtest";
