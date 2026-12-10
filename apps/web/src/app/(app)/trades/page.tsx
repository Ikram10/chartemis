import type { Metadata } from "next";
import { LiveTradeTable, NoTrades } from "@/components/trades/live-trade-table";
import { ExportCsvButton } from "@/components/trades/export-csv";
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
      <div className="flex flex-wrap items-center gap-2">
        {/* UI upgrade P0-8: the table's own line (count, then Export), not a lone button over a blank band. */}
        <p className="type-label tabular-nums text-muted-foreground">
          {capped && !scope ? `Showing your newest ${TRADES_PAGE} trades` : `${trades.length} ${trades.length === 1 ? "trade" : "trades"}`}
        </p>
        {/* V1.1 P1-12 (F13): the trades shown, with their grades, as a file. */}
        <div className="ml-auto">
          <ExportCsvButton rows={trades} timeZone={timeZone} currencyOf={currencyOf} />
        </div>
      </div>
      <CappedScope capped={capped} scope={scope} />
      <LiveTradeTable rows={trades} timeZone={timeZone} currencyOf={currencyOf} />
    </div>
  );
}
