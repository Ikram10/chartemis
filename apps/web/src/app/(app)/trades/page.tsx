import type { Metadata, Route } from "next";
import Link from "@/components/ui/link";
import { Suspense } from "react";
import { NoMatches } from "@/components/filters/filter-scope";
import { NoTrades, PackedTradesPanel } from "@/components/trades/live-trade-table";
import { filterFromParams, type ParamsInput } from "@/lib/analytics/filter-params";
import { ConfirmShownStops } from "@/components/trades/confirm-shown-stops";
import { MovedStopsLine } from "@/components/trades/moved-stops-line";
import { NoRWinnersLine } from "@/components/trades/no-r-winners";
import { pairLabel } from "@/lib/format";
import { MAX_TRADES_READ, withRevisions } from "@/lib/trades/data";
import { packRows } from "@/lib/trades/pack-rows";
import { searchTradeNotes } from "@/lib/trades/note-search";
import type { TradeListRow } from "@/lib/trades/mapping";
import { bulkStops, noRWinners } from "@/lib/trades/moved-stop-rows";
import { countUnconfirmedStops, loadMovedStops } from "@/lib/trades/moved-stops";
import { confirmStops } from "@/lib/trades/stop-actions";
import { CappedScope, FiltersUnavailable, ReasonsUnread, tradesForView, TradesFrame } from "./periods-page";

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
  const { trades: all, capped, accounts, timeZone, rows: trades, failed, scope, reasonsUnread } = await tradesForView("/trades", searchParams);
  if (!all.length) return <NoTrades canAdd={accounts.some((a) => a.status === "active")} />;
  if (failed) return <FiltersUnavailable />;
  // Before the empty state, so the result of Confirm all stays when it empties the list.
  const confirmAll =
    filterFromParams(await searchParams).stopConfirmed === false ? (
      <Suspense fallback={<div aria-hidden className="card-surface h-16" />}>
        <ConfirmAll rows={trades} timeZone={timeZone} activeAccounts={accounts.flatMap((a) => (a.status === "active" ? [a.id] : []))} />
      </Suspense>
    ) : null;
  if (!trades.length)
    return (
      <div className="flex flex-col gap-3 sm:gap-4">
        {confirmAll}
        <NoMatches />
      </div>
    );
  const winners = noRWinners(trades);
  const currencyOf = Object.fromEntries(accounts.map((a) => [a.id, a.currency]));
  const startBalanceOf = Object.fromEntries(accounts.map((a) => [a.id, a.baseBalance]));
  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      {confirmAll}
    <PackedTradesPanel
      premium
      packed={packRows(trades)}
      searchNotes={searchTradeNotes}
      timeZone={timeZone}
      currencyOf={currencyOf}
      startBalanceOf={startBalanceOf}
      countLabel={capped && !scope ? `Showing your newest ${MAX_TRADES_READ.toLocaleString("en-GB")}` : undefined}
      notice={
        <>
          <CappedScope capped={capped} scope={scope} />
          {reasonsUnread ? <ReasonsUnread /> : null}
          {confirmAll ? null : (
            <Suspense fallback={null}>
              <StopsNotice accountIds={accounts.map((a) => a.id)} />
            </Suspense>
          )}
        </>
      }
      viewNotice={
        <>
          {/* A linked list of every journal account (scope) isn't checked: the check reads the header's accounts. */}
          {scope ? null : <Suspense fallback={null}>
            <MovedStopsLine pathname="/trades" trades={trades.filter((t) => t.tradeType === "live").map((t) => ({ id: t.id, r: t.r, unconfirmed: t.source !== "manual" && t.stopSource === "inferred" }))} />
          </Suspense>}
          {winners ? <NoRWinnersLine n={winners} /> : null}
        </>
      }
    />
    </div>
  );
}

/**
 * Confirm all (premium plan D4, part 2), on `stop=unconfirmed` only: the check behind Check stops says
 * which of these trades it judged and which look moved, and only the rest are offered.
 */
async function ConfirmAll({ rows, timeZone, activeAccounts }: { rows: readonly TradeListRow[]; timeZone: string; activeAccounts: readonly string[] }) {
  const { rows: moved, checkedIds } = await loadMovedStops("/trades");
  const { ready, ...left } = bulkStops(await withRevisions(rows), { checked: new Set(checkedIds), moved: new Set(moved.map((m) => m.id)), activeAccounts: new Set(activeAccounts) });
  const when = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <ConfirmShownStops
      {...left}
      ready={ready.map((t) => ({ id: t.id, rev: t.rev!, label: `${when.format(new Date(t.openedAt))} · ${pairLabel(t.symbol)} ${t.direction}`, entry: t.entry, stop: t.stop!, r: t.r }))}
      confirm={confirmStops}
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
      </Link>{" "}
      ·{" "}
      <Link href={"/trades?stop=unconfirmed" as Route} className="pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center text-foreground underline underline-offset-2 hover:no-underline">
        Show them
      </Link>
    </p>
  );
}
