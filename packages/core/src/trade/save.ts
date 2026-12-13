/**
 * What a trade is saved as (`save_trade` / `import_trades`, migration 0018), and the checks the
 * database makes, in the same words and order (`trade_problem`; a PGlite test keeps them in step).
 *
 * The figures that need the instrument's pip value (gross, net, risk, R, pips, planned R) come from
 * `deriveEntry` or the import; the database recomputes what the fills decide (times, weighted entry
 * and exit, lots, commission, swap) and decides the result on R with the account's breakeven.
 */

import type { TradeFx } from "../fx/ecb";
import type { EntryDerived, EntryForm } from "./entry";
import type { Direction } from "./stop";
import { parseWallTime } from "../time/zones";

export type TradeType = "live" | "missed" | "sample";
export type RStatus = "ok" | "no-stop" | "invalid-stop" | "no-pip-value" | "missed";

export interface LegPayload {
  readonly side: "buy" | "sell";
  /** ISO instant. */
  readonly at: string;
  readonly price: number;
  readonly lots: number;
  /** Positive cost (commission and fees). */
  readonly commission: number;
  /** Positive charge; a credit is negative. */
  readonly swap: number;
  /** An imported close's de-dupe key (core `parseExport`); typed fills have none. */
  readonly dedupeKey?: string;
}

/**
 * Why the trade's (last) exit happened, as the backtest row records it (V1.2 P1, 0032): the T, L and E
 * keys exit at the target, the stop or the entry; a price typed by hand is "manual". Imports send none.
 */
export const EXIT_REASONS = ["target", "stop", "entry", "manual"] as const;
export type ExitReason = (typeof EXIT_REASONS)[number];

export interface TradePayload {
  readonly id: string;
  readonly accountId: string;
  readonly instrumentId: string;
  readonly modelId: string | null;
  readonly discretionary: boolean;
  readonly direction: Direction;
  readonly tradeType: TradeType;
  readonly noStop: boolean;
  readonly stop: number | null;
  readonly target: number | null;
  /** A missed trade's planned entry and time; null for a trade with fills (the fills decide). */
  readonly entry: number | null;
  readonly openedAt: string | null;
  readonly gross: number | null;
  readonly net: number | null;
  readonly risk: number | null;
  readonly r: number | null;
  readonly rStatus: RStatus;
  readonly plannedR: number | null;
  readonly pips: number | null;
  readonly session: string | null;
  readonly window: string | null;
  readonly legs: readonly LegPayload[];
  /** cTrader's Position ID, imports only. */
  readonly positionId?: string;
  /** The backtest session the trade belongs to (0027): required on a backtest account's new trade, never on a live one. */
  readonly backtestSessionId?: string | null;
  /**
   * The session's currency rates the trade was costed on (V1.2 P0-4, 0031): sent with every session
   * trade, so a rate changed in between is refused under the session's lock instead of saved stale.
   */
  readonly fxRates?: Readonly<Record<string, number>>;
  /** Why the last exit happened (0032); left out when unknown (imports, Add trade). */
  readonly exitReason?: ExitReason;
  /**
   * Q190 (0034): the session's running balance the trade was sized on (its starting balance plus the
   * net of the session's trades closed before this one opened). Session trades only; stored once, so
   * grading checks the risk cap on the same figure (Q183).
   */
  readonly sizedBalance?: number;
  /**
   * Q115 (0039): the ECB rate a live trade's pip value was converted at into its account's currency.
   * Live trades only (a session trade uses its session's rates); left out when no conversion is needed.
   */
  readonly fx?: TradeFx;
}

export interface TradePayloadInput {
  readonly id: string;
  readonly accountId: string;
  readonly instrumentId: string;
  readonly modelId: string | null;
  readonly discretionary: boolean;
  readonly tradeType: TradeType;
  readonly form: EntryForm;
  readonly derived: EntryDerived;
  /** The zone the form's times are written in: yours, or a backtest session's chart zone (0032). */
  readonly timeZone: string;
  /** The backtest session (0027, Q181); left out for a live account's trade. */
  readonly backtestSessionId?: string | null;
  /** The session's rates the trade was costed on (0031); sent with the session, {} when it has none. */
  readonly fxRates?: Readonly<Record<string, number>>;
  /** Why the last exit happened (0032); a missed trade has none. */
  readonly exitReason?: ExitReason | null;
  /** Q190 (0034): the session balance the trade was sized on; sent with the session only. */
  readonly sizedBalance?: number | null;
  /** Q115 (0039): the ECB rate used on a live trade; ignored on a session trade. */
  readonly fx?: TradeFx | null;
}

export function rStatusOf(derived: Pick<EntryDerived, "r" | "pipValueNeeded">, missed: boolean): RStatus {
  if (missed) return "missed";
  if (derived.r?.kind === "ok") return "ok";
  if (derived.r?.kind === "no-stop") return "no-stop";
  if (derived.r?.kind === "invalid-stop") return "invalid-stop";
  if (derived.pipValueNeeded) return "no-pip-value";
  // With nothing missing a trade has an R or one of the reasons above; anything else is a bug.
  throw new RangeError("The trade has no R and no reason for it");
}

/** A sized balance 0034 stores: at least a cent and below 1e12 (`trade_num_ok`). */
export function sizedBalanceOk(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0.01 && v < 1e12;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** The save payload for a typed trade whose form has nothing missing (`derived.missing` empty). */
export function tradePayload(input: TradePayloadInput): TradePayload {
  const { form, derived } = input;
  if (derived.missing.length) throw new RangeError(`The trade isn't ready to save: ${derived.missing.join("; ")}`);
  if (!derived.direction) throw new RangeError("The trade has no direction");
  const missed = form.missed;
  const legs: LegPayload[] = missed
    ? []
    : form.fills.flatMap((f) => {
        const at = f.time ? parseWallTime(f.time, input.timeZone) : null;
        if (!at?.ok || !(f.price && f.price > 0) || !(f.lots && f.lots > 0)) return [];
        const cost = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);
        return [{ side: f.side === "Buy" ? "buy" : "sell", at: at.at.toISOString(), price: f.price, lots: f.lots, commission: cost(f.commission) + cost(f.fee), swap: Number.isFinite(f.swap ?? 0) ? (f.swap ?? 0) : 0 } as const];
      });
  const ok = derived.r?.kind === "ok" ? derived.r : null;
  return {
    id: input.id,
    accountId: input.accountId,
    instrumentId: input.instrumentId,
    modelId: input.modelId,
    discretionary: input.discretionary,
    direction: derived.direction,
    tradeType: missed ? "missed" : input.tradeType === "missed" ? "live" : input.tradeType,
    noStop: form.noStop,
    stop: form.noStop ? null : form.stop,
    target: form.target,
    entry: missed ? derived.entry : null,
    openedAt: missed ? (derived.openedAt?.toISOString() ?? null) : null,
    gross: missed ? null : derived.gross,
    net: missed ? null : derived.net,
    risk: ok ? ok.risk : null,
    r: ok ? ok.r : null,
    rStatus: rStatusOf(derived, missed),
    plannedR: derived.plannedR,
    pips: missed ? null : derived.grossPips,
    session: derived.session,
    window: derived.window,
    legs,
    ...(input.backtestSessionId ? { backtestSessionId: input.backtestSessionId, fxRates: { ...(input.fxRates ?? {}) } } : {}),
    ...(input.backtestSessionId && sizedBalanceOk(input.sizedBalance) ? { sizedBalance: cents(input.sizedBalance) } : {}),
    ...(input.exitReason && !missed ? { exitReason: input.exitReason } : {}),
    ...(input.fx && !missed && !input.backtestSessionId ? { fx: { ...input.fx } } : {}),
  };
}

/** Every problem the database would refuse, in its words and order; the first is what it says. */
export function tradeProblems(p: TradePayload): string[] {
  const problems: string[] = [];
  const missed = p.tradeType === "missed";
  const sign = p.direction === "long" ? 1 : -1;
  const openSide = p.direction === "long" ? "buy" : "sell";
  // An imported trade (it carries its position) may wait for its model until it is graded (0019).
  if (p.modelId === null && !p.discretionary && p.positionId === undefined) problems.push("Pick a model, or mark the trade discretionary.");
  let entry: number | null = null;
  if (missed) {
    if (p.legs.length > 0) return [...problems, "A missed trade has no fills."];
    if (p.entry === null || !(p.entry > 0) || p.openedAt === null) return [...problems, "A missed trade needs its planned entry and time."];
    entry = p.entry;
  } else {
    const byTime = [...p.legs].map((l, i) => ({ l, i })).sort((a, b) => Date.parse(a.l.at) - Date.parse(b.l.at) || a.i - b.i);
    const opening = p.legs.filter((l) => l.side === openSide);
    const closing = p.legs.filter((l) => l.side !== openSide);
    if (!opening.length || !closing.length || byTime[0]?.l.side !== openSide) return [...problems, "A trade needs an entry fill and an exit fill, the entry first."];
    const openLots = opening.reduce((a, l) => a + l.lots, 0);
    const closeLots = closing.reduce((a, l) => a + l.lots, 0);
    if (Math.abs(openLots - closeLots) > 1e-9) return [...problems, "Exit lots must equal entry lots."];
    entry = opening.reduce((a, l) => a + l.price * l.lots, 0) / openLots;
  }
  if (!p.noStop) {
    if (p.stop === null) return [...problems, "Enter a stop, or tick No stop."];
    if ((entry - p.stop) * sign <= 1e-9) return [...problems, "The stop must be on the loss side of the entry."];
  }
  if (p.target !== null && (p.target - entry) * sign <= 1e-9) return [...problems, "The target must be on the profit side of the entry."];
  if (missed) {
    if (p.gross !== null || p.net !== null || p.r !== null || p.risk !== null || p.pips !== null || p.rStatus !== "missed") problems.push("A missed trade has no result.");
    return problems;
  }
  if (p.noStop !== (p.rStatus === "no-stop") || p.rStatus === "invalid-stop" || p.rStatus === "missed") return [...problems, "The R status must match the stop."];
  const costs = p.legs.reduce((a, l) => a + l.commission + l.swap, 0);
  if (p.gross === null || p.net === null || Math.abs(p.net - (p.gross - costs)) > 0.005) return [...problems, "Net must equal gross minus commission and swap."];
  if (p.rStatus === "ok") {
    if (p.risk === null || !(p.risk > 0) || p.r === null || Math.abs(p.r - p.net / p.risk) > 1e-6) problems.push("R must equal net ÷ risk.");
  } else if (p.r !== null || p.risk !== null) problems.push("A trade with no usable stop has no R.");
  return problems;
}
