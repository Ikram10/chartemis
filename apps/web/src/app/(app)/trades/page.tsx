import type { Metadata } from "next";
import { LiveTradeTable, NoTrades } from "@/components/trades/live-trade-table";
import { loadTrades, TRADES_PAGE } from "@/lib/trades/data";
import { TradesFrame } from "./periods-page";

/** Trades (Phase 4B): the Table view on real trades; Day and Week are their own pages (4B-iii-b-2). */
export const metadata: Metadata = { title: "Trades" };

export default function TradesPage() {
  return (
    <TradesFrame view="table" pathname="/trades">
      <List />
    </TradesFrame>
  );
}

async function List() {
  const { trades, accounts, timeZone } = await loadTrades("/trades");
  if (!trades.length) return <NoTrades canAdd={accounts.some((a) => a.status === "active")} />;
  return (
    <div className="flex flex-col gap-2">
      {trades.length >= TRADES_PAGE ? <p className="type-label text-muted-foreground">Showing your newest {TRADES_PAGE} trades.</p> : null}
      <LiveTradeTable rows={trades} timeZone={timeZone} currencyOf={Object.fromEntries(accounts.map((a) => [a.id, a.currency]))} />
    </div>
  );
}
