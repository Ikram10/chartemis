import type { Metadata } from "next";
import { LiveTradeTable, NoTrades } from "@/components/trades/live-trade-table";
import { loadTrades, TRADES_PAGE } from "@/lib/trades/data";
import { FiltersUnavailable, narrowedFor, NoMatches, TradesFrame } from "./periods-page";
import type { ParamsInput } from "@/lib/analytics/filter-params";

/** Trades (Phase 4B): the Table view on real trades; Day and Week are their own pages (4B-iii-b-2). */
export const metadata: Metadata = { title: "Trades" };

export default function TradesPage({ searchParams }: PageProps<"/trades">) {
  return (
    <TradesFrame view="table" pathname="/trades">
      <List searchParams={searchParams} />
    </TradesFrame>
  );
}

async function List({ searchParams }: { searchParams: Promise<ParamsInput> }) {
  const { trades: all, capped, accounts, timeZone } = await loadTrades("/trades");
  if (!all.length) return <NoTrades canAdd={accounts.some((a) => a.status === "active")} />;
  const { rows: trades, failed } = await narrowedFor("/trades", all, timeZone, searchParams);
  if (failed) return <FiltersUnavailable />;
  if (!trades.length) return <NoMatches />;
  return (
    <div className="flex flex-col gap-2">
      {capped ? <p className="type-label text-muted-foreground">Showing your newest {TRADES_PAGE} trades.</p> : null}
      <LiveTradeTable rows={trades} timeZone={timeZone} currencyOf={Object.fromEntries(accounts.map((a) => [a.id, a.currency]))} />
    </div>
  );
}
