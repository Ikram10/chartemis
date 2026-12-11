import type { Metadata } from "next";
import { NoMatches } from "@/components/filters/filter-scope";
import { LiveTradesPanel, NoTrades } from "@/components/trades/live-trade-table";
import type { ParamsInput } from "@/lib/analytics/filter-params";
import { loadTrades, MAX_TRADES_READ } from "@/lib/trades/data";
import { CappedScope, FiltersUnavailable, narrowedFor, TradesFrame } from "./periods-page";

/** Trades (Phase 4B, P1-5): the Table view on real trades with pagination, sorting, search & unit modes. */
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
  const { rows: trades, failed, scope } = await narrowedFor("/trades", all, timeZone, searchParams);
  if (failed) return <FiltersUnavailable />;
  if (!trades.length) return <NoMatches />;
  const currencyOf = Object.fromEntries(accounts.map((a) => [a.id, a.currency]));
  const startBalanceOf = Object.fromEntries(accounts.map((a) => [a.id, a.baseBalance]));
  return (
    <LiveTradesPanel
      rows={trades}
      timeZone={timeZone}
      currencyOf={currencyOf}
      startBalanceOf={startBalanceOf}
      countLabel={capped && !scope ? `Showing your newest ${MAX_TRADES_READ.toLocaleString("en-GB")}` : undefined}
      notice={<CappedScope capped={capped} scope={scope} />}
    />
  );
}
