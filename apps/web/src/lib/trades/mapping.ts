import type { RatingView } from "@/lib/grading/view";
import type { Tables } from "@/lib/supabase/database.types";

export type TradeDbRow = Tables<"trades">;

/** One trade as the Trades table shows it. */
export interface TradeListRow {
  readonly id: string;
  readonly accountId: string;
  readonly symbol: string;
  readonly direction: "long" | "short";
  readonly tradeType: "live" | "missed" | "sample";
  /** ISO instant. */
  readonly openedAt: string;
  readonly modelName: string | null;
  readonly discretionary: boolean;
  readonly window: string | null;
  readonly net: number | null;
  /** Null with no R (No stop, or a pip value in another currency): never shown as 0R. */
  readonly r: number | null;
  readonly rStatus: "ok" | "no-stop" | "invalid-stop" | "no-pip-value" | "missed";
  readonly result: "win" | "breakeven" | "loss" | null;
  /** Absent where not read (the list from the history). */
  readonly source?: "manual" | "ctrader";
  readonly stop: number | null;
  readonly entry: number;
  /** ISO instant; null on a missed trade. */
  readonly closedAt: string | null;
  readonly gross: number | null;
  readonly commission: number;
  readonly swap: number;
  readonly lots: number | null;
  readonly pips: number | null;
  readonly instrumentId: string;
  /**
   * The instrument's size unit and price step ("lot", "pip" unless it says otherwise, V1.2 P0-2), where
   * read: screens that mix instruments never add sizes or steps across different ones.
   */
  readonly sizeUnit?: string;
  readonly stepName?: string;
  /** The stored grade's rating (4C-ii); null when not graded; undefined where not read. A discretionary trade graded with no model has none. */
  readonly rating?: RatingView | null;
  /** Graded (a discretionary trade with no model is graded but has no rating). */
  readonly graded?: boolean;
  /** First setup tag value on the stored grade (P1-5 quick search & display). */
  readonly setupTag?: string | null;
  /** All tag values on the stored grade (P1-5 quick search). */
  readonly tagValues?: readonly string[];
  /** A note's text where the row carries it (the lab); the live table asks the server instead (`searchTradeNotes`). */
  readonly noteText?: string | null;
  /** Where the stop came from (0037) and the revision read, for Confirm all shown; absent where not read. */
  readonly stopSource?: string | null;
  readonly rev?: number;
}

/** Why a trade has no usable stop, for the No stop flag; one helper for the table and the trade page. */
export function noStopReason(rStatus: TradeListRow["rStatus"], stop: number | null, entry: number | null): "no-stop" | "stop-equals-entry" | "stop-on-profit-side" {
  if (rStatus !== "invalid-stop") return "no-stop";
  return stop !== null && entry !== null && Math.abs(stop - entry) < 1e-9 ? "stop-equals-entry" : "stop-on-profit-side";
}

const one = <T extends string>(v: string, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

export function tradeFromRow(row: TradeDbRow, modelName: string | null): TradeListRow {
  return {
    id: row.id,
    accountId: row.account_id,
    symbol: row.symbol,
    direction: row.direction === "short" ? "short" : "long",
    tradeType: one(row.trade_type, ["live", "missed", "sample"], "live"),
    openedAt: row.opened_at,
    modelName,
    discretionary: row.discretionary,
    window: row.window,
    net: row.net,
    r: row.r,
    rStatus: one(row.r_status, ["ok", "no-stop", "invalid-stop", "no-pip-value", "missed"], "no-stop"),
    result: row.result === "win" || row.result === "breakeven" || row.result === "loss" ? row.result : null,
    source: row.source === "ctrader" ? "ctrader" : "manual",
    stop: row.stop,
    entry: row.entry,
    closedAt: row.closed_at,
    gross: row.gross,
    commission: row.commission,
    swap: row.swap,
    lots: row.lots,
    pips: row.pips,
    instrumentId: row.instrument_id,
    stopSource: row.stop_source,
    rev: row.rev,
  };
}
