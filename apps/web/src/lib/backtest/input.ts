import { readRates, sessionPayload, type BacktestSessionPayload } from "@chartemis/core";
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
  /** The zone the chart shows (V1.2 P1, 0032), the workbench's times read in it; blank = yours. */
  readonly chartZone: string;
  /** A rate into the account's currency per foreign currency, as typed (V1.2 P0-4); blank = none. */
  readonly rates: Readonly<Record<string, string>>;
}

const KEYS: readonly (keyof SessionFormValues)[] = ["name", "accountId", "modelId", "studiedOn", "rangeFrom", "rangeTo", "symbol", "riskPct", "commissionPerLot", "targetTrades", "chartZone"];

/** A number as typed: blank = null; a comma reads as a decimal point; anything else NaN. */
export const readNumber = (s: string): number | null => {
  const t = s.trim().replace(",", ".");
  if (t === "") return null;
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
};

export function parseSessionForm(v: unknown): SessionFormValues | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  // A tab loaded before the chart zone existed sends none: read as blank (yours), the zone it showed.
  if (o.chartZone === undefined) o.chartZone = "";
  if (!KEYS.every((k) => typeof o[k] === "string" && (o[k] as string).length <= 200)) return null;
  const rates = parseRates(o.rates);
  if (!rates) return null;
  return { ...(Object.fromEntries(KEYS.map((k) => [k, o[k]])) as unknown as Omit<SessionFormValues, "rates">), rates };
}

/** The typed rates: at most 12, each a short key and a short string; else unreadable (null). */
function parseRates(v: unknown): Record<string, string> | null {
  // Required: a form from a tab loaded before rates existed would otherwise clear a session's rates.
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const entries = Object.entries(v as Record<string, unknown>);
  if (entries.length > 12 || !entries.every(([k, x]) => k.length <= 10 && typeof x === "string" && x.length <= 40)) return null;
  return Object.fromEntries(entries) as Record<string, string>;
}

/** The payload 0027/0030 take, from the form. Cost per unit blank = each instrument's own costs (V1.2 P0-3). */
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
    commissionPerLot: readNumber(f.commissionPerLot),
    // Two keys that differ only by case can't be told apart: refused as a bad rate, never merged.
    fxRates: readRates(f.rates) ?? { "?": Number.NaN },
    targetTrades: readNumber(f.targetTrades),
    chartZone: f.chartZone.trim() || null,
  });
}

export { isUuid };

export { isBacktestType } from "@/lib/accounts/selection";
