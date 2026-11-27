import type { Metadata } from "next";
import type { Route } from "next";
import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { Suspense } from "react";
import { AccountControl, UnitControl } from "@/components/accounts/header-controls";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { LiveTradeTable, NoTrades } from "@/components/trades/live-trade-table";
import { buttonVariants } from "@/components/ui/button";
import { loadTrades, TRADES_PAGE } from "@/lib/trades/data";

/** Trades (Phase 4B-i): the Table view on real trades. Day and Week views come with 4B-iii. */
export const metadata: Metadata = { title: "Trades" };

export default function TradesPage() {
  return (
    <AppShell active="trades" variant="app">
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Trades"
          soon
          dateRange=""
          account={<AccountControl pathname="/trades" />}
          viewMode={<UnitControl pathname="/trades" />}
          actions={
            <div className="flex gap-2">
              <Link href={"/import" as Route} className={buttonVariants({ variant: "secondary" })}>
                <Upload aria-hidden strokeWidth={1.5} /> Import
              </Link>
              <Link href={"/add-trade" as Route} className={buttonVariants()}>
                <Plus aria-hidden strokeWidth={2} /> Add trade
              </Link>
            </div>
          }
        />
        <Suspense fallback={<div aria-hidden className="card-surface h-64" />}>
          <List />
        </Suspense>
      </div>
    </AppShell>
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
