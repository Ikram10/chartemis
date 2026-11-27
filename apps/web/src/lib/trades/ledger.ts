import "server-only";
import { accountLedger, type Ledger, type StatTrade } from "@chartemis/core";
import { cache } from "react";
import type { AccountForm } from "@/lib/accounts/model";
import { createClient } from "@/lib/supabase/server";

/**
 * Each account's realised ledger (core `accountLedger`, Q81 and Q86) and its closed live trades for
 * the Dashboard's figures (core `stats/`). Reads only; the caller has checked the user. Missed and
 * sample trades never reach a figure.
 */

export interface AccountTrades {
  readonly ledger: Ledger;
  /** Every closed live trade (a reset drops trades from limits, not from the journal), for statistics; R is null with no R (never 0R). */
  readonly trades: readonly (StatTrade & { readonly day: string })[];
}

/** At most this many closed trades per account are read for the figures until Phase 5 pages them. */
const MAX_TRADES = 5000;

export const loadAccountTrades = cache(async (accounts: readonly AccountForm[], timeZone: string, now: Date): Promise<ReadonlyMap<string, AccountTrades>> => {
  const ids = accounts.map((a) => a.id);
  if (!ids.length) return new Map();
  const supabase = await createClient();
  const [trades, txs] = await Promise.all([
    supabase
      .from("trades")
      .select("account_id, trade_type, opened_at, closed_at, net, gross, commission, swap, r, risk, lots, pips, direction, planned_r")
      .in("account_id", ids)
      .is("archived_at", null)
      .eq("trade_type", "live")
      .not("closed_at", "is", null)
      .order("closed_at")
      .order("id")
      .limit(MAX_TRADES),
    supabase.from("prop_transactions").select("account_id, kind, amount, occurred_on").in("account_id", ids).limit(MAX_TRADES),
  ]);
  if (trades.error || !trades.data || txs.error || !txs.data) throw new Error("Could not read your trades");
  if (trades.data.length >= MAX_TRADES) throw new Error("Too many trades to read at once");
  const out = new Map<string, AccountTrades>();
  for (const account of accounts) {
    const rows = trades.data.filter((t) => t.account_id === account.id);
    const ledger = accountLedger({
      start: account.baseBalance,
      trades: rows.map((t) => ({ tradeType: "live" as const, closedAt: new Date(t.closed_at!), net: t.net })),
      transactions: txs.data
        .filter((x) => x.account_id === account.id)
        .map((x) => ({ kind: x.kind === "payout" ? ("payout" as const) : x.kind === "reset" ? ("reset" as const) : ("fee" as const), amount: x.amount, date: x.occurred_on })),
      now,
      timeZone,
      dayReset: account.rules.dailyLoss ? { time: account.rules.dailyLoss.resetTime, zone: account.rules.dailyLoss.resetZone } : null,
    });
    out.set(account.id, {
      ledger,
      trades: rows
        .filter((t) => new Date(t.closed_at!).getTime() <= now.getTime())
        .map((t) => ({
          r: t.r,
          risk: t.risk,
          net: t.net ?? 0,
          gross: t.gross ?? 0,
          commission: t.commission,
          swap: t.swap,
          lots: t.lots ?? 0,
          pips: t.pips ?? 0,
          direction: t.direction === "short" ? ("short" as const) : ("long" as const),
          openedAt: new Date(t.opened_at),
          closedAt: new Date(t.closed_at!),
          plannedR: t.planned_r,
          day: new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t.closed_at!)),
        })),
    });
  }
  return out;
});
