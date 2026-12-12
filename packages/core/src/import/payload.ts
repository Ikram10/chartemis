/**
 * A parsed cTrader position as `import_trades` saves it (Phase 4B-ii). The figures come from the
 * file (each close's profit, commission and swap) and R from the stop through `computeR`, as for a
 * typed trade:
 * - risk uses the pip value at entry; profit is the file's (cTrader already converts each close);
 * - a pip value in another currency than the account's gives no R (Q115), and the file's P&L is kept,
 *   unless the import is into a backtest session with a fixed rate for that currency (Q199, Ikram
 *   9 Dec 2026): then risk uses the session's rate, as a typed session trade does (V1.2 P0-4); on a
 *   live account, the ECB rate before it opened (Q115 reopened, 0039), stored on the trade as `fx`;
 * - an import into a session also sends the session's rates (compared under its lock, 0034) and the
 *   session balance each position opened on (Q190, `sizedBalance`);
 * - the stop is the file's when given, the one typed on the preview when the file's was moved, or
 *   none (No stop, no R);
 * - commission and swap ride on the closes (the file signs a charge negative; here a charge is
 *   positive); the entry fill carries none.
 */

import type { TradeFx } from "../fx/ecb";
import type { Instrument, TradingSettings } from "../settings/types";
import { deriveSession, deriveWindow } from "../trade/derive";
import { pipValueFor, type CurrencyRates } from "../trade/pip";
import { computeR } from "../trade/r";
import { sizedBalanceOk, type LegPayload, type TradePayload } from "../trade/save";
import type { ImportTrade } from "./ctrader";

export interface ImportPayloadInput {
  readonly id: string;
  readonly accountId: string;
  readonly accountCurrency: string;
  readonly instrument: Pick<Instrument, "id" | "symbol" | "pipSize" | "pipValue">;
  readonly settings: Pick<TradingSettings, "timeZone" | "anchorZone" | "sessions" | "executionWindows">;
  readonly trade: ImportTrade;
  /** The stop to save: the file's, the typed initial stop, or null for none (No stop). */
  readonly stop: number | null;
  /** The target to save (the file's take profit, or a hand-set one kept on a merge). */
  readonly target: number | null;
  /**
   * A backtest session's import (Q199, Q190): its fixed rates (pip values in another currency use
   * them) and the session balance before this position opened. Left out on a live account.
   */
  readonly session?: { readonly rates: CurrencyRates; readonly sizedBalance: number | null } | null;
  /**
   * Q115 (0039): on a live account, the ECB rate before this position opened, when its pip value is in
   * another currency; risk (and so R) uses it, and it is stored on the trade. Ignored in a session.
   */
  readonly fx?: TradeFx | null;
}

export type ImportTradePayload = TradePayload & { readonly positionId: string };

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

export function importPayload(input: ImportPayloadInput): ImportTradePayload {
  const { trade, instrument } = input;
  const sign = trade.direction === "long" ? 1 : -1;
  const closeSide = trade.direction === "long" ? "sell" : "buy";
  const legs: LegPayload[] = [
    { side: trade.direction === "long" ? "buy" : "sell", at: trade.openAt.toISOString(), price: trade.entry, lots: round(trade.lots, 8), commission: 0, swap: 0 },
    ...trade.closes.map((c) => ({
      side: closeSide,
      at: c.closeAt.toISOString(),
      price: c.closePrice,
      lots: c.volume,
      // The file signs a charge negative; a commission is never a credit.
      commission: round(Math.max(0, -c.commission), 2),
      swap: round(-c.swap, 2),
      dedupeKey: c.key,
    }) as const),
  ];
  const commission = legs.reduce((a, l) => a + l.commission, 0);
  const swap = legs.reduce((a, l) => a + l.swap, 0);
  const gross = round(trade.gross, 2);
  const net = round(gross - commission - swap, 2);
  const quoteDivided = instrument.pipValue.kind === "quoteDivided";
  // Q115: null when the pip value is in another currency with no rate (a live account has none).
  const fx = input.session ? null : (input.fx ?? null);
  const rates = input.session?.rates ?? (fx ? { [fx.from]: fx.rate } : undefined);
  const pipValue = pipValueFor(instrument, input.accountCurrency, quoteDivided ? trade.entry : undefined, rates);
  const r =
    input.stop !== null && pipValue !== null
      ? computeR({ direction: trade.direction, entry: trade.entry, stop: input.stop, lots: trade.lots, pipSize: instrument.pipSize, pipValuePerLot: pipValue, grossPnl: gross, commission, swap })
      : null;
  const ok = r?.kind === "ok" ? r : null;
  const noStop = input.stop === null;
  const target = input.target !== null && (input.target - trade.entry) * sign > 0 ? input.target : null;
  const plannedR = target !== null && input.stop !== null && (trade.entry - input.stop) * sign > 0 ? Math.abs(target - trade.entry) / Math.abs(trade.entry - input.stop) : null;
  const pips = trade.closes.reduce((a, c) => a + ((sign * (c.closePrice - trade.entry)) / instrument.pipSize) * c.volume, 0) / trade.lots;
  return {
    id: input.id,
    accountId: input.accountId,
    instrumentId: instrument.id,
    // A file names no model: it waits for grading (4C; migration 0019).
    modelId: null,
    discretionary: false,
    direction: trade.direction,
    tradeType: "live",
    noStop,
    stop: input.stop,
    target,
    entry: null,
    openedAt: null,
    gross,
    net,
    risk: ok ? ok.risk : null,
    r: ok ? net / ok.risk : null,
    rStatus: noStop ? "no-stop" : ok ? "ok" : pipValue === null ? "no-pip-value" : "invalid-stop",
    plannedR,
    pips,
    session: deriveSession(trade.openAt, input.settings),
    window: deriveWindow(trade.openAt, input.settings),
    legs,
    positionId: trade.positionId,
    ...(input.session ? { fxRates: { ...input.session.rates } } : {}),
    ...(input.session && sizedBalanceOk(input.session.sizedBalance) ? { sizedBalance: Math.round(input.session.sizedBalance * 100) / 100 } : {}),
    ...(fx ? { fx: { ...fx } } : {}),
  };
}
