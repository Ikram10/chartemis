import "server-only";
import { dateKeyIn, isValidTimeZone, type CurrencyRates, type Instrument, type TradingSettings } from "@chartemis/core";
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
 * currency and base balance) and the session's own closes, which make its running balance before each
 * trade (Q190), your instruments and settings, and the date the next row starts on. The row sizes a
 * trade on that balance; the save works it out again and stores it, and grading checks it (Q183).
 */
export interface WorkbenchData {
  readonly sessionId: string;
  readonly accountCurrency: string;
  readonly moneySymbol: string;
  readonly baseBalance: number;
  /** The session's own closed trades, at their close (Q190: it sizes on its own running balance). */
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

/**
 * Q190 (Ikram, 9 Dec 2026): a session sizes on its own running balance, so its events are only its own
 * closed trades (at their close). Other sessions on the account, payouts and resets don't count.
 * `balanceBefore(baseBalance, events, open)` is then the balance a trade opened at `open` is sized on.
 */
export async function sessionEvents(supabase: Supabase, sessionId: string): Promise<EquityEvent[] | null> {
  const trades = await readAll<{ closed_at: string | null; net: number | null }>((from, to) =>
    supabase.from("trades").select("closed_at, net").eq("backtest_session_id", sessionId).is("archived_at", null).eq("trade_type", "live").not("closed_at", "is", null).order("closed_at").order("id").range(from, to),
  );
  if (!trades) return null;
  const events: EquityEvent[] = [];
  for (const t of trades) if (t.closed_at && t.net !== null) events.push({ at: new Date(t.closed_at).getTime(), kind: "trade", amount: t.net });
  return events;
}

export async function loadWorkbench(session: LiveSession, openedAts: readonly string[]): Promise<WorkbenchData | null> {
  const lastOpenedAt = openedAts.at(-1) ?? null;
  const [account, saved, supabase] = await Promise.all([loadAccount(session.accountId), loadTradingSettings(`/backtest/${session.id}`), createClient()]);
  if (!account) return null;
  const settings = settingsOrEmpty(saved);
  const [events, stops] = await Promise.all([
    sessionEvents(supabase, session.id),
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
          ? "The session's balance couldn't be read just now. Reload to try again."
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
