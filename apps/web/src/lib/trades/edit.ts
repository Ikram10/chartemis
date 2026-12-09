/**
 * Edit a live trade you typed (roadmap P0-1, 9 Dec 2026): the stored trade back in Add trade's form.
 * Pure: the edit page reads the rows, this turns them into a `TradeForm`, or says why the
 * trade can't be edited here. save_trade (0018/0019) takes the edit with the trade's rev.
 */
import { toWallTime } from "@chartemis/core";
import { EMPTY_FORM, type Fill, type TradeForm } from "@/components/entry/entry-context";
import { splitTime } from "@/components/entry/fill-time";

export interface EditTradeRow {
  readonly id: string;
  readonly account_id: string;
  readonly instrument_id: string;
  readonly model_id: string | null;
  readonly discretionary: boolean;
  readonly direction: string;
  readonly trade_type: string;
  readonly source: string;
  readonly backtest_session_id: string | null;
  readonly no_stop: boolean;
  readonly stop: number | null;
  readonly target: number | null;
  readonly entry: number;
  readonly opened_at: string;
}

export interface EditLegRow {
  readonly side: string;
  readonly at: string;
  readonly price: number;
  readonly lots: number;
  readonly commission: number;
  readonly swap: number;
}

/** Why a trade can't be edited on this screen; each comes with the way that does change it. */
export type NotEditable = "imported" | "backtest" | "long-hold" | "sample";

export const NOT_EDITABLE_WORDS: Record<NotEditable, string> = {
  imported: "An imported trade keeps the fills from its file. Its stop can be set when you grade it; to change anything else, remove it and import the file again.",
  backtest: "A backtest trade is changed from its session: remove it there and log it again.",
  "long-hold": "This trade's fills span more than two days, which the form can't hold. Remove it and add it again.",
  sample: "A sample trade can't be changed.",
};

/** "08:42:00" → "08:42": the form shows minutes unless the seconds say something. */
const tidy = (wall: string) => (wall.endsWith(":00") ? wall.slice(0, -3) : wall);

export function editableReason(row: Pick<EditTradeRow, "source" | "backtest_session_id" | "trade_type">): NotEditable | null {
  if (row.backtest_session_id) return "backtest";
  if (row.source !== "manual") return "imported";
  if (row.trade_type === "sample") return "sample";
  return null;
}

/**
 * The stored trade as Add trade's form, in `timeZone`. The legs keep their order; a leg's commission
 * already holds any fee (tradePayload adds them), so the fee column starts at 0. The form types a date
 * once with a "next day" switch, so fills over more than two calendar days can't be shown.
 */
export function formOfTrade(row: EditTradeRow, legs: readonly EditLegRow[], timeZone: string): { readonly ok: true; readonly form: TradeForm } | { readonly ok: false; readonly reason: NotEditable } {
  const reason = editableReason(row);
  if (reason) return { ok: false, reason };
  const base = {
    ...EMPTY_FORM,
    accountId: row.account_id,
    pair: row.instrument_id,
    model: row.model_id,
    discretionary: row.discretionary,
    backtestSessionId: null,
    noStop: row.no_stop,
    stop: row.no_stop ? null : row.stop,
    target: row.target,
  };
  const side = row.direction === "short" ? "Sell" : "Buy";
  if (row.trade_type === "missed") {
    return { ok: true, form: { ...base, missed: true, planned: { time: tidy(toWallTime(new Date(row.opened_at), timeZone)), side, entry: row.entry } } };
  }
  const fills: Fill[] = legs.map((l) => ({
    time: tidy(toWallTime(new Date(l.at), timeZone)),
    side: l.side === "sell" ? "Sell" : "Buy",
    price: l.price,
    lots: l.lots,
    commission: l.commission,
    fee: 0,
    swap: l.swap,
  }));
  const days = [...new Set(fills.map((f) => splitTime(f.time).date))].sort();
  if (days.length > 2 || (days.length === 2 && nextDay(days[0]!) !== days[1])) return { ok: false, reason: "long-hold" };
  return { ok: true, form: { ...base, missed: false, fills } };
}

function nextDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}
