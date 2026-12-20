import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NoMatches } from "@/components/filters/filter-scope";
import { LiveTradesPanel, NoTrades } from "@/components/trades/live-trade-table";
import type { ParamsInput } from "@/lib/analytics/filter-params";
import { MAX_TRADES_READ } from "@/lib/trades/data";
import { countUnconfirmedStops } from "@/lib/trades/moved-stops";
import { CappedScope, FiltersUnavailable, tradesForView, TradesFrame } from "./periods-page";

/** Trades (Phase 4B, P1-5): the Table view on real trades with pagination, sorting, search & unit modes. */
export const metadata: Metadata = { title: "Trades" };

export default function TradesPage({ searchParams }: PageProps<"/trades">) {
  return (
    <TradesFrame view="table" pathname="/trades" searchParams={searchParams}>
      <List searchParams={searchParams} />
    </TradesFrame>
  );
}

async function List({ searchParams }: { searchParams: Promise<ParamsInput> }) {
  const { trades: all, capped, accounts, timeZone, rows: trades, failed, scope } = await tradesForView("/trades", searchParams);
  if (!all.length) return <NoTrades canAdd={accounts.some((a) => a.status === "active")} />;
  if (failed) return <FiltersUnavailable />;
  if (!trades.length) return <NoMatches />;
  const currencyOf = Object.fromEntries(accounts.map((a) => [a.id, a.currency]));
  const startBalanceOf = Object.fromEntries(accounts.map((a) => [a.id, a.baseBalance]));
  return (
    <LiveTradesPanel
      premium
      rows={trades}
      timeZone={timeZone}
      currencyOf={currencyOf}
      startBalanceOf={startBalanceOf}
      countLabel={capped && !scope ? `Showing your newest ${MAX_TRADES_READ.toLocaleString("en-GB")}` : undefined}
      notice={
        <>
          <CappedScope capped={capped} scope={scope} />
          <Suspense fallback={null}>
            <StopsNotice accountIds={accounts.map((a) => a.id)} />
          </Suspense>
        </>
      }
    />
  );
}

/** Imported stops not yet confirmed (premium plan D4): one quiet line leading to Check stops. */
async function StopsNotice({ accountIds }: { accountIds: readonly string[] }) {
  const n = await countUnconfirmedStops(accountIds);
  if (!n) return null;
  return (
    <p className="type-label text-muted-foreground" role="status">
      {n} imported {n === 1 ? "stop is" : "stops are"} unconfirmed ·{" "}
      <Link href={"/trades/stops" as Route} className="pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center text-foreground underline underline-offset-2 hover:no-underline">
        Check stops
      </Link>
    </p>
  );
}
