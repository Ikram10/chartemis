import "server-only";
import type { Route } from "next";
import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { Suspense } from "react";
import { dateKeyIn } from "@chartemis/core";
import { AccountControl, UnitControl } from "@/components/accounts/header-controls";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { LivePeriodsView, LiveViewTabs, type LiveTradesView } from "@/components/trades/live-periods";
import { NoTrades } from "@/components/trades/live-trade-table";
import { buttonVariants } from "@/components/ui/button";
import { loadTrades, TRADES_PAGE } from "@/lib/trades/data";
import { periodFigures, tradingDays, tradingWeeks } from "@/lib/trades/periods";

export const TRADES_VIEWS: Readonly<Record<LiveTradesView, string>> = { day: "/trades/day", week: "/trades/week", table: "/trades" };

/** The Trades pages' frame (Phase 4B): header with the view tabs, Import and Add trade; the body streams in. */
export function TradesFrame({ view, pathname, children }: { view: LiveTradesView; pathname: string; children: React.ReactNode }) {
  return (
    <AppShell active="trades" variant="app">
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Trades"
          soon
          dateRange=""
          account={<AccountControl pathname={pathname} />}
          viewMode={<UnitControl pathname={pathname} />}
          actions={
            <div className="flex flex-wrap gap-2">
              <LiveViewTabs view={view} hrefs={TRADES_VIEWS} />
              <Link href={"/import" as Route} className={buttonVariants({ variant: "secondary" })}>
                <Upload aria-hidden strokeWidth={1.5} /> Import
              </Link>
              <Link href={"/add-trade" as Route} className={buttonVariants()}>
                <Plus aria-hidden strokeWidth={2} /> Add trade
              </Link>
            </div>
          }
        />
        <Suspense fallback={<div aria-hidden className="card-surface h-64" />}>{children}</Suspense>
      </div>
    </AppShell>
  );
}

/** Day or Week on the selected accounts' trades (newest 500), in the user's zone. */
export async function PeriodsBody({ view }: { view: "day" | "week" }) {
  const { trades, accounts, selection, timeZone } = await loadTrades(TRADES_VIEWS[view]);
  if (!trades.length) return <NoTrades canAdd={accounts.some((a) => a.status === "active")} />;
  const periodAccounts = selection.accounts.map((a) => ({ id: a.id, currency: a.currency, breakevenR: a.breakevenR, startBalance: a.baseBalance }));
  return (
    <LivePeriodsView
      view={view}
      days={tradingDays(trades, periodAccounts, timeZone)}
      weeks={view === "week" ? tradingWeeks(trades, periodAccounts, timeZone) : []}
      total={periodFigures(trades, periodAccounts)}
      capped={trades.length >= TRADES_PAGE}
      today={dateKeyIn(new Date(), timeZone)}
      table={{ timeZone, currencyOf: Object.fromEntries(accounts.map((a) => [a.id, a.currency])) }}
      dayHref={TRADES_VIEWS.day}
    />
  );
}
