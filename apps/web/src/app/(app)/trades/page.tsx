import type { Metadata } from "next";
import { LiveTradeTable, NoTrades } from "@/components/trades/live-trade-table";
import { ExportCsvButton } from "@/components/trades/export-csv";
import { TradesTableBar } from "@/components/trades/trades-table-bar";
import { loadTrades, TRADES_PAGE } from "@/lib/trades/data";
import { CappedScope, FiltersUnavailable, narrowedFor, TradesFrame } from "./periods-page";
import { NoMatches } from "@/components/filters/filter-scope";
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
  const { rows: trades, failed, scope } = await narrowedFor("/trades", all, timeZone, searchParams);
  if (failed) return <FiltersUnavailable />;
  if (!trades.length) return <NoMatches />;
  const currencyOf = Object.fromEntries(accounts.map((a) => [a.id, a.currency]));
  return (
    <div className="flex flex-col gap-2">
      {/* UI upgrade PR 3: what the list adds up to, with Export at its end (V1.1 P1-12, F13). */}
      <TradesTableBar
        currencyOf={currencyOf}
        rows={trades}
        countLabel={capped && !scope ? `Showing your newest ${TRADES_PAGE}` : undefined}
        action={<ExportCsvButton rows={trades} timeZone={timeZone} currencyOf={currencyOf} />}
      />
      <CappedScope capped={capped} scope={scope} />
      <LiveTradeTable rows={trades} timeZone={timeZone} currencyOf={currencyOf} />
    </div>
  );
}
