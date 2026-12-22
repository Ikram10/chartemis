import "server-only";
import { accountLedger, balanceAtStep, ledgerSteps, type Ledger, type LedgerInput, type LedgerStep, type StatTrade } from "@chartemis/core";
import type { AccountForm } from "@/lib/accounts/model";
import { createClient } from "@/lib/supabase/server";

/**
 * Each account's realised ledger (core `accountLedger`, Q81 and Q86) and its closed live trades for
 * the Dashboard's figures (core `stats/`). Reads only; the caller must have checked the user. Missed and
 * sample trades never reach a figure.
 */

export interface AccountTrades {
  readonly ledger: Ledger;
  /** Every event's balance in order, up to now (the realised equity path, for the drawdown rule). */
  readonly steps: readonly LedgerStep[];
  /**
   * The realised balance just before an instant (payouts and resets dated earlier counted, Q81/Q86):
   * the opening balance of a period that starts with a trade closing then (5B-ii).
   */
  readonly balanceBefore: (at: Date) => number;
  /** The realised balance just after an instant (every event at or before it counted). */
  readonly balanceAt: (at: Date) => number;
  /** The last reset at or before an instant (the start of its date), or null. */
  readonly lastResetBy: (at: Date) => Date | null;
  /** Every closed live trade (a reset drops trades from limits, not from the journal), for statistics; R is null with no R (never 0R). */
  readonly trades: readonly (StatTrade & { readonly day: string })[];
}

/** At most this many closed trades (and transactions) are read for the figures until Phase 5 aggregates them. */
const MAX_ROWS = 5000;
/** PostgREST returns at most 1000 rows a request (`max_rows`), so reads go page by page. */
const PAGE = 1000;

/** Closed trades behind a balance: every one is needed, so as many as the figures read. */
export const MAX_LEDGER = 20_000;

/** Every row of a query, page by page in its stable order; null on a failed read or past `max`. */
export async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, max = MAX_ROWS): Promise<T[] | null> {
  const rows: T[] = [];
  for (let from = 0; from <= max; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error || !data) return null;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
  return null;
}

/**
 * Not cached itself (its arguments are an array and a Date, so `cache` would never hit): the
 * Dashboard calls it once per request through its own cache. Throws on a failed read.
 */
export async function loadAccountTrades(accounts: readonly AccountForm[], timeZone: string, now: Date): Promise<ReadonlyMap<string, AccountTrades>> {
  const ids = accounts.map((a) => a.id);
  if (!ids.length) return new Map();
  const supabase = await createClient();
  const [trades, txs] = await Promise.all([
    readAll((from, to) =>
      supabase
        .from("trades")
        .select("id, account_id, opened_at, closed_at, net, gross, commission, swap, r, risk, lots, pips, direction, planned_r")
        .in("account_id", ids)
        .is("archived_at", null)
        .eq("trade_type", "live")
        .not("closed_at", "is", null)
        .order("closed_at")
        .order("id")
        .range(from, to),
      MAX_LEDGER,
    ),
    readAll((from, to) => supabase.from("prop_transactions").select("id, account_id, kind, amount, occurred_on").in("account_id", ids).order("id").range(from, to)),
  ]);
  if (!trades || !txs) throw new Error("Could not read your trades");
  const kindOf = (k: string) => {
    if (k === "fee" || k === "reset" || k === "payout") return k;
    throw new Error("Could not read your trades");
  };
  const out = new Map<string, AccountTrades>();
  for (const account of accounts) {
    const rows = trades.filter((t) => t.account_id === account.id);
    const input: LedgerInput = {
      start: account.baseBalance,
      trades: rows.map((t) => ({ tradeType: "live" as const, openedAt: new Date(t.opened_at), closedAt: new Date(t.closed_at!), net: t.net })),
      transactions: txs.filter((x) => x.account_id === account.id).map((x) => ({ kind: kindOf(x.kind), amount: x.amount, date: x.occurred_on })),
      now,
      timeZone,
      dayReset: account.rules.dailyLoss ? { time: account.rules.dailyLoss.resetTime, zone: account.rules.dailyLoss.resetZone } : null,
    };
    const ledger = accountLedger(input);
    // Computed once and looked up by binary search: never a ledger per trade (20,000 trades).
    const steps = ledgerSteps(input);
    const resets = steps.filter((x) => x.kind === "reset").map((x) => x.at);
    out.set(account.id, {
      ledger,
      steps,
      balanceBefore: (at) => balanceAtStep(steps, input.start, at.getTime() - 1),
      balanceAt: (at) => balanceAtStep(steps, input.start, at.getTime()),
      lastResetBy: (at) => {
        const r = resets.filter((x) => x <= at.getTime()).at(-1);
        return r === undefined ? null : new Date(r);
      },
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
}
