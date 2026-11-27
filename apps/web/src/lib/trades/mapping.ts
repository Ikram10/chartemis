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
  readonly source: "manual" | "ctrader";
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
  };
}
