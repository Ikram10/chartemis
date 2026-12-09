import "server-only";
import { dateKeyIn, isValidTimeZone, zonedWallTimeToUtc, type CurrencyRates, type Instrument, type TradingSettings } from "@chartemis/core";
import { loadAccount } from "@/lib/accounts/data";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import type { EquityEvent } from "@/lib/grading/equity";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { readAll } from "@/lib/trades/ledger";
import type { LiveSession } from "./data";
import { rangeLabel } from "./view";
import { matchInstrumentSymbol } from "./symbol-match";
import { stopDistancesBySymbol } from "@/components/backtest/price-entry";

/**
 * What the workbench's entry row needs (Phase 6B-ii), read on the server: the session's account (its
 * currency, base balance and the closes and transactions that make its balance before each trade),
 * your instruments and settings, and the date the next row starts on. The row sizes a trade on the
 * balance just before it opens, as grading checks it (Q183); the save works it out again here.
 */
export interface WorkbenchData {
  readonly sessionId: string;
  readonly accountCurrency: string;
  readonly moneySymbol: string;
  readonly baseBalance: number;
  /** The account's closed trades (at their close) and transactions (at the start of their date). */
  readonly events: readonly EquityEvent[];
  /** Your active instruments; the session's symbol first when it has one. */
  readonly instruments: readonly Instrument[];
  readonly defaultSymbol: string | null;
  readonly settings: TradingSettings;
  readonly riskCapPct: number | null;
  /** The session's sizing: risk %, the cost override and its currency rates (V1.2 P0-3/P0-4). */
  readonly sizing: { readonly riskPct: number | null; readonly commissionPerLot: number | null; readonly rates: CurrencyRates };
  readonly range: { readonly from: string; readonly to: string; readonly label: string };
  /** The market date the first row starts on: the session's latest trade, else the range's start. */
  readonly startDate: string;
  /** The session's trades' open instants (ms), so a save can name its trade number in replay order. */
  readonly opens: readonly number[];
  /** The zone the chart shows (0032), when it is one this runtime reads; null = yours. */
  readonly chartZone: string | null;
  /** Blocked only for want of an instrument: the workbench offers Add an instrument. */
  readonly needsInstrument: boolean;
  /** Why the row can't save here, or null. */
  readonly blocked: string | null;
  /** The session's trades' stop distances (|entry − stop|, in price) per symbol, for the stop-size check (V1.2 P2). */
  readonly stopDistances: Readonly<Record<string, readonly number[]>>;
}


type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The account's balance events (Q81, Q86): live closed trades at their close, transactions at the start of their date. */
export async function accountEvents(supabase: Supabase, accountId: string, timeZone: string): Promise<EquityEvent[] | null> {
  const [trades, txs] = await Promise.all([
    readAll<{ closed_at: string | null; net: number | null }>((from, to) =>
      supabase.from("trades").select("closed_at, net").eq("account_id", accountId).is("archived_at", null).eq("trade_type", "live").not("closed_at", "is", null).order("closed_at").order("id").range(from, to),
    ),
    readAll<{ kind: string; amount: number; occurred_on: string }>((from, to) => supabase.from("prop_transactions").select("kind, amount, occurred_on").eq("account_id", accountId).order("id").range(from, to)),
  ]);
  if (!trades || !txs) return null;
  const events: EquityEvent[] = [];
  for (const t of trades) if (t.closed_at && t.net !== null) events.push({ at: new Date(t.closed_at).getTime(), kind: "trade", amount: t.net });
  for (const x of txs) {
    const [y, m, d] = x.occurred_on.split("-").map(Number) as [number, number, number];
    events.push({ at: zonedWallTimeToUtc(y, m, d, 0, 0, timeZone).getTime(), kind: x.kind === "payout" || x.kind === "reset" ? x.kind : "fee", amount: x.amount });
  }
  return events;
}

export async function loadWorkbench(session: LiveSession, openedAts: readonly string[]): Promise<WorkbenchData | null> {
  const lastOpenedAt = openedAts.at(-1) ?? null;
  const [account, saved, supabase] = await Promise.all([loadAccount(session.accountId), loadTradingSettings(`/backtest/${session.id}`), createClient()]);
  if (!account) return null;
  const settings = settingsOrEmpty(saved);
  const [events, stops] = await Promise.all([
    accountEvents(supabase, account.id, settings.timeZone),
    // A failed read only turns the stop check back to its 5% rule.
    readAll<{ symbol: string; entry: number | null; stop: number | null }>((from, to) =>
      supabase.from("trades").select("symbol, entry, stop").eq("backtest_session_id", session.id).is("archived_at", null).eq("trade_type", "live").not("stop", "is", null).order("id").range(from, to),
    ),
  ]);
  const instruments = saved.instruments.filter((i) => !i.archived);
  // A pair stored another way ("eur/usd") still names its instrument (V1.2 P2).
  const pair = session.symbol ? matchInstrumentSymbol(session.symbol, instruments) : null;
  const first = pair ? instruments.filter((i) => i.symbol === pair) : [];
  const blocked = !saved.settings
    ? "Set your time zone and sessions first (Settings → Sessions & windows), so your times are read right."
    : account.status !== "active"
      ? "This account is archived. Restore it to add trades."
      : !instruments.length
        ? "Add an instrument first: the pair you replay."
        : events === null
          ? "The account's balance couldn't be read just now. Reload to try again."
          : null;
  // The row's times are as the chart shows them (0032); a zone this runtime can't read falls back to yours.
  const chartZone = session.chartZone && isValidTimeZone(session.chartZone) ? session.chartZone : null;
  const startDate = lastOpenedAt ? dateKeyIn(new Date(lastOpenedAt), chartZone ?? settings.timeZone) : session.rangeFrom;
  return {
    sessionId: session.id,
    accountCurrency: account.currency,
    moneySymbol: CURRENCY_SYMBOL[account.currency],
    baseBalance: account.baseBalance,
    events: events ?? [],
    // Whole instruments: the row sizes on the size step and costs on the instrument's own costs (P0-2/P0-3).
    instruments: [...first, ...instruments.filter((i) => !first.includes(i))],
    defaultSymbol: first.length ? pair : null,
    settings,
    riskCapPct: settings.risk.maxRiskPct,
    sizing: { riskPct: session.riskPct, commissionPerLot: session.commissionPerLot, rates: session.fxRates },
    range: { from: session.rangeFrom, to: session.rangeTo, label: rangeLabel(session.rangeFrom, session.rangeTo) },
    startDate,
    opens: openedAts.map((o) => new Date(o).getTime()),
    chartZone,
    blocked,
    stopDistances: stopDistancesBySymbol(stops ?? []),
    needsInstrument: !!saved.settings && account.status === "active" && !instruments.length,
  };
}
